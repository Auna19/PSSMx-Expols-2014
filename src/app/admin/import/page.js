'use client';

import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  DatabaseBackup,
  Download,
  FileSpreadsheet,
  History,
  Landmark,
  RotateCcw,
  Upload,
} from 'lucide-react';
import { createClient, isSupabaseConfigured } from '@/lib/supabase/client';
import { useProfile } from '@/components/providers/ProfileProvider';
import {
  downloadTemplate,
  matchMemberRecord,
  normalizeStatus,
  parseColumnMonthHeader,
  parseDateSafe,
  parseMonthValue,
  parseSpreadsheetFile,
} from '@/lib/migration-helpers';
import { exportToCSV, exportToExcel, formatDateTime, formatNaira } from '@/lib/formatters';
import { MONTHLY_DUES_AMOUNT } from '@/lib/constants';
import StatusBadge from '@/components/ui/StatusBadge';
import { useToast } from '@/components/ui/ToastProvider';

const TABS = [
  { key: 'contributions', label: 'Import Historical Contributions' },
  { key: 'members', label: 'Import Members' },
  { key: 'financial', label: 'Import Financial Transactions' },
  { key: 'expenses', label: 'Import Expenses' },
  { key: 'opening', label: 'Opening Balance & Reconciliation' },
  { key: 'history', label: 'Import History & Rollback' },
];

