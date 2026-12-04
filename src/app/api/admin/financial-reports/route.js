import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { canPerform, getAuthenticatedActor } from '@/lib/auth-server';
import { MONTH_NAMES, MONTHLY_DUES_AMOUNT } from '@/lib/constants';
import { getClientIp } from '@/lib/rate-limit';
import { reportSecurityEvent } from '@/lib/security-alerts';

function formatMonthLabel(year, month) {
  const name = MONTH_NAMES[(Number(month) || 1) - 1] || `Month ${month}`;
  return `${name} ${year}`;
}

function formatMonthsSummary(months) {
  if (!months || months.length === 0) return 'Unspecified';
  const sorted = [...months].sort((a, b) => a.year * 12 + a.month - (b.year * 12 + b.month));
  const years = new Set(sorted.map((m) => m.year));
  if (years.size === 1) {
    const yr = sorted[0].year;
    const names = sorted.map((m) => MONTH_NAMES[(Number(m.month) || 1) - 1] || String(m.month));
    return `${names.join(', ')} (${yr})`;
  }
  return sorted.map((m) => formatMonthLabel(m.year, m.month)).join(', ');
}

function getMonthBounds(dateObj) {
  const y = dateObj.getFullYear();
  const m = dateObj.getMonth();
  const start = new Date(y, m, 1).toISOString().slice(0, 10);
  const end = new Date(y, m + 1, 0).toISOString().slice(0, 10);
  return { start, end };
}

