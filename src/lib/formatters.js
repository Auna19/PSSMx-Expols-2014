async function loadWriteExcelFile() {
  const mod = await import('write-excel-file/browser');
  return mod.default || mod;
}

function toExcelCell(value, options = {}) {
  const safe = sanitizeSpreadsheetCell(value);
  if (typeof safe === 'number' && Number.isFinite(safe)) {
    return { value: safe, type: Number, ...options };
  }
  if (typeof safe === 'boolean') {
    return { value: safe, type: Boolean, ...options };
  }
  return { value: String(safe), type: String, ...options };
}

/**
 * Neutralizes spreadsheet formula injection (CSV/Excel injection) by prefixing
 * string cells starting with =, +, -, @, TAB, or CR with a single quote.
 */
export function sanitizeSpreadsheetCell(value) {
  if (value === null || value === undefined) return '';
  if (typeof value === 'number' || typeof value === 'boolean') return value;
  const str = String(value);
  if (/^[\t\r\n ]*[=+\-@]/.test(str)) {
    return `'${str}`;
  }
  return str;
}

function escapeCsvCell(value) {
  const safe = sanitizeSpreadsheetCell(value);
  const str = String(safe);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

async function loadPdfLibs() {
  const [{ default: jsPDF }, { default: autoTable }] = await Promise.all([
    import('jspdf'),
    import('jspdf-autotable'),
  ]);
  return { jsPDF, autoTable };
}

export function formatNaira(amount) {
  const num = Number(amount || 0);
  return `₦${num.toLocaleString('en-NG', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  })}`;
}

export function formatDate(dateStr) {
  if (!dateStr) return 'Unspecified';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return String(dateStr);
  return d.toLocaleDateString('en-NG', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function formatDateTime(dateStr) {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return String(dateStr);
  return d.toLocaleString('en-NG', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export async function exportToCSV(rows, filename = 'export.csv') {
  if (!Array.isArray(rows) || rows.length === 0) {
    triggerDownload(new Blob([''], { type: 'text/csv;charset=utf-8;' }), filename);
    return;
  }
  const headers = Object.keys(rows[0]);
  const lines = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((row) => headers.map((h) => escapeCsvCell(row[h])).join(',')),
  ];
  const blob = new Blob([lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
  triggerDownload(blob, filename);
}

export async function exportToExcel(rows, filename = 'export.xlsx', sheetName = 'Data') {
  const writeXlsxFile = await loadWriteExcelFile();
  const data = [];
  if (Array.isArray(rows) && rows.length > 0) {
    const headers = Object.keys(rows[0]);
    data.push(headers.map((h) => toExcelCell(h, { fontWeight: 'bold' })));
    for (const row of rows) {
      data.push(headers.map((h) => toExcelCell(row[h])));
    }
  }
  await writeXlsxFile(data, { sheet: sheetName }, { fileName: filename });
}

export async function exportToPDF({ title, subtitle, columns, rows, filename = 'report.pdf' }) {
  const { jsPDF, autoTable } = await loadPdfLibs();
  const doc = new jsPDF({ orientation: 'landscape' });
  doc.setFontSize(16);
  doc.setTextColor(15, 35, 66);
  doc.text('PSSMx Expols — Police Secondary School Minna (2014 Set)', 14, 16);
  doc.setFontSize(12);
  doc.setTextColor(60, 70, 85);
  doc.text(title, 14, 24);
  if (subtitle) {
    doc.setFontSize(9);
    doc.text(subtitle, 14, 30);
  }

  autoTable(doc, {
    startY: subtitle ? 35 : 30,
    head: [columns],
    body: rows,
    styles: { fontSize: 8.5, cellPadding: 3 },
    headStyles: { fillColor: [15, 35, 66], textColor: [255, 255, 255] },
    alternateRowStyles: { fillColor: [248, 250, 252] },
  });

  doc.save(filename);
}

function triggerDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}


export function formatReportPeriodLabel(startDate, endDate) {
  if (!startDate && !endDate) return 'All Approved Records';
  if (startDate && endDate) {
    const s = new Date(startDate);
    const e = new Date(endDate);
    if (!Number.isNaN(s.getTime()) && !Number.isNaN(e.getTime())) {
      const sMonth = s.toLocaleDateString('en-NG', { month: 'long', year: 'numeric' });
      const eMonth = e.toLocaleDateString('en-NG', { month: 'long', year: 'numeric' });
      if (sMonth === eMonth) return sMonth;
      return `${formatDate(startDate)} – ${formatDate(endDate)}`;
    }
    return `${startDate} – ${endDate}`;
  }
  if (startDate) return `From ${formatDate(startDate)}`;
  return `Up to ${formatDate(endDate)}`;
}

export function buildContributionReportFilename(startDate, endDate, ext = 'xlsx', suffix = '') {
  const clean = (d) => (d ? d.replace(/[^0-9-]/g, '') : '');
  let tag = 'All_Periods';
  if (startDate && endDate) {
    const s = new Date(startDate);
    const e = new Date(endDate);
    if (!Number.isNaN(s.getTime()) && !Number.isNaN(e.getTime()) && s.getFullYear() === e.getFullYear()) {
      const sm = s.toLocaleDateString('en-US', { month: 'long' });
      const em = e.toLocaleDateString('en-US', { month: 'long' });
      tag = sm === em ? `${sm}_${s.getFullYear()}` : `${sm}-${em}_${s.getFullYear()}`;
    } else {
      tag = `${clean(startDate)}_to_${clean(endDate)}`;
    }
  } else if (startDate) {
    tag = `From_${clean(startDate)}`;
  } else if (endDate) {
    tag = `To_${clean(endDate)}`;
  }
  const extra = suffix ? `_${suffix}` : '';
  return `PSSMx_Contribution_Report_${tag}${extra}.${ext}`;
}

export async function exportContributionExcelReport({
  periodLabel,
  memberSummary,
  detailedTransactions,
  summary,
  filename = 'PSSMx_Contribution_Report.xlsx',
}) {
  const writeXlsxFile = await loadWriteExcelFile();

  // Sheet 1: Contribution Summary
  const sheet1Data = [
    [
      'S/N',
      'Member Name',
      'Contribution Months',
      'Number of Months Paid',
      'Monthly Rate (NGN)',
      'Total Amount Paid (NGN)',
      'Payment Date(s)',
      'Source',
    ].map((h) => toExcelCell(h, { fontWeight: 'bold' })),
    ...memberSummary.map((m, idx) => [
      toExcelCell(idx + 1),
      toExcelCell(m.member_name),
      toExcelCell(m.months_label),
      toExcelCell(Number(m.month_count || 0)),
      toExcelCell(Number(m.monthly_rate || 0)),
      toExcelCell(Number(m.total_paid || 0)),
      toExcelCell(m.payment_dates.map((d) => formatDate(d)).join(', ')),
      toExcelCell(m.sources.join(', ')),
    ]),
    [],
    [toExcelCell('Reporting Period', { fontWeight: 'bold' }), toExcelCell(periodLabel)],
    [toExcelCell('Total Members Who Paid', { fontWeight: 'bold' }), toExcelCell(Number(summary.total_members || 0))],
    [toExcelCell('Total Contribution Months', { fontWeight: 'bold' }), toExcelCell(Number(summary.total_months || 0))],
    [toExcelCell('Total Approved Contributions (NGN)', { fontWeight: 'bold' }), toExcelCell(Number(summary.grand_total || 0))],
  ];

  // Sheet 2: Detailed Contribution Transactions
  const sheet2Data = [
    [
      'S/N',
      'Member Name',
      'Payment Date',
      'Contribution Month(s)',
      'Type',
      'Category',
      'Source',
      'Amount (NGN)',
    ].map((h) => toExcelCell(h, { fontWeight: 'bold' })),
    ...detailedTransactions.map((t, idx) => [
      toExcelCell(idx + 1),
      toExcelCell(t.member_name),
      toExcelCell(t.payment_date ? formatDate(t.payment_date) : 'Unspecified'),
      toExcelCell(t.months_label),
      toExcelCell(t.type),
      toExcelCell(t.category),
      toExcelCell(t.source),
      toExcelCell(Number(t.amount || 0)),
    ]),
    [],
    [
      toExcelCell('Total Approved Contributions Received (NGN)', { fontWeight: 'bold' }),
      null,
      null,
      null,
      null,
      null,
      null,
      toExcelCell(Number(summary.grand_total || 0), { fontWeight: 'bold' }),
    ],
  ];

  await writeXlsxFile(
    [
      {
        sheet: 'Contribution Summary',
        data: sheet1Data,
        columns: [
          { width: 6 },
          { width: 26 },
          { width: 38 },
          { width: 22 },
          { width: 18 },
          { width: 22 },
          { width: 24 },
          { width: 22 },
        ],
      },
      {
        sheet: 'Detailed Transactions',
        data: sheet2Data,
        columns: [
          { width: 6 },
          { width: 26 },
          { width: 16 },
          { width: 36 },
          { width: 10 },
          { width: 22 },
          { width: 22 },
          { width: 16 },
        ],
      },
    ],
    { fileName: filename }
  );
}

async function loadLogoDataUrl() {
  if (typeof window === 'undefined') return null;
  try {
    const res = await fetch('/images/logo-expols.png');
    if (!res.ok) return null;
    const blob = await res.blob();
    return await new Promise((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(reader.result);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

export async function exportContributionPDFReport({
  periodLabel,
  memberSummary,
  detailedTransactions,
  summary,
  filename = 'PSSMx_Contribution_Report.pdf',
}) {
  const { jsPDF, autoTable } = await loadPdfLibs();
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const logoDataUrl = await loadLogoDataUrl();

  if (logoDataUrl) {
    doc.addImage(logoDataUrl, 'PNG', 14, 10, 14, 14);
  }

  const textX = logoDataUrl ? 32 : 14;
  doc.setFontSize(15);
  doc.setTextColor(15, 35, 66);
  doc.text('PSSMx Expols — Police Secondary School Minna (2014 Set)', textX, 16);

  doc.setFontSize(11);
  doc.setTextColor(51, 65, 85);
  doc.text('Member Contribution Report', textX, 22);

  doc.setFontSize(9);
  doc.setTextColor(100, 116, 139);
  doc.text(
    `Reporting Period: ${periodLabel}   |   Generated: ${formatDateTime(new Date().toISOString())}`,
    14,
    30
  );

  doc.setFontSize(9.5);
  doc.setTextColor(15, 35, 66);
  doc.text(
    `Total Members Who Contributed: ${summary.total_members}    |    Total Contribution Months: ${summary.total_months}    |    Grand Total Approved: NGN ${Number(summary.grand_total || 0).toLocaleString('en-NG')}`,
    14,
    37
  );

  // Section 1: Member Contribution Summary
  doc.setFontSize(10.5);
  doc.text('1. Member Contribution Summary', 14, 45);

  autoTable(doc, {
    startY: 48,
    showHead: 'everyPage',
    head: [['S/N', 'Member Name', 'Contribution Months Covered', 'Months Paid', 'Monthly Rate (NGN)', 'Total Paid (NGN)']],
    body: memberSummary.map((m, idx) => [
      idx + 1,
      m.member_name,
      m.months_label,
      m.month_count,
      `NGN ${Number(m.monthly_rate).toLocaleString('en-NG')}`,
      `NGN ${Number(m.total_paid).toLocaleString('en-NG')}`,
    ]),
    styles: { fontSize: 8.5, cellPadding: 2.5, overflow: 'linebreak' },
    headStyles: { fillColor: [15, 35, 66], textColor: [255, 255, 255] },
    alternateRowStyles: { fillColor: [248, 250, 252] },
    columnStyles: {
      0: { cellWidth: 12 },
      1: { cellWidth: 48 },
      2: { cellWidth: 105 },
      3: { cellWidth: 24, halign: 'right' },
      4: { cellWidth: 36, halign: 'right' },
      5: { cellWidth: 38, halign: 'right' },
    },
  });

  // Section 2: Detailed Contribution Transactions
  const nextY = (doc.lastAutoTable?.finalY || 60) + 10;
  const pageHeight = doc.internal.pageSize.getHeight();
  const detailStartTitleY = nextY > pageHeight - 40 ? 18 : nextY;
  if (nextY > pageHeight - 40) {
    doc.addPage();
  }

  doc.setFontSize(10.5);
  doc.setTextColor(15, 35, 66);
  doc.text('2. Detailed Contribution Transactions', 14, detailStartTitleY);

  autoTable(doc, {
    startY: detailStartTitleY + 3,
    showHead: 'everyPage',
    head: [['S/N', 'Member Name', 'Payment Date', 'Contribution Month(s)', 'Category', 'Source', 'Amount Paid (NGN)']],
    body: detailedTransactions.map((t, idx) => [
      idx + 1,
      t.member_name,
      t.payment_date ? formatDate(t.payment_date) : 'Unspecified',
      t.months_label,
      t.category,
      t.source,
      `NGN ${Number(t.amount).toLocaleString('en-NG')}`,
    ]),
    styles: { fontSize: 8.5, cellPadding: 2.5, overflow: 'linebreak' },
    headStyles: { fillColor: [15, 35, 66], textColor: [255, 255, 255] },
    alternateRowStyles: { fillColor: [248, 250, 252] },
    columnStyles: {
      0: { cellWidth: 12 },
      1: { cellWidth: 44 },
      2: { cellWidth: 28 },
      3: { cellWidth: 80 },
      4: { cellWidth: 36 },
      5: { cellWidth: 34 },
      6: { cellWidth: 32, halign: 'right' },
    },
  });

  const finalY = (doc.lastAutoTable?.finalY || 60) + 8;
  if (finalY > pageHeight - 20) {
    doc.addPage();
  }
  const footerY = finalY > pageHeight - 20 ? 20 : finalY;
  doc.setFontSize(10);
  doc.setTextColor(15, 35, 66);
  doc.text(
    `Grand Total Approved Contributions (${summary.total_members} members, ${summary.total_months} months): NGN ${Number(summary.grand_total || 0).toLocaleString('en-NG')}`,
    14,
    footerY
  );

  doc.save(filename);
}
