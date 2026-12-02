import * as XLSX from 'xlsx';
import { MONTH_NAMES } from './constants';

export async function parseSpreadsheetFile(file) {
  const buffer = await file.arrayBuffer();
  const wb = XLSX.read(buffer, { type: 'array', cellDates: true });
  const sheetName = wb.SheetNames[0];
  const ws = wb.Sheets[sheetName];
  const rows = XLSX.utils.sheet_to_json(ws, { defval: '' });
  const headers = rows.length > 0 ? Object.keys(rows[0]) : [];
  return { headers, rows, sheetName };
}

export function downloadTemplate(type, format = 'xlsx') {
  let rows = [];
  let filename = `pssmx-template-${type}.${format}`;

  if (type === 'members') {
    rows = [
      {
        'First Name': 'Ibrahim',
        'Middle Name': 'Musa',
        'Last Name': 'Bello',
        Email: 'ibrahim.bello@example.com',
        'Phone Number': '08031234567',
        'Alternative Number': '08091234567',
        'WhatsApp Number': '08031234567',
        Gender: 'Male',
        'State of Origin': 'Niger',
        LGA: 'Chanchaga',
        'Current State': 'FCT Abuja',
        'Current Location': 'Wuse II',
        Occupation: 'Civil Engineer',
        'Graduation Set': '2014',
      },
    ];
  } else if (type === 'contributions_matrix') {
    rows = [
      {
        'Member Email': 'ibrahim.bello@example.com',
        'Member Name': 'Ibrahim Bello',
        'July 2026': 'Yes',
        'August 2026': 'Yes',
        'September 2026': 'Yes',
        'October 2026': 'Pending',
        'November 2026': 'No',
        'December 2026': 'No',
      },
    ];
  } else if (type === 'contributions_tx') {
    rows = [
      {
        'Member Email/ID': 'ibrahim.bello@example.com',
        'Member Name': 'Ibrahim Bello',
        Month: 'July',
        Year: 2026,
        Amount: 1000,
        'Payment Date': '2026-07-10',
        Status: 'Approved',
        Reference: 'REF001',
      },
      {
        'Member Email/ID': 'ibrahim.bello@example.com',
        'Member Name': 'Ibrahim Bello',
        Month: 'August',
        Year: 2026,
        Amount: 1000,
        'Payment Date': '2026-08-08',
        Status: 'Approved',
        Reference: 'REF002',
      },
    ];
  } else if (type === 'financial_transactions') {
    rows = [
      {
        Title: '2014 Set Launch Donation',
        Type: 'income',
        Category: 'Donations',
        Amount: 50000,
        Date: '2026-07-15',
        Description: 'Voluntary seed support from classmates',
      },
    ];
  } else if (type === 'expenses') {
    rows = [
      {
        Title: 'Executive Meeting Refreshments',
        Category: 'Meetings',
        Amount: 15000,
        Date: '2026-08-05',
        Vendor: 'Minna Catering',
        'Payment Method': 'Bank Transfer',
        Description: 'Quarterly planning meeting',
      },
    ];
  }

  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet(rows);
  XLSX.utils.book_append_sheet(wb, ws, 'Template');
  if (format === 'csv') {
    const csv = XLSX.utils.sheet_to_csv(ws);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  } else {
    XLSX.writeFile(wb, filename);
  }
}

export function normalizeStatus(raw, customMapping = {}) {
  const val = String(raw || '').trim().toLowerCase();
  if (!val) return null;
  if (customMapping[val]) return customMapping[val];
  if (['yes', 'paid', 'cleared', 'approved', '1', 'true', 'y'].includes(val)) return 'cleared';
  if (['no', 'unpaid', 'outstanding', '0', 'false', 'n'].includes(val)) return 'unpaid';
  if (['pending', 'awaiting'].includes(val)) return 'pending';
  if (['rejected', 'declined', 'failed'].includes(val)) return 'rejected';
  return null;
}

export function parseMonthValue(raw) {
  if (typeof raw === 'number' && raw >= 1 && raw <= 12) return raw;
  const s = String(raw || '').trim().toLowerCase();
  const num = Number(s);
  if (!Number.isNaN(num) && num >= 1 && num <= 12) return num;
  const idx = MONTH_NAMES.findIndex(
    (m) => m.toLowerCase() === s || m.slice(0, 3).toLowerCase() === s
  );
  return idx >= 0 ? idx + 1 : null;
}

export function parseColumnMonthHeader(header) {
  const parts = String(header || '').trim().split(/\s+/);
  if (parts.length < 2) return null;
  const m = parseMonthValue(parts[0]);
  const y = Number(parts[1]);
  if (m && y >= 2026 && y <= 2035) return { year: y, month: m };
  return null;
}

export function parseDateSafe(raw) {
  if (!raw) return null;
  if (raw instanceof Date && !Number.isNaN(raw.getTime())) {
    return raw.toISOString().slice(0, 10);
  }
  const str = String(raw).trim();
  if (!str) return null;
  // Support DD/MM/YYYY
  const ddmmyyyy = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(str);
  if (ddmmyyyy) {
    const [, d, m, y] = ddmmyyyy;
    return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
  }
  const parsed = new Date(str);
  if (!Number.isNaN(parsed.getTime())) {
    return parsed.toISOString().slice(0, 10);
  }
  return 'INVALID';
}

export function matchMemberRecord(identifier, profiles) {
  const idStr = String(identifier?.id || '').trim();
  const emailStr = String(identifier?.email || '').trim().toLowerCase();
  const phoneStr = String(identifier?.phone || '').trim();

  if (idStr) {
    const byId = profiles.find((p) => p.id === idStr || p.member_code === idStr);
    if (byId) return byId;
  }
  if (emailStr) {
    const byEmail = profiles.find((p) => (p.email || '').toLowerCase() === emailStr);
    if (byEmail) return byEmail;
  }
  if (phoneStr) {
    const byPhone = profiles.find(
      (p) => p.phone_number === phoneStr || p.whatsapp_number === phoneStr
    );
    if (byPhone) return byPhone;
  }
  return null;
}