export async function GET(request) {
  try {
    const ip = getClientIp(request);
    const actor = await getAuthenticatedActor();
    if (!actor) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    if (!canPerform(actor, 'view_financial_reports')) {
      await reportSecurityEvent({
        event: 'unauthorized_financial_report_access',
        severity: 'warning',
        ip,
        path: '/api/admin/financial-reports',
        actorId: actor.profile.id,
      });
      return NextResponse.json({ error: 'Permission denied' }, { status: 403 });
    }

    const { searchParams } = new URL(request.url);
    let startDate = String(searchParams.get('startDate') || '').trim();
    let endDate = String(searchParams.get('endDate') || '').trim();
    const search = String(searchParams.get('search') || '').trim().toLowerCase();
    const useDefault = searchParams.get('defaultLatest') === 'true';

    const admin = createAdminClient();

    // When opening Financial Reports initially, default to the most recent month with approved contributions (or current month)
    if (!startDate && !endDate && useDefault) {
      const { data: latestContrib } = await admin
        .from('contributions')
        .select('payment_date')
        .eq('status', 'approved')
        .not('payment_date', 'is', null)
        .order('payment_date', { ascending: false })
        .limit(1)
        .maybeSingle();

      const refDate = latestContrib?.payment_date ? new Date(latestContrib.payment_date) : new Date();
      const bounds = getMonthBounds(refDate);
      startDate = bounds.start;
      endDate = bounds.end;
    }

    let query = admin
      .from('contributions')
      .select(`
        id,
        member_id,
        submission_id,
        total_amount,
        month_count,
        payment_date,
        reference,
        source,
        status,
        notes,
        member:profiles!member_id(id, first_name, middle_name, last_name, email, is_deleted),
        submission:payment_submissions!submission_id(id, selected_months, payment_date, payment_reference, status)
      `)
      .eq('status', 'approved')
      .order('payment_date', { ascending: false, nullsFirst: false });

    if (startDate) {
      query = query.gte('payment_date', startDate);
    }
    if (endDate) {
      query = query.lte('payment_date', endDate);
    }

    const { data: contribs, error: contribErr } = await query;
    if (contribErr) {
      return NextResponse.json({ error: contribErr.message }, { status: 400 });
    }

    const contribRows = contribs || [];
    const contribIds = contribRows.map((c) => c.id);

    // Fetch cleared contribution_months linked to these approved contributions
    const monthsByContribId = new Map();
    if (contribIds.length > 0) {
      const { data: cmRows } = await admin
        .from('contribution_months')
        .select('contribution_id, year, month, amount, status')
        .in('contribution_id', contribIds)
        .eq('status', 'cleared');

      for (const cm of cmRows || []) {
        if (!monthsByContribId.has(cm.contribution_id)) {
          monthsByContribId.set(cm.contribution_id, []);
        }
        monthsByContribId.get(cm.contribution_id).push({
          year: Number(cm.year),
          month: Number(cm.month),
          label: formatMonthLabel(cm.year, cm.month),
        });
      }
    }

    const detailedTransactions = [];
    const memberMap = new Map();

    for (const c of contribRows) {
      // If linked to a submission, ensure submission itself is approved
      if (c.submission && c.submission.status && c.submission.status !== 'approved') {
        continue;
      }

      const memberName = c.member?.is_deleted
        ? 'Deleted Member'
        : [c.member?.first_name, c.member?.middle_name, c.member?.last_name]
            .filter(Boolean)
            .join(' ') || 'Unknown Member';

      if (search && !memberName.toLowerCase().includes(search)) {
        continue;
      }

      // Resolve covered months from cleared contribution_months first, fallback to submission.selected_months
      let covered = monthsByContribId.get(c.id) || [];
      if (covered.length === 0 && Array.isArray(c.submission?.selected_months)) {
        covered = c.submission.selected_months.map((m) => ({
          year: Number(m.year),
          month: Number(m.month),
          label: m.label || formatMonthLabel(m.year, m.month),
        }));
      }

      // Deduplicate within a single transaction & sort chronologically
      const dedupTxMonths = new Map();
      for (const m of covered) {
        if (!m.year || !m.month) continue;
        dedupTxMonths.set(`${m.year}-${m.month}`, m);
      }
      const sortedTxMonths = Array.from(dedupTxMonths.values()).sort(
        (a, b) => a.year * 12 + a.month - (b.year * 12 + b.month)
      );

      const amount = Number(c.total_amount || 0);
      const paymentDate = c.payment_date || c.submission?.payment_date || null;
      const sourceLabel =
        c.source === 'platform' || !c.source
          ? 'Platform Contribution'
          : String(c.source).replace(/_/g, ' ');
      const dataIncomplete = sortedTxMonths.length === 0 || !paymentDate;

      detailedTransactions.push({
        id: c.id,
        member_id: c.member_id,
        member_name: memberName,
        payment_date: paymentDate,
        months_covered: sortedTxMonths,
        months_label: formatMonthsSummary(sortedTxMonths),
        month_count: sortedTxMonths.length || Number(c.month_count || 0),
        type: 'Income',
        category: 'Monthly Contribution',
        source: sourceLabel,
        amount,
        reference: c.reference || c.submission?.payment_reference || null,
        data_incomplete: dataIncomplete,
      });

      if (!memberMap.has(c.member_id)) {
        memberMap.set(c.member_id, {
          member_id: c.member_id,
          member_name: memberName,
          monthsMap: new Map(),
          monthly_rate: MONTHLY_DUES_AMOUNT,
          total_paid: 0,
          payment_dates: new Set(),
          sources: new Set(),
          transaction_count: 0,
          data_incomplete: false,
        });
      }

      const agg = memberMap.get(c.member_id);
      agg.total_paid += amount;
      agg.transaction_count += 1;
      if (paymentDate) agg.payment_dates.add(paymentDate);
      agg.sources.add(sourceLabel);
      if (dataIncomplete) agg.data_incomplete = true;
      for (const m of sortedTxMonths) {
        agg.monthsMap.set(`${m.year}-${m.month}`, m);
      }
    }

    const memberSummary = Array.from(memberMap.values())
      .map((m) => {
        const months = Array.from(m.monthsMap.values()).sort(
          (a, b) => a.year * 12 + a.month - (b.year * 12 + b.month)
        );
        return {
          member_id: m.member_id,
          member_name: m.member_name,
          months_covered: months,
          months_label: formatMonthsSummary(months),
          month_count: months.length,
          monthly_rate: m.monthly_rate,
          total_paid: m.total_paid,
          payment_dates: Array.from(m.payment_dates).sort(),
          sources: Array.from(m.sources),
          transaction_count: m.transaction_count,
          data_incomplete: m.data_incomplete,
        };
      })
      .sort((a, b) => a.member_name.localeCompare(b.member_name));

    const totalMembers = memberSummary.length;
    const totalMonths = memberSummary.reduce((sum, m) => sum + m.month_count, 0);
    const grandTotal = detailedTransactions.reduce((sum, t) => sum + t.amount, 0);

    return NextResponse.json({
      appliedStartDate: startDate || null,
      appliedEndDate: endDate || null,
      summary: {
        total_members: totalMembers,
        total_months: totalMonths,
        grand_total: grandTotal,
      },
      memberSummary,
      detailedTransactions,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err.message || 'Failed to load financial report.' },
      { status: 500 }
    );
  }
}
