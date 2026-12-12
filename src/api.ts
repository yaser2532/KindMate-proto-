import { CONFIG } from './config';

export interface BookingPhotoPayload {
  name: string;
  mime: 'image/jpeg';
  data: string;
}

export interface BookingRequestPayload {
  v: 1;
  idempotencyKey: string;
  website: string; // honeypot
  turnstileToken?: string;
  fullName: string;
  mobile: string;
  altMobile: string;
  service: string;
  urgent: boolean;
  problem: string;
  notes: string;
  house: string;
  street: string;
  area: string;
  city: string;
  landmark: string;
  mapsLink: string;
  date: string;
  slot: 'morning' | 'afternoon' | 'evening';
  lang: 'en' | 'ta';
  consent: true;
  consentVersion: string;
  photos: BookingPhotoPayload[];
}

export type ApiResponse =
  | { ok: true; bookingId: string; duplicate?: boolean }
  | { ok: false; code: 'INVALID' | 'BUSY' | 'CLOSED' | 'ERROR'; fields?: string[] };

const IDEM_STORAGE_KEY = 'km_idempotency_key';

export function getOrCreateIdempotencyKey(): string {
  try {
    const existing = sessionStorage.getItem(IDEM_STORAGE_KEY);
    if (existing && existing.length >= 8) {
      return existing;
    }
  } catch {}

  const created =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : 'km-' + Date.now() + '-' + Math.random().toString(36).slice(2, 12);

  try {
    sessionStorage.setItem(IDEM_STORAGE_KEY, created);
  } catch {}
  return created;
}

export function clearIdempotencyKey(): void {
  try {
    sessionStorage.removeItem(IDEM_STORAGE_KEY);
  } catch {}
}

function waitMs(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function postOnce(payload: BookingRequestPayload): Promise<ApiResponse> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), CONFIG.FETCH_TIMEOUT_MS);

  try {
    // Content-Type: text/plain;charset=utf-8 prevents CORS preflight against Google Apps Script
    const response = await fetch(CONFIG.APPS_SCRIPT_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'text/plain;charset=utf-8',
      },
      body: JSON.stringify(payload),
      signal: controller.signal,
      redirect: 'follow',
    });

    const text = await response.text();
    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch {
      return { ok: false, code: 'ERROR' };
    }

    if (!parsed || typeof parsed !== 'object') {
      return { ok: false, code: 'ERROR' };
    }

    const obj = parsed as Record<string, unknown>;
    if (obj.ok === true && typeof obj.bookingId === 'string') {
      return {
        ok: true,
        bookingId: obj.bookingId,
        duplicate: obj.duplicate === true,
      };
    }

    const code = obj.code;
    if (code === 'INVALID' || code === 'BUSY' || code === 'CLOSED' || code === 'ERROR') {
      return {
        ok: false,
        code,
        fields: Array.isArray(obj.fields) ? obj.fields.map(String) : undefined,
      };
    }

    return { ok: false, code: 'ERROR' };
  } catch {
    return { ok: false, code: 'ERROR' };
  } finally {
    clearTimeout(timer);
  }
}

export async function submitBookingRequest(payload: BookingRequestPayload): Promise<ApiResponse> {
  const firstAttempt = await postOnce(payload);
  if (firstAttempt.ok) {
    return firstAttempt;
  }

  // Only retry automatically once after 3 seconds on transient ERROR / network failure / timeout
  if (firstAttempt.code === 'ERROR') {
    await waitMs(3000);
    return postOnce(payload);
  }

  return firstAttempt;
}