export default function DataImportMigrationPage() {
  const { profile } = useProfile();
  const toast = useToast();
  const [activeTab, setActiveTab] = useState('contributions');
  const [existingProfiles, setExistingProfiles] = useState([]);
  const [existingMonths, setExistingMonths] = useState([]);
  const [batches, setBatches] = useState([]);
  const [finSummary, setFinSummary] = useState(null);

  const loadBaseData = async () => {
    if (!isSupabaseConfigured()) return;
    const supabase = createClient();
    const [profRes, cmRes, batchRes, finRes] = await Promise.all([
      supabase.from('profiles').select('*'),
      supabase.from('contribution_months').select('member_id, year, month, status'),
      supabase.from('migration_batches').select('*').order('created_at', { ascending: false }),
      supabase.rpc('get_financial_summary'),
    ]);
    setExistingProfiles(profRes.data || []);
    setExistingMonths(cmRes.data || []);
    setBatches(batchRes.data || []);
    setFinSummary(finRes.data || null);
  };

  useEffect(() => {
    loadBaseData();
  }, []);

  // ==========================================
  // 1. HISTORICAL CONTRIBUTIONS WIZARD STATE
  // ==========================================
  const [contribFormat, setContribFormat] = useState('matrix'); // 'matrix' | 'tx'
  const [contribStep, setContribStep] = useState(1);
  const [contribFile, setContribFile] = useState(null);
  const [contribHeaders, setContribHeaders] = useState([]);
  const [contribRows, setContribRows] = useState([]);
  const [contribMapping, setContribMapping] = useState({
    emailOrId: '',
    memberName: '',
    phone: '',
    month: '',
    year: '',
    amount: '',
    paymentDate: '',
    status: '',
    reference: '',
  });
  const [alreadyInOpening, setAlreadyInOpening] = useState(false);
  const [validatedItems, setValidatedItems] = useState([]);
  const [manualMemberAssignments, setManualMemberAssignments] = useState({});
  const [contribReport, setContribReport] = useState(null);
  const [importingContrib, setImportingContrib] = useState(false);

  const handleContribFileUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setContribFile(file);
    const { headers, rows } = await parseSpreadsheetFile(file);
    setContribHeaders(headers);
    setContribRows(rows);

    const findCol = (keywords) =>
      headers.find((h) => keywords.some((k) => h.toLowerCase().includes(k))) || '';

    setContribMapping({
      emailOrId: findCol(['email', 'id']),
      memberName: findCol(['name', 'member']),
      phone: findCol(['phone', 'whatsapp']),
      month: findCol(['month']),
      year: findCol(['year']),
      amount: findCol(['amount']),
      paymentDate: findCol(['date']),
      status: findCol(['status']),
      reference: findCol(['ref']),
    });
    setContribStep(2);
  };

  const runContribValidation = () => {
    const existingSet = new Set(
      existingMonths.map((cm) => `${cm.member_id}|${cm.year}|${cm.month}`)
    );
    const batchSeenSet = new Set();
    const results = [];

    contribRows.forEach((row, idx) => {
      const rowNum = idx + 2;
      const emailOrId = contribMapping.emailOrId ? row[contribMapping.emailOrId] : '';
      const phone = contribMapping.phone ? row[contribMapping.phone] : '';
      const memberName = contribMapping.memberName ? row[contribMapping.memberName] : '';

      let matched = matchMemberRecord(
        {
          id: emailOrId,
          email: String(emailOrId).includes('@') ? emailOrId : '',
          phone,
        },
        existingProfiles
      );

      if (!matched && manualMemberAssignments[rowNum]) {
        matched = existingProfiles.find((p) => p.id === manualMemberAssignments[rowNum]) || null;
      }

      if (contribFormat === 'matrix') {
        const monthCols = contribHeaders
          .map((h) => ({ header: h, ym: parseColumnMonthHeader(h) }))
          .filter((c) => c.ym !== null);

        monthCols.forEach(({ header, ym }) => {
          const rawCell = row[header];
          if (rawCell === '' || rawCell === null || rawCell === undefined) return;
          const status = normalizeStatus(rawCell);
          if (!status) {
            results.push({
              rowNum,
              memberName,
              matchedMember: matched,
              year: ym.year,
              month: ym.month,
              amount: MONTHLY_DUES_AMOUNT,
              status: 'invalid',
              error: `Unsupported status "${rawCell}" in column ${header}`,
              raw: row,
            });
            return;
          }
          if (status === 'unpaid') return; // Leave unpaid months outstanding

          const dupKey = matched ? `${matched.id}|${ym.year}|${ym.month}` : null;
          if (!matched) {
            results.push({
              rowNum,
              memberName,
              matchedMember: null,
              year: ym.year,
              month: ym.month,
              amount: MONTHLY_DUES_AMOUNT,
              status: 'unmatched',
              targetStatus: status,
              error: `Unmatched member (${memberName || emailOrId || 'Unknown'})`,
              raw: row,
            });
          } else if (existingSet.has(dupKey) || batchSeenSet.has(dupKey)) {
            results.push({
              rowNum,
              memberName,
              matchedMember: matched,
              year: ym.year,
              month: ym.month,
              amount: MONTHLY_DUES_AMOUNT,
              status: 'duplicate',
              error: `Duplicate month ${ym.year}-${ym.month} for ${matched.first_name} ${matched.last_name}`,
              raw: row,
            });
          } else {
            batchSeenSet.add(dupKey);
            results.push({
              rowNum,
              memberName,
              matchedMember: matched,
              year: ym.year,
              month: ym.month,
              amount: MONTHLY_DUES_AMOUNT,
              paymentDate: null, // Unspecified for matrix imports
              targetStatus: status,
              status: 'valid',
              raw: row,
            });
          }
        });
      } else {
        // Transaction-based format
        const m = parseMonthValue(row[contribMapping.month]);
        const y = Number(row[contribMapping.year]);
        const amt = Number(String(row[contribMapping.amount] || MONTHLY_DUES_AMOUNT).replace(/[₦,]/g, ''));
        const pDate = parseDateSafe(row[contribMapping.paymentDate]);
        const targetStatus = normalizeStatus(row[contribMapping.status] || 'Approved');
        const ref = contribMapping.reference ? String(row[contribMapping.reference] || '').trim() : '';

        if (!m || !y || y < 2026) {
          results.push({
            rowNum,
            memberName,
            matchedMember: matched,
            status: 'invalid',
            error: 'Invalid Month or Year (must be >= 2026)',
            raw: row,
          });
          return;
        }
        if (pDate === 'INVALID') {
          results.push({
            rowNum,
            memberName,
            matchedMember: matched,
            status: 'invalid',
            error: 'Invalid payment date format',
            raw: row,
          });
          return;
        }
        if (!targetStatus) {
          results.push({
            rowNum,
            memberName,
            matchedMember: matched,
            status: 'invalid',
            error: `Unsupported status "${row[contribMapping.status]}"`,
            raw: row,
          });
          return;
        }
        if (!matched) {
          results.push({
            rowNum,
            memberName,
            matchedMember: null,
            year: y,
            month: m,
            amount: amt,
            paymentDate: pDate,
            targetStatus,
            reference: ref,
            status: 'unmatched',
            error: `Unmatched member (${memberName || emailOrId || 'Unknown'})`,
            raw: row,
          });
          return;
        }
        const dupKey = `${matched.id}|${y}|${m}`;
        if (existingSet.has(dupKey) || batchSeenSet.has(dupKey)) {
          results.push({
            rowNum,
            memberName,
            matchedMember: matched,
            year: y,
            month: m,
            amount: amt,
            status: 'duplicate',
            error: `Duplicate contribution month ${y}-${m}`,
            raw: row,
          });
          return;
        }
        batchSeenSet.add(dupKey);
        results.push({
          rowNum,
          memberName,
          matchedMember: matched,
          year: y,
          month: m,
          amount: amt || MONTHLY_DUES_AMOUNT,
          paymentDate: pDate,
          targetStatus,
          reference: ref,
          status: 'valid',
          raw: row,
        });
      }
    });

    setValidatedItems(results);
    setContribStep(5);
  };

  const confirmContribImport = async () => {
    setImportingContrib(true);
    const supabase = createClient();
    const valid = validatedItems.filter((i) => i.status === 'valid');
    const invalid = validatedItems.filter((i) => i.status === 'invalid');
    const dups = validatedItems.filter((i) => i.status === 'duplicate');
    const unmatched = validatedItems.filter((i) => i.status === 'unmatched');

    const clearedValid = valid.filter((i) => i.targetStatus === 'cleared');
    const totalIncome = clearedValid.reduce((s, i) => s + Number(i.amount), 0);
    const batchCode = `MIG-CONTRIB-${Date.now().toString().slice(-6)}`;

    const { data: batch } = await supabase
      .from('migration_batches')
      .insert({
        batch_code: batchCode,
        import_type: 'contributions',
        file_name: contribFile?.name || 'contributions.xlsx',
        total_rows: contribRows.length,
        valid_rows: valid.length,
        skipped_rows: dups.length,
        failed_rows: invalid.length,
        duplicate_rows: dups.length,
        unmatched_rows: unmatched.length,
        total_amount: totalIncome,
        status: invalid.length > 0 || unmatched.length > 0 ? 'partial' : 'completed',
        imported_by: profile?.id,
      })
      .select()
      .single();

    if (batch) {
      for (const item of valid) {
        const { data: cm } = await supabase
          .from('contribution_months')
          .insert({
            member_id: item.matchedMember.id,
            year: item.year,
            month: item.month,
            amount: item.amount,
            status: item.targetStatus,
            source: 'imported',
            migration_batch_id: batch.id,
            payment_date: item.paymentDate || null,
            payment_reference: item.reference || null,
            approved_by: profile?.id,
            cleared_at: item.targetStatus === 'cleared' ? new Date().toISOString() : null,
          })
          .select('id')
          .single();

        if (item.targetStatus === 'cleared' && cm) {
          await supabase.from('financial_transactions').insert({
            transaction_type: 'income',
            category: 'Historical Contributions',
            title: `Historical Contribution — ${item.matchedMember.first_name} ${item.matchedMember.last_name} (${item.year}-${String(item.month).padStart(2, '0')})`,
            amount: item.amount,
            transaction_date: item.paymentDate || null,
            source: 'imported_contribution',
            reference_id: cm.id,
            migration_batch_id: batch.id,
            included_in_opening_balance: alreadyInOpening,
            created_by: profile?.id,
          });
        }

        await supabase.from('migration_records').insert({
          batch_id: batch.id,
          row_number: item.rowNum,
          record_type: 'contribution_month',
          target_table: 'contribution_months',
          target_id: cm?.id,
          raw_data: item.raw,
          status: 'imported',
        });
      }

      for (const errItem of [...invalid, ...unmatched, ...dups]) {
        await supabase.from('import_error_logs').insert({
          batch_id: batch.id,
          row_number: errItem.rowNum,
          error_type: errItem.status,
          error_message: errItem.error,
          raw_data: errItem.raw,
        });
      }

      await supabase.from('audit_logs').insert({
        actor_id: profile?.id,
        action: 'import_historical_contributions',
        entity_type: 'migration_batch',
        entity_id: batch.id,
        details: { batch_code: batchCode, valid: valid.length, total_income: totalIncome },
      });
    }

    setContribReport({
      batchCode,
      imported: valid.length,
      skipped: dups.length,
      failed: invalid.length,
      unmatched: unmatched.length,
      totalIncome,
      errors: [...invalid, ...unmatched, ...dups],
    });
    setContribStep(9);
    setImportingContrib(false);
    toast.success(`Migration batch ${batchCode} completed (${valid.length} imported).`);
    await loadBaseData();
  };

  // ==========================================
  // 2. IMPORT MEMBERS STATE
  // ==========================================
  const [memFile, setMemFile] = useState(null);
  const [memRows, setMemRows] = useState([]);
  const [memPreview, setMemPreview] = useState([]);
  const [dupAction, setDupAction] = useState('skip'); // 'skip' | 'update'
  const [memResult, setMemResult] = useState(null);

  const handleMemberFileUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setMemFile(file);
    const { rows } = await parseSpreadsheetFile(file);
    setMemRows(rows);

    const parsed = rows.map((r, idx) => {
      const firstName = String(r['First Name'] || r.first_name || '').trim();
      const lastName = String(r['Last Name'] || r.last_name || '').trim();
      const email = String(r.Email || r.email || '').trim().toLowerCase();
      const phone = String(r['Phone Number'] || r.phone_number || '').trim();
      const dup = existingProfiles.find(
        (p) => (email && (p.email || '').toLowerCase() === email) || (phone && p.phone_number === phone)
      );
      const valid = Boolean(firstName && lastName && (email || phone));
      return {
        rowNum: idx + 2,
        firstName,
        middleName: String(r['Middle Name'] || r.middle_name || '').trim(),
        lastName,
        email: email || null,
        phone: phone || null,
        altPhone: String(r['Alternative Number'] || r.alternative_phone || '').trim() || null,
        whatsapp: String(r['WhatsApp Number'] || r.whatsapp_number || phone || '').trim() || null,
        gender: String(r.Gender || r.gender || '').trim() || null,
        stateOrigin: String(r['State of Origin'] || r.state_of_origin || '').trim() || null,
        lga: String(r.LGA || r.lga || '').trim() || null,
        currentState: String(r['Current State'] || r.current_state || '').trim() || null,
        currentLocation: String(r['Current Location'] || r.current_location || '').trim() || null,
        occupation: String(r.Occupation || r.occupation || '').trim() || null,
        duplicate: dup || null,
        valid,
        selected: valid,
        raw: r,
      };
    });
    setMemPreview(parsed);
    setMemResult(null);
  };

  const confirmMemberImport = async () => {
    const supabase = createClient();
    const batchCode = `MIG-MEM-${Date.now().toString().slice(-6)}`;
    const toProcess = memPreview.filter((m) => m.selected && m.valid);
    let imported = 0;
    let updated = 0;
    let skipped = 0;

    const { data: batch } = await supabase
      .from('migration_batches')
      .insert({
        batch_code: batchCode,
        import_type: 'members',
        file_name: memFile?.name || 'members.xlsx',
        total_rows: memPreview.length,
        valid_rows: toProcess.length,
        status: 'completed',
        imported_by: profile?.id,
      })
      .select()
      .single();

    for (const m of toProcess) {
      if (m.duplicate) {
        if (dupAction === 'skip') {
          skipped++;
          continue;
        }
        await supabase
          .from('profiles')
          .update({
            first_name: m.firstName,
            middle_name: m.middleName || null,
            last_name: m.lastName,
            phone_number: m.phone,
            whatsapp_number: m.whatsapp,
            state_of_origin: m.stateOrigin,
            lga: m.lga,
            current_state: m.currentState,
            current_location: m.currentLocation,
            occupation: m.occupation,
          })
          .eq('id', m.duplicate.id);
        updated++;
      } else {
        await supabase.from('profiles').insert({
          first_name: m.firstName,
          middle_name: m.middleName || null,
          last_name: m.lastName,
          email: m.email,
          phone_number: m.phone,
          alternative_phone: m.altPhone,
          whatsapp_number: m.whatsapp,
          gender: ['Male', 'Female', 'Other'].includes(m.gender) ? m.gender : null,
          state_of_origin: m.stateOrigin,
          lga: m.lga,
          current_state: m.currentState,
          current_location: m.currentLocation,
          occupation: m.occupation,
          graduation_set: '2014',
          is_imported: true,
          is_claimed: false,
          account_status: 'active',
          migration_batch_id: batch?.id,
        });
        imported++;
      }
    }

    setMemResult({ batchCode, imported, updated, skipped });
    toast.success(`Member import complete (${imported} added, ${updated} updated).`);
    await loadBaseData();
  };

  // ==========================================
  // 3. OPENING BALANCE & RECONCILIATION
  // ==========================================
  const [obAmount, setObAmount] = useState('');
  const [obDate, setObDate] = useState('2026-07-01');
  const [obDesc, setObDesc] = useState('Verified Association Opening Balance');
  const [obIncludesPrior, setObIncludesPrior] = useState(true);
  const [suppliedBankBalance, setSuppliedBankBalance] = useState('');
  const [obSaved, setObSaved] = useState(false);

  const saveOpeningBalance = async (e) => {
    e.preventDefault();
    const supabase = createClient();
    await supabase.from('opening_balances').update({ is_active: false }).eq('is_active', true);
    await supabase.from('opening_balances').insert({
      amount: Number(obAmount || 0),
      effective_date: obDate,
      description: obDesc,
      includes_prior_contributions: obIncludesPrior,
      is_active: true,
      created_by: profile?.id,
    });
    setObSaved(true);
    toast.success('Verified opening balance saved & reconciled.');
    await loadBaseData();
  };

  // ==========================================
  // 4. ROLLBACK BATCH
  // ==========================================
  const handleRollback = async (batchId) => {
    if (!confirm('Are you sure you want to roll back this entire migration batch? Dependent ledger entries will also be removed.')) {
      return;
    }
    const supabase = createClient();
    await supabase.rpc('rollback_migration_batch', { p_batch_id: batchId });
    toast.info('Migration batch rolled back.');
    await loadBaseData();
  };

  // ==========================================
  // 5. SIMPLE LEDGER / EXPENSE IMPORTS
  // ==========================================
  const [genericRows, setGenericRows] = useState([]);
  const [genericFileName, setGenericFileName] = useState('');
  const [genericDone, setGenericDone] = useState('');

  const handleGenericFile = async (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    setGenericFileName(f.name);
    setGenericDone('');
    const { rows } = await parseSpreadsheetFile(f);
    setGenericRows(rows);
  };

  const commitGenericImport = async (mode) => {
    const supabase = createClient();
    const batchCode = `MIG-${mode.toUpperCase()}-${Date.now().toString().slice(-6)}`;
    const { data: batch } = await supabase
      .from('migration_batches')
      .insert({
        batch_code: batchCode,
        import_type: mode === 'expenses' ? 'expenses' : 'financial_transactions',
        file_name: genericFileName,
        total_rows: genericRows.length,
        valid_rows: genericRows.length,
        status: 'completed',
        imported_by: profile?.id,
      })
      .select()
      .single();

    for (const r of genericRows) {
      const amt = Number(String(r.Amount || r.amount || 0).replace(/[₦,]/g, ''));
      const dt = parseDateSafe(r.Date || r.date) || new Date().toISOString().slice(0, 10);
      if (mode === 'expenses') {
        const { data: exp } = await supabase
          .from('expenses')
          .insert({
            title: String(r.Title || r.title || 'Historical Expense'),
            category: String(r.Category || r.category || 'Other'),
            amount: amt,
            expense_date: dt === 'INVALID' ? new Date().toISOString().slice(0, 10) : dt,
            vendor: String(r.Vendor || r.vendor || ''),
            payment_method: String(r['Payment Method'] || 'Bank Transfer'),
            description: String(r.Description || ''),
            source: 'imported',
            migration_batch_id: batch?.id,
            created_by: profile?.id,
          })
          .select('id')
          .single();

        await supabase.from('financial_transactions').insert({
          transaction_type: 'expense',
          category: String(r.Category || 'Other'),
          title: String(r.Title || 'Historical Expense'),
          amount: amt,
          transaction_date: dt === 'INVALID' ? null : dt,
          source: 'imported_expense',
          reference_id: exp?.id,
          migration_batch_id: batch?.id,
          created_by: profile?.id,
        });
      } else {
        await supabase.from('financial_transactions').insert({
          transaction_type: String(r.Type || 'income').toLowerCase() === 'expense' ? 'expense' : 'income',
          category: String(r.Category || 'Other'),
          title: String(r.Title || 'Historical Transaction'),
          amount: amt,
          transaction_date: dt === 'INVALID' ? null : dt,
          source: 'imported_income',
          description: String(r.Description || ''),
          migration_batch_id: batch?.id,
          created_by: profile?.id,
        });
      }
    }

    setGenericDone(`Imported ${genericRows.length} records under batch ${batchCode}.`);
    toast.success(`Imported ${genericRows.length} records (${batchCode}).`);
    setGenericRows([]);
    await loadBaseData();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold text-navy-900">Data Import &amp; Migration Centre</h1>
          <p className="text-xs text-slate-500">
            Safely migrate historical members, July 2026+ contributions, opening balances, and
            financial records from Excel (.xlsx) or CSV.
          </p>
        </div>
      </div>

      {/* Sub-navigation tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        {TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setActiveTab(t.key)}
            className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors ${
              activeTab === t.key
                ? 'bg-navy-900 text-white shadow-xs'
                : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* TAB 1: IMPORT HISTORICAL CONTRIBUTIONS */}
      {activeTab === 'contributions' && (
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-4">
            <div>
              <h2 className="text-base font-bold text-navy-900">
                Historical Contribution Migration Wizard
              </h2>
              <p className="text-xs text-slate-500">
                Supports both Monthly Columns (July 2026, Aug 2026...) and Transaction-Based rows.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => downloadTemplate('contributions_matrix', 'xlsx')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-navy-900 hover:bg-slate-50"
              >
                <Download className="h-3.5 w-3.5" /> Matrix Template (.xlsx)
              </button>
              <button
                type="button"
                onClick={() => downloadTemplate('contributions_tx', 'xlsx')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-navy-900 hover:bg-slate-50"
              >
                <Download className="h-3.5 w-3.5" /> Transaction Template (.xlsx)
              </button>
            </div>
          </div>

          {contribStep === 1 && (
            <div className="space-y-4">
              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={() => setContribFormat('matrix')}
                  className={`flex-1 rounded-xl border p-4 text-left text-xs ${
                    contribFormat === 'matrix'
                      ? 'border-navy-900 bg-navy-900/5'
                      : 'border-slate-200'
                  }`}
                >
                  <p className="font-bold text-navy-900">Format 1: Monthly Columns</p>
                  <p className="mt-1 text-slate-500">
                    One row per member with columns like July 2026, August 2026 (Yes / No / Pending).
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => setContribFormat('tx')}
                  className={`flex-1 rounded-xl border p-4 text-left text-xs ${
                    contribFormat === 'tx'
                      ? 'border-navy-900 bg-navy-900/5'
                      : 'border-slate-200'
                  }`}
                >
                  <p className="font-bold text-navy-900">Format 2: Transaction Records</p>
                  <p className="mt-1 text-slate-500">
                    One row per payment with Email/ID, Month, Year, Amount, Payment Date, Status.
                  </p>
                </button>
              </div>

              <label className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50 p-10 text-center hover:border-navy-700">
                <Upload className="h-8 w-8 text-navy-900" />
                <span className="mt-2 text-sm font-bold text-navy-900">
                  Upload Historical Contribution Spreadsheet (.xlsx or .csv)
                </span>
                <input
                  type="file"
                  accept=".xlsx,.xls,.csv"
                  onChange={handleContribFileUpload}
                  className="hidden"
                />
              </label>
            </div>
          )}

          {contribStep === 2 && (
            <div className="space-y-5">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-navy-900">
                  Step 2 &amp; 3: Preview ({contribRows.length} rows) &amp; Map Columns
                </h3>
                <button
                  type="button"
                  onClick={() => setContribStep(1)}
                  className="text-xs font-semibold text-slate-500 hover:underline"
                >
                  Upload Different File
                </button>
              </div>

              <div className="grid gap-3 rounded-xl bg-slate-50 p-4 sm:grid-cols-3 text-xs">
                <div>
                  <label className="mb-1 block font-semibold">Email / Member ID Column</label>
                  <select
                    value={contribMapping.emailOrId}
                    onChange={(e) => setContribMapping({ ...contribMapping, emailOrId: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5"
                  >
                    <option value="">-- Select --</option>
                    {contribHeaders.map((h) => (
                      <option key={h} value={h}>{h}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block font-semibold">Member Name Column</label>
                  <select
                    value={contribMapping.memberName}
                    onChange={(e) => setContribMapping({ ...contribMapping, memberName: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5"
                  >
                    <option value="">-- Select --</option>
                    {contribHeaders.map((h) => (
                      <option key={h} value={h}>{h}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block font-semibold">Phone Column</label>
                  <select
                    value={contribMapping.phone}
                    onChange={(e) => setContribMapping({ ...contribMapping, phone: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5"
                  >
                    <option value="">-- Select --</option>
                    {contribHeaders.map((h) => (
                      <option key={h} value={h}>{h}</option>
                    ))}
                  </select>
                </div>
              </div>

              <label className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs font-medium text-amber-900">
                <input
                  type="checkbox"
                  checked={alreadyInOpening}
                  onChange={(e) => setAlreadyInOpening(e.target.checked)}
                />
                <span>
                  These historical contributions are already included in the Opening Balance (do not
                  add to cash balance again).
                </span>
              </label>

              <div className="max-h-60 overflow-auto rounded-xl border border-slate-200">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-500">
                    <tr>
                      {contribHeaders.map((h) => (
                        <th key={h} className="px-3 py-2 font-semibold">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {contribRows.slice(0, 8).map((r, i) => (
                      <tr key={i}>
                        {contribHeaders.map((h) => (
                          <td key={h} className="px-3 py-2 whitespace-nowrap">{String(r[h] ?? '')}</td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={runContribValidation}
                  className="rounded-xl bg-navy-900 px-5 py-2.5 text-xs font-bold text-white hover:bg-navy-800"
                >
                  Validate &amp; Match Members →
                </button>
              </div>
            </div>
          )}

          {contribStep === 5 && (
            <div className="space-y-5">
              <h3 className="text-sm font-bold text-navy-900">
                Step 5 &amp; 6: Validation &amp; Pre-Import Summary
              </h3>

              <div className="grid gap-3 sm:grid-cols-4 text-xs">
                <div className="rounded-xl bg-emerald-50 p-4 border border-emerald-200">
                  <p className="text-emerald-700 font-semibold">Valid Records</p>
                  <p className="mt-1 text-xl font-extrabold text-emerald-900">
                    {validatedItems.filter((i) => i.status === 'valid').length}
                  </p>
                </div>
                <div className="rounded-xl bg-amber-50 p-4 border border-amber-200">
                  <p className="text-amber-700 font-semibold">Unmatched Members</p>
                  <p className="mt-1 text-xl font-extrabold text-amber-900">
                    {validatedItems.filter((i) => i.status === 'unmatched').length}
                  </p>
                </div>
                <div className="rounded-xl bg-slate-100 p-4 border border-slate-200">
                  <p className="text-slate-600 font-semibold">Duplicates Skipped</p>
                  <p className="mt-1 text-xl font-extrabold text-slate-900">
                    {validatedItems.filter((i) => i.status === 'duplicate').length}
                  </p>
                </div>
                <div className="rounded-xl bg-navy-900 p-4 text-white">
                  <p className="text-gold-400 font-semibold">Approved Income Value</p>
                  <p className="mt-1 text-xl font-extrabold">
                    {formatNaira(
                      validatedItems
                        .filter((i) => i.status === 'valid' && i.targetStatus === 'cleared')
                        .reduce((s, i) => s + Number(i.amount), 0)
                    )}
                  </p>
                </div>
              </div>

              {/* Manual resolution for unmatched */}
              {validatedItems.some((i) => i.status === 'unmatched') && (
                <div className="rounded-xl border border-amber-200 bg-amber-50/50 p-4 space-y-2">
                  <p className="text-xs font-bold text-amber-900">
                    Resolve Unmatched Members Manually (Never auto-merged by similar names)
                  </p>
                  {Array.from(
                    new Map(
                      validatedItems
                        .filter((i) => i.status === 'unmatched')
                        .map((i) => [i.rowNum, i])
                    ).values()
                  ).map((u) => (
                    <div key={u.rowNum} className="flex flex-wrap items-center justify-between gap-2 text-xs bg-white p-2.5 rounded-lg border border-amber-200">
                      <span>
                        Row {u.rowNum}: <strong>{u.memberName || 'Unknown'}</strong>
                      </span>
                      <select
                        value={manualMemberAssignments[u.rowNum] || ''}
                        onChange={(e) =>
                          setManualMemberAssignments((prev) => ({
                            ...prev,
                            [u.rowNum]: e.target.value,
                          }))
                        }
                        className="rounded-lg border border-slate-200 px-2.5 py-1"
                      >
                        <option value="">-- Assign to Member --</option>
                        {existingProfiles.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.first_name} {p.last_name} ({p.email || p.phone_number})
                          </option>
                        ))}
                      </select>
                    </div>
                  ))}
                  <button
                    type="button"
                    onClick={runContribValidation}
                    className="rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-bold text-white"
                  >
                    Re-Validate After Assignment
                  </button>
                </div>
              )}

              <div className="flex justify-between pt-2">
                <button
                  type="button"
                  onClick={() => setContribStep(2)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold"
                >
                  Back
                </button>
                <button
                  type="button"
                  disabled={importingContrib}
                  onClick={confirmContribImport}
                  className="rounded-xl bg-emerald-600 px-6 py-2.5 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-60"
                >
                  {importingContrib ? 'Importing...' : 'Confirm & Execute Migration'}
                </button>
              </div>
            </div>
          )}

          {contribStep === 9 && contribReport && (
            <div className="space-y-4 rounded-xl border border-emerald-200 bg-emerald-50/60 p-6">
              <div className="flex items-center gap-2 text-emerald-800">
                <CheckCircle2 className="h-6 w-6" />
                <h3 className="text-base font-bold">
                  Migration Complete — Batch {contribReport.batchCode}
                </h3>
              </div>
              <div className="grid gap-3 sm:grid-cols-4 text-xs">
                <div className="rounded-lg bg-white p-3">
                  Imported: <strong>{contribReport.imported}</strong>
                </div>
                <div className="rounded-lg bg-white p-3">
                  Skipped Duplicates: <strong>{contribReport.skipped}</strong>
                </div>
                <div className="rounded-lg bg-white p-3">
                  Unmatched / Failed: <strong>{contribReport.unmatched + contribReport.failed}</strong>
                </div>
                <div className="rounded-lg bg-white p-3">
                  Total Income: <strong>{formatNaira(contribReport.totalIncome)}</strong>
                </div>
              </div>
              <div className="flex flex-wrap gap-3">
                {contribReport.errors.length > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      exportToCSV(
                        contribReport.errors.map((e) => ({
                          Row: e.rowNum,
                          Type: e.status,
                          Message: e.error,
                          Member: e.memberName,
                        })),
                        `${contribReport.batchCode}-errors.csv`
                      )
                    }
                    className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-white px-4 py-2 text-xs font-bold text-rose-700"
                  >
                    <Download className="h-4 w-4" /> Download Error Report (.csv)
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setContribStep(1);
                    setContribReport(null);
                  }}
                  className="rounded-xl bg-navy-900 px-4 py-2 text-xs font-bold text-white"
                >
                  Start Another Import
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: IMPORT MEMBERS */}
      {activeTab === 'members' && (
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-bold text-navy-900">Import Existing Members</h2>
              <p className="text-xs text-slate-500">
                Imported members can claim their accounts via the Claim Account flow.
              </p>
            </div>
            <button
              type="button"
              onClick={() => downloadTemplate('members', 'xlsx')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-navy-900"
            >
              <Download className="h-3.5 w-3.5" /> Member Template (.xlsx)
            </button>
          </div>

          <label className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50 p-8 text-center">
            <FileSpreadsheet className="h-7 w-7 text-navy-900" />
            <span className="mt-2 text-xs font-bold text-navy-900">
              {memFile ? memFile.name : 'Upload Members Excel or CSV'}
            </span>
            <input
              type="file"
              accept=".xlsx,.xls,.csv"
              onChange={handleMemberFileUpload}
              className="hidden"
            />
          </label>

          {memPreview.length > 0 && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className="text-xs font-semibold text-slate-600">
                  Detected {memPreview.length} rows ({memPreview.filter((m) => m.duplicate).length} duplicates)
                </span>
                <select
                  value={dupAction}
                  onChange={(e) => setDupAction(e.target.value)}
                  className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold"
                >
                  <option value="skip">Skip Duplicate Members</option>
                  <option value="update">Update Existing Members</option>
                </select>
              </div>
              <div className="max-h-64 overflow-auto rounded-xl border border-slate-200">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-500">
                    <tr>
                      <th className="p-2.5">Name</th>
                      <th className="p-2.5">Email</th>
                      <th className="p-2.5">Phone</th>
                      <th className="p-2.5">Validation</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {memPreview.map((m) => (
                      <tr key={m.rowNum}>
                        <td className="p-2.5 font-semibold">{m.firstName} {m.lastName}</td>
                        <td className="p-2.5">{m.email || '—'}</td>
                        <td className="p-2.5">{m.phone || '—'}</td>
                        <td className="p-2.5">
                          {!m.valid ? (
                            <StatusBadge status="failed" label="Missing Required" />
                          ) : m.duplicate ? (
                            <StatusBadge status="pending" label="Duplicate Found" />
                          ) : (
                            <StatusBadge status="cleared" label="Ready" />
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <button
                type="button"
                onClick={confirmMemberImport}
                className="rounded-xl bg-navy-900 px-5 py-2.5 text-xs font-bold text-white"
              >
                Confirm Member Import
              </button>
            </div>
          )}

          {memResult && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-xs text-emerald-900">
              Batch <strong>{memResult.batchCode}</strong>: {memResult.imported} imported,{' '}
              {memResult.updated} updated, {memResult.skipped} skipped.
            </div>
          )}
        </div>
      )}

      {/* TAB 3 & 4: FINANCIAL TRANSACTIONS & EXPENSES */}
      {(activeTab === 'financial' || activeTab === 'expenses') && (
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <h2 className="text-base font-bold text-navy-900">
              {activeTab === 'expenses' ? 'Import Historical Expenses' : 'Import Financial Transactions'}
            </h2>
            <button
              type="button"
              onClick={() =>
                downloadTemplate(
                  activeTab === 'expenses' ? 'expenses' : 'financial_transactions',
                  'xlsx'
                )
              }
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-navy-900"
            >
              <Download className="h-3.5 w-3.5" /> Download Template (.xlsx)
            </button>
          </div>
          <input type="file" accept=".xlsx,.xls,.csv" onChange={handleGenericFile} className="text-xs" />
          {genericRows.length > 0 && (
            <div className="space-y-3">
              <p className="text-xs font-semibold text-slate-600">
                Ready to import {genericRows.length} rows from {genericFileName}.
              </p>
              <button
                type="button"
                onClick={() => commitGenericImport(activeTab)}
                className="rounded-xl bg-navy-900 px-5 py-2.5 text-xs font-bold text-white"
              >
                Confirm Import
              </button>
            </div>
          )}
          {genericDone && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-xs font-semibold text-emerald-800">
              {genericDone}
            </div>
          )}
        </div>
      )}

      {/* TAB 5: OPENING BALANCE & RECONCILIATION */}
      {activeTab === 'opening' && (
        <div className="grid gap-6 lg:grid-cols-2">
          <form
            onSubmit={saveOpeningBalance}
            className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4"
          >
            <div className="flex items-center gap-2">
              <Landmark className="h-5 w-5 text-navy-900" />
              <h2 className="text-base font-bold text-navy-900">Verified Opening Balance</h2>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Opening Balance Amount (₦) *
              </label>
              <input
                type="number"
                required
                value={obAmount}
                onChange={(e) => setObAmount(e.target.value)}
                placeholder="e.g. 250000"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Effective Date *
              </label>
              <input
                type="date"
                required
                value={obDate}
                onChange={(e) => setObDate(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Description</label>
              <input
                type="text"
                value={obDesc}
                onChange={(e) => setObDesc(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none"
              />
            </div>
            <label className="flex items-center gap-2 text-xs text-slate-700">
              <input
                type="checkbox"
                checked={obIncludesPrior}
                onChange={(e) => setObIncludesPrior(e.target.checked)}
              />
              <span>Includes historical transactions on or before effective date</span>
            </label>
            <button
              type="submit"
              className="w-full rounded-xl bg-navy-900 py-2.5 text-xs font-bold text-white"
            >
              Save Opening Balance
            </button>
            {obSaved && (
              <p className="text-xs font-semibold text-emerald-700">
                Opening balance updated &amp; reconciled!
              </p>
            )}
          </form>

          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
            <h2 className="text-base font-bold text-navy-900">Financial Reconciliation</h2>
            <div className="space-y-2.5 text-xs">
              <div className="flex justify-between rounded-xl bg-slate-50 p-3">
                <span>Recorded Opening Balance</span>
                <strong className="text-navy-900">{formatNaira(finSummary?.opening_balance)}</strong>
              </div>
              <div className="flex justify-between rounded-xl bg-slate-50 p-3">
                <span>Approved Income After Opening</span>
                <strong className="text-emerald-700">{formatNaira(finSummary?.income_after_opening)}</strong>
              </div>
              <div className="flex justify-between rounded-xl bg-slate-50 p-3">
                <span>Expenses After Opening</span>
                <strong className="text-rose-700">{formatNaira(finSummary?.expenses_after_opening)}</strong>
              </div>
              <div className="flex justify-between rounded-xl bg-navy-900 p-3.5 text-white">
                <span>Computed Ledger Balance</span>
                <strong>{formatNaira(finSummary?.current_balance)}</strong>
              </div>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Compare Against Current Bank Balance (₦)
              </label>
              <input
                type="number"
                value={suppliedBankBalance}
                onChange={(e) => setSuppliedBankBalance(e.target.value)}
                placeholder="Enter actual bank balance..."
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none"
              />
              {suppliedBankBalance !== '' && (
                <p className="mt-2 text-xs font-semibold text-slate-600">
                  Variance:{' '}
                  {formatNaira(Number(suppliedBankBalance) - Number(finSummary?.current_balance || 0))}
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 6: IMPORT HISTORY & ROLLBACK */}
      {activeTab === 'history' && (
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="mb-4 flex items-center gap-2">
            <History className="h-5 w-5 text-navy-900" />
            <h2 className="text-base font-bold text-navy-900">Migration Batch History</h2>
          </div>
          {batches.length === 0 ? (
            <p className="py-8 text-center text-xs text-slate-400">No migration batches yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500 uppercase">
                    <th className="py-3 pr-3">Batch ID</th>
                    <th className="py-3 px-3">Type</th>
                    <th className="py-3 px-3">File</th>
                    <th className="py-3 px-3">Valid / Total</th>
                    <th className="py-3 px-3">Status</th>
                    <th className="py-3 px-3">Date</th>
                    <th className="py-3 pl-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {batches.map((b) => (
                    <tr key={b.id}>
                      <td className="py-3 pr-3 font-mono font-bold text-navy-900">{b.batch_code}</td>
                      <td className="py-3 px-3 capitalize">{b.import_type}</td>
                      <td className="py-3 px-3 text-slate-600">{b.file_name}</td>
                      <td className="py-3 px-3">
                        {b.valid_rows} / {b.total_rows}
                      </td>
                      <td className="py-3 px-3">
                        <StatusBadge status={b.status} />
                      </td>
                      <td className="py-3 px-3 text-slate-500">{formatDateTime(b.created_at)}</td>
                      <td className="py-3 pl-3 text-right">
                        {b.status !== 'rolled_back' && (
                          <button
                            type="button"
                            onClick={() => handleRollback(b.id)}
                            className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-[11px] font-bold text-rose-700 hover:bg-rose-100"
                          >
                            <RotateCcw className="h-3 w-3" /> Rollback
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
