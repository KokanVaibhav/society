// src/utils/helpdeskHelpers.js

export const HELPDESK_TYPES = {
  REQUEST: 'Request',
  COMPLAINT: 'Complaint',
};

export const HELPDESK_STATUSES = [
  'Open',
  'In-Progress',
  'Approved',
  'Resolved',
  'Closed',
  'Rejected',
];

export const STORE_ROOM_OPTIONS = [
  { id: '1F-SR1', floorMr: '१ ला मजला', floorEn: '1st Floor', labelMr: '१ ला मजला - स्टोअर रूम १', labelEn: '1st Floor - Store Room 1' },
  { id: '1F-SR2', floorMr: '१ ला मजला', floorEn: '1st Floor', labelMr: '१ ला मजला - स्टोअर रूम २', labelEn: '1st Floor - Store Room 2' },
  { id: '2F-SR3', floorMr: '२ रा मजला', floorEn: '2nd Floor', labelMr: '२ रा मजला - स्टोअर रूम ३', labelEn: '2nd Floor - Store Room 3' },
  { id: '2F-SR4', floorMr: '२ रा मजला', floorEn: '2nd Floor', labelMr: '२ रा मजला - स्टोअर रूम ४', labelEn: '2nd Floor - Store Room 4' },
];

export const REQUEST_CATEGORIES = [
  {
    value: 'store_room_permission',
    mr: 'स्टोअर रूम परवानगी (Store Room)',
    en: 'Store Room Permission',
    needsRoom: true,
    needsDates: true,
  },
  {
    value: 'meter_room_permission',
    mr: 'मीटर रूम परवानगी (Meter Room)',
    en: 'Meter Room Permission',
    needsDates: true,
  },
  {
    value: 'pump_house_permission',
    mr: 'पंप हाऊस रूम परवानगी (Pump House)',
    en: 'Pump House Room Permission',
    needsDates: true,
  },
  {
    value: 'terrace_permission',
    mr: 'टेरेस परवानगी (Terrace)',
    en: 'Terrace Permission',
    needsDates: true,
  },
  {
    value: 'jagewala_baba_campus',
    mr: 'जागेवाला बाबा व इतर परिसर परवानगी',
    en: 'Jagewala Baba & Campus Area',
    needsDates: true,
  },
  {
    value: 'committee_chairs',
    mr: 'कमिटी खुर्च्या मागणी (Chairs Request)',
    en: 'Committee Chairs Request',
    needsChairCount: true,
    needsDates: true,
  },
  {
    value: 'board_name_change',
    mr: 'बोर्डवरील नाव बदलणे (Name Change)',
    en: 'Board Name Change Request',
    needsDoc: true,
    needsNewName: true,
  },
  {
    value: 'other_request',
    mr: 'इतर विनंती (Other Request)',
    en: 'Other Request',
    needsCustomCategory: true,
  },
];

export const COMPLAINT_CATEGORIES = [
  {
    value: 'water_leakage',
    mr: 'पाणी गळती (Water Leakage)',
    en: 'Water Leakage',
  },
  {
    value: 'kachrawala_garbage',
    mr: 'कचरावाला / स्वच्छता (Garbage)',
    en: 'Garbage / Kachrawala',
  },
  {
    value: 'electricity_issue',
    mr: 'वीज / कॉमन लाईट समस्या',
    en: 'Common Electricity / Lights',
  },
  {
    value: 'parking_issue',
    mr: 'पार्किंग / गाडी समस्या',
    en: 'Parking Issue',
  },
  {
    value: 'security_gate',
    mr: 'सुरक्षा / गेट समस्या',
    en: 'Security / Gate Issue',
  },
  {
    value: 'other_complaint',
    mr: 'इतर तक्रार (Other Complaint)',
    en: 'Other Complaint',
    needsCustomCategory: true,
  },
];

export function getCategoriesByType(type) {
  return type === HELPDESK_TYPES.COMPLAINT ? COMPLAINT_CATEGORIES : REQUEST_CATEGORIES;
}

export function getCategoryMeta(type, categoryKey) {
  const list = getCategoriesByType(type);
  return list.find((c) => c.value === categoryKey) || null;
}

export function getStatusesForType(type) {
  if (type === HELPDESK_TYPES.REQUEST) {
    return ['Open', 'In-Progress', 'Approved', 'Closed', 'Rejected'];
  }
  if (type === HELPDESK_TYPES.COMPLAINT) {
    return ['Open', 'In-Progress', 'Resolved', 'Closed', 'Rejected'];
  }
  return HELPDESK_STATUSES;
}

export function getStatusBadgeClass(status) {
  switch (status) {
    case 'Open':
      return 'bg-amber-100 text-amber-800 border-amber-200';
    case 'In-Progress':
      return 'bg-sky-100 text-sky-800 border-sky-200';
    case 'Approved':
      return 'bg-emerald-100 text-emerald-800 border-emerald-200';
    case 'Resolved':
      return 'bg-teal-100 text-teal-800 border-teal-200';
    case 'Closed':
      return 'bg-slate-200 text-slate-700 border-slate-300';
    case 'Rejected':
      return 'bg-rose-100 text-rose-800 border-rose-200';
    default:
      return 'bg-slate-100 text-slate-700 border-slate-200';
  }
}

export function generateTicketCode(type) {
  const prefix = type === HELPDESK_TYPES.COMPLAINT ? 'CMP' : 'REQ';
  return `${prefix}-${Date.now().toString().slice(-6)}`;
}
