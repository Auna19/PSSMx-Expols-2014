export const MONTHLY_DUES_AMOUNT = 1000;
export const DUES_START_YEAR = 2026;
export const DUES_START_MONTH = 7; // July 2026
export const MAX_UPLOAD_SIZE_KB = 300;
export const MAX_UPLOAD_SIZE_BYTES = MAX_UPLOAD_SIZE_KB * 1024;

export function canUserPerform(role, permissions = {}, action) {
  if (role === 'super_admin') return true;
  if (action === 'delete_member') return false;
  if (role === 'admin') {
    if (['set_opening_balance', 'add_income', 'view_financial_reports'].includes(action)) {
      return permissions?.[action] === true;
    }
    if (
      [
        'invite_member',
        'invite_members',
        'create_member',
        'create_member_account',
        'suspend_member',
        'restore_member',
        'add_expense',
        'export_reports',
        'view_members',
        'verify_payments',
      ].includes(action)
    ) {
      return permissions?.[action] !== false;
    }
    return false;
  }
  if (role === 'finance_officer') {
    if (['set_opening_balance', 'add_income'].includes(action)) {
      return permissions?.[action] === true;
    }
    if (['add_expense', 'export_reports', 'view_financial_reports', 'view_members', 'verify_payments'].includes(action)) {
      return permissions?.[action] !== false;
    }
    return false;
  }
  return false;
}

const BLOCKED_UPLOAD_MIMES = new Set([
  'image/svg+xml',
  'text/html',
  'application/xhtml+xml',
  'application/javascript',
  'text/javascript',
]);
const BLOCKED_UPLOAD_EXTS = new Set(['svg', 'html', 'htm', 'xhtml', 'js', 'mjs', 'cjs', 'exe', 'bat', 'cmd', 'sh', 'php']);

export function validateUploadFile(file, label = 'File') {
  if (!file) return { valid: false, error: `Please select a ${label.toLowerCase()}.` };
  const mime = String(file.type || '').toLowerCase();
  const ext = String(file.name || '').split('.').pop()?.toLowerCase() || '';
  if (BLOCKED_UPLOAD_MIMES.has(mime) || BLOCKED_UPLOAD_EXTS.has(ext)) {
    return {
      valid: false,
      error: `${label} format is not allowed for security reasons. Please upload a JPG, PNG, WebP, or PDF file.`,
    };
  }
  if (file.size > MAX_UPLOAD_SIZE_BYTES) {
    const sizeKb = Math.round(file.size / 1024);
    return {
      valid: false,
      error: `${label} is too large (${sizeKb} KB). Maximum accepted size is 300 KB (recommended 250 KB – 300 KB).`,
    };
  }
  return { valid: true, error: '' };
}

export const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

export const EXPENSE_CATEGORIES = [
  'Meetings',
  'Events',
  'Welfare',
  'Transportation',
  'Communication',
  'Administrative Costs',
  'Projects',
  'Other',
];

export const DOCUMENT_CATEGORIES = [
  'Meeting Minutes',
  'Event Invitations',
  'Financial Reports',
  'Constitution & Bylaws',
  'Community Info',
  'General',
];

export const NIGERIAN_STATES = [
  'Abia', 'Adamawa', 'Akwa Ibom', 'Anambra', 'Bauchi', 'Bayelsa', 'Benue', 'Borno',
  'Cross River', 'Delta', 'Ebonyi', 'Edo', 'Ekiti', 'Enugu', 'FCT Abuja', 'Gombe',
  'Imo', 'Jigawa', 'Kaduna', 'Kano', 'Katsina', 'Kebbi', 'Kogi', 'Kwara', 'Lagos',
  'Nasarawa', 'Niger', 'Ogun', 'Ondo', 'Osun', 'Oyo', 'Plateau', 'Rivers', 'Sokoto',
  'Taraba', 'Yobe', 'Zamfara', 'Diaspora (Outside Nigeria)',
];

