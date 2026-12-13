async function loadXlsx() {
  return await import('xlsx');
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
  const XLSX = await loadXlsx();
  const ws = XLSX.utils.json_to_sheet(rows);
  const csv = XLSX.utils.sheet_to_csv(ws);
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  triggerDownload(blob, filename);
}

export async function exportToExcel(rows, filename = 'export.xlsx', sheetName = 'Data') {
  const XLSX = await loadXlsx();
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet(rows);
  XLSX.utils.book_append_sheet(wb, ws, sheetName);
  XLSX.writeFile(wb, filename);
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
  const XLSX = await loadXlsx();
  const wb = XLSX.utils.book_new();

  // Sheet 1: Contribution Summary
  const summaryRows = memberSummary.map((m, idx) => ({
    'S/N': idx + 1,
    'Member Name': m.member_name,
    'Contribution Months': m.months_label,
    'Number of Months Paid': m.month_count,
    'Monthly Rate (NGN)': m.monthly_rate,
    'Total Amount Paid (NGN)': m.total_paid,
    'Payment Date(s)': m.payment_dates.map((d) => formatDate(d)).join(', '),
    Source: m.sources.join(', '),
  }));

  const ws1 = XLSX.utils.json_to_sheet(summaryRows);
  XLSX.utils.sheet_add_aoa(
    ws1,
    [
      [],
      ['Reporting Period', periodLabel],
      ['Total Members Who Paid', summary.total_members],
      ['Total Contribution Months', summary.total_months],
      ['Total Approved Contributions (NGN)', summary.grand_total],
    ],
    { origin: -1 }
  );
  ws1['!cols'] = [
    { wch: 6 },
    { wch: 26 },
    { wch: 38 },
    { wch: 22 },
    { wch: 18 },
    { wch: 22 },
    { wch: 24 },
    { wch: 22 },
  ];
  XLSX.utils.book_append_sheet(wb, ws1, 'Contribution Summary');

  // Sheet 2: Detailed Contribution Transactions
  const detailRows = detailedTransactions.map((t, idx) => ({
    'S/N': idx + 1,
    'Member Name': t.member_name,
    'Payment Date': t.payment_date ? formatDate(t.payment_date) : 'Unspecified',
    'Contribution Month(s)': t.months_label,
    Type: t.type,
    Category: t.category,
    Source: t.source,
    'Amount (NGN)': t.amount,
  }));

  const ws2 = XLSX.utils.json_to_sheet(detailRows);
  XLSX.utils.sheet_add_aoa(
    ws2,
    [[], ['Total Approved Contributions Received (NGN)', '', '', '', '', '', '', summary.grand_total]],
    { origin: -1 }
  );
  ws2['!cols'] = [
    { wch: 6 },
    { wch: 26 },
    { wch: 16 },
    { wch: 36 },
    { wch: 10 },
    { wch: 22 },
    { wch: 22 },
    { wch: 16 },
  ];
  XLSX.utils.book_append_sheet(wb, ws2, 'Detailed Transactions');

  XLSX.writeFile(wb, filename);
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
