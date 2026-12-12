import { CONFIG } from './config';

export type BookingFieldId =
  | 'fullName'
  | 'mobile'
  | 'altMobile'
  | 'service'
  | 'urgent'
  | 'problem'
  | 'photos'
  | 'house'
  | 'street'
  | 'area'
  | 'city'
  | 'landmark'
  | 'mapsLink'
  | 'date'
  | 'slot'
  | 'notes'
  | 'consent'
  | 'turnstile';

export interface BookingDraft {
  fullName: string;
  mobile: string;
  altMobile: string;
  urgent: 'no' | 'yes';
  problem: string;
  house: string;
  street: string;
  area: string;
  city: string;
  landmark: string;
  mapsLink: string;
  date: string;
  slot: '' | 'morning' | 'afternoon' | 'evening';
  notes: string;
}

export function getIstDateString(offsetDays = 0): string {
  const now = new Date(Date.now() + offsetDays * 86400000);
  // Format explicitly in Asia/Kolkata so phone clock/timezone quirks don't shift today's date
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Kolkata',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(now);
    const y = parts.find((p) => p.type === 'year')?.value;
    const m = parts.find((p) => p.type === 'month')?.value;
    const d = parts.find((p) => p.type === 'day')?.value;
    if (y && m && d) return `${y}-${m}-${d}`;
  } catch {}
  const utc = new Date(now.getTime() + 330 * 60000);
  return utc.toISOString().slice(0, 10);
}

export function normalizeIndianMobile(raw: string): string | null {
  if (!raw) return null;
  let digits = raw.replace(/[\s\-()]+/g, '');
  if (digits.startsWith('+91')) {
    digits = digits.slice(3);
  } else if (digits.startsWith('91') && digits.length === 12) {
    digits = digits.slice(2);
  }
  if (digits.startsWith('0') && digits.length === 11) {
    digits = digits.slice(1);
  }
  if (!/^[6-9]\d{9}$/.test(digits)) return null;
  if (/^(\d)\1{9}$/.test(digits)) return null;
  return `+91${digits}`;
}

export function isValidMapsUrl(urlStr: string): boolean {
  try {
    const parsed = new URL(urlStr.trim());
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    const path = parsed.pathname.toLowerCase();
    if (host === 'maps.app.goo.gl') return path.length > 1;
    if (host === 'goo.gl') return path.startsWith('/maps');
    if (host === 'maps.google.com') return true;
    if (host === 'google.com' || host === 'www.google.com') {
      return path.startsWith('/maps');
    }
    return false;
  } catch {
    return false;
  }
}

export function isValidBookingDate(dateStr: string): boolean {
  const m = dateStr.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return false;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  const check = new Date(Date.UTC(y, mo - 1, d));
  if (check.getUTCFullYear() !== y || check.getUTCMonth() !== mo - 1 || check.getUTCDate() !== d) {
    return false;
  }
  const minStr = getIstDateString(0);
  const maxStr = getIstDateString(CONFIG.MAX_DAYS_AHEAD);
  return dateStr >= minStr && dateStr <= maxStr;
}

export function isCityOutsideServiceArea(city: string): boolean {
  const c = city.trim().toLowerCase();
  return c !== '' && c !== CONFIG.SERVICE_AREA.toLowerCase();
}

export type ErrorKeyMap = Partial<Record<BookingFieldId, string>>;

export function validateField(
  fieldId: BookingFieldId,
  draft: BookingDraft,
  consent: boolean
): string | null {
  switch (fieldId) {
    case 'fullName': {
      const val = draft.fullName.trim();
      if (val.length < 2 || val.length > 60 || !/^[\p{L}\p{M}\s.'-]+$/u.test(val)) {
        return 'errFullName';
      }
      return null;
    }
    case 'mobile': {
      return normalizeIndianMobile(draft.mobile) ? null : 'errMobile';
    }
    case 'altMobile': {
      const raw = draft.altMobile.trim();
      if (!raw) return null;
      const altNorm = normalizeIndianMobile(raw);
      if (!altNorm) return 'errAltMobile';
      const primNorm = normalizeIndianMobile(draft.mobile);
      if (primNorm && altNorm === primNorm) return 'errAltMobile';
      return null;
    }
    case 'problem': {
      const val = draft.problem.trim();
      if (val.length < 10 || val.length > 1000) return 'errProblem';
      return null;
    }
    case 'house': {
      const val = draft.house.trim();
      if (val.length < 1 || val.length > 40) return 'errHouse';
      return null;
    }
    case 'street': {
      const val = draft.street.trim();
      if (val.length < 2 || val.length > 80) return 'errStreet';
      return null;
    }
    case 'area': {
      const val = draft.area.trim();
      if (val.length < 2 || val.length > 80) return 'errArea';
      return null;
    }
    case 'city': {
      const val = draft.city.trim();
      if (val.length < 2 || val.length > 60) return 'errCity';
      return null;
    }
    case 'landmark': {
      return draft.landmark.trim().length > 80 ? 'errLandmark' : null;
    }
    case 'mapsLink': {
      const val = draft.mapsLink.trim();
      if (!val) return null;
      if (val.length > 300 || !isValidMapsUrl(val)) return 'errMapsLink';
      return null;
    }
    case 'date': {
      return isValidBookingDate(draft.date.trim()) ? null : 'errDate';
    }
    case 'slot': {
      return draft.slot === 'morning' || draft.slot === 'afternoon' || draft.slot === 'evening'
        ? null
        : 'errSlot';
    }
    case 'notes': {
      return draft.notes.trim().length > 500 ? 'errNotes' : null;
    }
    case 'consent': {
      return consent ? null : 'errConsent';
    }
    default:
      return null;
  }
}

export const ORDERED_FIELDS: readonly BookingFieldId[] = [
  'fullName',
  'mobile',
  'altMobile',
  'problem',
  'house',
  'street',
  'area',
  'city',
  'landmark',
  'mapsLink',
  'date',
  'slot',
  'notes',
  'consent',
];

export function validateAll(draft: BookingDraft, consent: boolean): ErrorKeyMap {
  const errors: ErrorKeyMap = {};
  for (const field of ORDERED_FIELDS) {
    const errKey = validateField(field, draft, consent);
    if (errKey) {
      errors[field] = errKey;
    }
  }
  return errors;
}
