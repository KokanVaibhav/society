// src/utils/formatters.js

const ENG_DIGITS = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'];
const MAR_DIGITS = ['०', '१', '२', '३', '४', '५', '६', '७', '८', '९'];
const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTHS_SHORT_MR = [
  'जाने',
  'फेब्रु',
  'मार्च',
  'एप्रिल',
  'मे',
  'जून',
  'जुलै',
  'ऑग',
  'सप्टें',
  'ऑक्टो',
  'नोव्हें',
  'डिसें',
];

const CATEGORY_MARATHI_MAP = {
  'Annual Fee': 'वार्षिक वर्गणी',
  'Pujechi Fee': 'पूजेची वर्गणी',
  'Pujeche Sponsors': 'पूजा प्रायोजक',
  'Pujeche Sponsor': 'पूजा प्रायोजक',
  'Pujeche Expenses': 'पूजा खर्च',
  'NOC Charges': 'एनओसी शुल्क',
  'Sbi A/c Closed': 'एसबीआय खाते बंद (जमा)',
  'Saving AC Interest': 'बचत खाते व्याज',
  'Jatra Vargani': 'जत्रा वर्गणी',
  'Jatra Fund': 'जत्रा निधी',
  'Jatra Expense': 'जत्रा खर्च',
  'Jatra Expenses': 'जत्रा खर्च',
  'Bank Deposit': 'बँक ठेव',
  'Bank Interest': 'बँक व्याज',
  'Diwali Kandil': 'दिवाळी कंदील',
  'Salary': 'मानधन / पगार',
  'Material Expenses': 'साहित्य खर्च',
  'Repair & Maintenance': 'दुरुस्ती व देखभाल',
  'Holiche Expenses': 'होळी खर्च',
  Maintenance: 'देखभाल वर्गणी',
  Rent: 'भाडे',
  Donation: 'देणगी',
  'Penalty / Interest': 'दंड / व्याज',
  Electricity: 'वीज बिल',
  'Water Bill': 'पाणी बिल',
  'Repairs & Plumbing': 'दुरुस्ती व प्लंबिंग',
  'Cleaning & Security': 'स्वच्छता व सुरक्षा',
};

const DESIGNATION_MARATHI_MAP = {
  President: 'अध्यक्ष',
  'Vice President': 'उपाध्यक्ष',
  Secretary: 'सरचिटणीस',
  'Joint Secretary': 'उप-सरचिटणीस',
  Treasurer: 'खजिनदार',
  'Committee Member': 'कमिटी सदस्य',
  Resident: 'रहिवासी',
  Tenant: 'भाडेकरू',
};

export function toMarathiDigits(value) {
  if (value === undefined || value === null) return '';
  let str = String(value);
  for (let i = 0; i < 10; i += 1) {
    str = str.replace(new RegExp(ENG_DIGITS[i], 'g'), MAR_DIGITS[i]);
  }
  return str;
}

export function formatINR(amount, { marathiDigits = false } = {}) {
  const num = Number(String(amount ?? 0).replace(/[^0-9.-]/g, '')) || 0;
  const formatted = `₹${num.toLocaleString('en-IN')}`;
  return marathiDigits ? toMarathiDigits(formatted) : formatted;
}

export function formatCategoryLabel(category, { marathi = false } = {}) {
  const raw = String(category || '').trim();
  if (!raw) return '';
  if (!marathi) return raw;

  if (CATEGORY_MARATHI_MAP[raw]) return CATEGORY_MARATHI_MAP[raw];

  const matchedKey = Object.keys(CATEGORY_MARATHI_MAP).find(
    (k) => k.toLowerCase() === raw.toLowerCase()
  );
  return matchedKey ? CATEGORY_MARATHI_MAP[matchedKey] : raw;
}

export function formatDesignationLabel(designation, { marathi = false } = {}) {
  const raw = String(designation || '').trim();
  if (!raw) return '';
  if (!marathi) return raw;

  if (DESIGNATION_MARATHI_MAP[raw]) return DESIGNATION_MARATHI_MAP[raw];

  const matchedKey = Object.keys(DESIGNATION_MARATHI_MAP).find(
    (k) => k.toLowerCase() === raw.toLowerCase()
  );
  return matchedKey ? DESIGNATION_MARATHI_MAP[matchedKey] : raw;
}

export function formatShortDate(input, { marathi = false, marathiDigits = false } = {}) {
  if (!input || String(input).trim() === '' || input === '-') return '-';
  const raw = String(input).trim();
  const monthList = marathi ? MONTHS_SHORT_MR : MONTHS_SHORT;

  const finish = (day, monthLabel, year) => {
    const out = `${day}-${monthLabel}-${year}`;
    return marathiDigits ? toMarathiDigits(out) : out;
  };

  const dmyMatch = raw.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (dmyMatch) {
    const day = dmyMatch[1].padStart(2, '0');
    const monthIdx = Number(dmyMatch[2]) - 1;
    const year = dmyMatch[3];
    if (monthIdx >= 0 && monthIdx < 12) {
      return finish(day, monthList[monthIdx], year);
    }
  }

  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return marathiDigits ? toMarathiDigits(raw) : raw;

  const day = String(parsed.getDate()).padStart(2, '0');
  const month = monthList[parsed.getMonth()];
  const year = parsed.getFullYear();
  return finish(day, month, year);
}

export function buildWhatsAppUrl(mobile, message = '') {
  if (!mobile) return '#';
  const trimmed = String(mobile).trim();
  let digits = '';

  if (trimmed.startsWith('+')) {
    digits = trimmed.replace(/\D/g, '');
  } else {
    const onlyNums = trimmed.replace(/\D/g, '');
    digits = onlyNums.length === 10 ? `91${onlyNums}` : onlyNums;
  }

  if (!digits) return '#';
  const query = message ? `?text=${encodeURIComponent(message)}` : '';
  return `https://wa.me/${digits}${query}`;
}