export const DEFAULT_SITE_CONTENT = {
  general: {
    platform_name: 'PSSMx Expols',
    institution: 'Police Secondary School, Minna',
    alumni_set: '2014 Set',
    motto: 'Courage and Perseverance',
    registration_mode: 'open',
    monthly_dues: 1000,
    dues_start_year: 2026,
    dues_start_month: 7,
  },
  hero: {
    headline: 'One School. One Set. A Lifetime of Brotherhood.',
    subheadline:
      'Welcome to PSSMx Expols, the digital community of Police Secondary School Minna, 2014 Set. Reconnecting classmates, preserving memories and building a stronger community together.',
    hero_image: '/images/pss-gate.jpg',
    secondary_image: '/images/pss-parade.jpg',
  },
  about: {
    story:
      'Born on the parade grounds and classrooms of Police Secondary School, Minna, the Class of 2014 shares an unbreakable bond forged through discipline, camaraderie, and shared dreams. PSSMx Expols is our official digital home—built to keep every classmate connected across Nigeria and the diaspora, preserve our cherished memories, and drive transparent collective growth.',
    mission:
      'To foster lifelong unity among the 2014 graduating set of Police Secondary School, Minna through mutual support, transparent financial stewardship, and impactful community initiatives.',
    vision:
      'A thriving, accountable, and deeply connected alumni brotherhood where every member is empowered and no classmate is left behind.',
    values: [
      {
        title: 'Brotherhood & Unity',
        description: 'Standing together in celebration, service, and times of need—once a soldier, always a soldier.',
      },
      {
        title: 'Financial Transparency',
        description: 'Every naira contributed since July 2026 is tracked in an open ledger accessible to all registered members.',
      },
      {
        title: 'Courage & Perseverance',
        description: 'Carrying forward the timeless motto of Police Secondary School, Minna in our careers and communities.',
      },
      {
        title: 'Preserving Heritage',
        description: 'Keeping our shared school days, achievements, and friendships alive for generations.',
      },
    ],
  },
  contact: {
    email: 'secretariat@expols.com.ng',
    phone: '+234 800 000 2014',
    address: 'Police Secondary School, Minna, Niger State, Nigeria',
    bank_name: 'First Bank of Nigeria',
    account_name: 'PSSMx Expols 2014 Alumni',
    account_number: '2014000000',
    whatsapp_link: '',
    instagram_link: '',
    facebook_link: '',
  },
  footer: {
    about_text: 'Official alumni association platform for the 2014 Graduating Set of Police Secondary School, Minna.',
    copyright: '© 2026 PSSMx Expols — Police Secondary School Minna, 2014 Set. All rights reserved.',
  },
};

export const DEFAULT_GALLERY_ITEMS = [
  {
    id: 'default-1',
    title: 'Police Secondary School, Minna Main Gate',
    caption: 'The iconic blue, yellow, and green gate of our alma mater — Courage and Perseverance.',
    image_url: '/images/pss-gate.jpg',
    category_slug: 'school-days',
    category_name: 'School Days',
    is_featured: true,
  },
  {
    id: 'default-2',
    title: 'Once a Soldier is Always a Soldier',
    caption: 'Regimental passing out parade formation — discipline and pride of the 2014 Set.',
    image_url: '/images/pss-parade.jpg',
    category_slug: 'graduation',
    category_name: 'Graduation',
    is_featured: true,
  },
  {
    id: 'default-3',
    title: 'SS1C Class & Form Master',
    caption: 'Classmates in green berets outside SS1C classroom at PSS Minna.',
    image_url: '/images/pss-class-ss1c.jpg',
    category_slug: 'class-memories',
    category_name: 'Class Memories',
    is_featured: true,
  },
  {
    id: 'default-4',
    title: 'Class of 2014 Ceremonial Group',
    caption: 'Unforgettable ceremonial day smiles with the full squad.',
    image_url: '/images/pss-graduation.jpg',
    category_slug: 'graduation',
    category_name: 'Graduation',
    is_featured: true,
  },
  {
    id: 'default-5',
    title: 'PSS Minna Throwback Collage',
    caption: 'A collection of treasured memories from our years in Minna.',
    image_url: '/images/pss-collage.jpg',
    category_slug: 'other-memories',
    category_name: 'Other Memories',
    is_featured: true,
  },
];

/**
 * Generates an ordered list of contribution months from July 2026 up to (targetEndYear, targetEndMonth)
 */
export function generateContributionMonths(endYear = 2027, endMonth = 12) {
  const months = [];
  let y = DUES_START_YEAR;
  let m = DUES_START_MONTH;
  while (y < endYear || (y === endYear && m <= endMonth)) {
    months.push({
      year: y,
      month: m,
      label: `${MONTH_NAMES[m - 1]} ${y}`,
      shortLabel: `${MONTH_NAMES[m - 1].slice(0, 3)} ${y}`,
      key: `${y}-${String(m).padStart(2, '0')}`,
      amount: MONTHLY_DUES_AMOUNT,
    });
    m++;
    if (m > 12) {
      m = 1;
      y++;
    }
  }
  return months;
}
