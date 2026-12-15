/**
 * Booking submission API client (`src/api.ts`).
 *
 * Purpose:
 *   Sends booking requests to the standalone Google Apps Script Web App (`/exec`)
 *   using `Content-Type: text/plain;charset=utf-8` (avoiding CORS preflights),
 *   manages idempotency keys across retries, enforces a 60s timeout, and
 *   retries transient network errors once after 3 seconds.
 *
 * Public exports:
 *   - BookingPhotoPayload, BookingRequestPayload, ApiResponse
 *   - getOrCreateIdempotencyKey, clearIdempotencyKey, submitBookingRequest
 */

import { CONFIG } from './config';
import { safeSessionGet, safeSessionRemove, safeSessionSet } from './storage';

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
  lat?: number;
  lng?: number;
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
const MAX_RESPONSE_BYTES = 16384;
const MIN_SUBMIT_INTERVAL_MS = 2500;
let lastSubmitAttemptAt = 0;

function stripControlChars(value: string, maxLen: number): string {
  return String(value ?? '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .trim()
    .slice(0, maxLen);
}

export function isSafeAppsScriptUrl(urlStr: string): boolean {
  try {
    const trimmed = String(urlStr || '').trim();
    if (!trimmed || trimmed.includes('REPLACE_WITH_YOUR_DEPLOYMENT_ID')) {
      return false;
    }
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    return (
      host === 'script.google.com' ||
      host.endsWith('.script.google.com') ||
      host === 'script.googleusercontent.com' ||
      host.endsWith('.script.googleusercontent.com')
    );
  } catch {
    return false;
  }
}

function sanitizePayload(payload: BookingRequestPayload): BookingRequestPayload {
  return {
    v: 1,
    idempotencyKey: stripControlChars(payload.idempotencyKey, 80),
    website: stripControlChars(payload.website, 120),
    turnstileToken: payload.turnstileToken
      ? stripControlChars(payload.turnstileToken, 2048)
      : undefined,
    fullName: stripControlChars(payload.fullName, 60),
    mobile: stripControlChars(payload.mobile, 16),
    altMobile: stripControlChars(payload.altMobile, 16),
    service: stripControlChars(payload.service, 40),
    urgent: Boolean(payload.urgent),
    problem: stripControlChars(payload.problem, 1000),
    notes: stripControlChars(payload.notes, 500),
    house: stripControlChars(payload.house, 40),
    street: stripControlChars(payload.street, 80),
    area: stripControlChars(payload.area, 80),
    city: stripControlChars(payload.city, 60),
    landmark: stripControlChars(payload.landmark, 80),
    mapsLink: stripControlChars(payload.mapsLink, 300),
    lat: typeof payload.lat === 'number' && Number.isFinite(payload.lat) ? payload.lat : undefined,
    lng: typeof payload.lng === 'number' && Number.isFinite(payload.lng) ? payload.lng : undefined,
    date: stripControlChars(payload.date, 20),
    slot: payload.slot,
    lang: payload.lang === 'ta' ? 'ta' : 'en',
    consent: true,
    consentVersion: stripControlChars(payload.consentVersion, 40),
    photos: Array.isArray(payload.photos)
      ? payload.photos.slice(0, 3).map((p) => ({
          name: stripControlChars(p.name, 64),
          mime: 'image/jpeg',
          data: String(p.data || ''),
        }))
      : [],
  };
}

export function getOrCreateIdempotencyKey(): string {
  const existing = safeSessionGet(IDEM_STORAGE_KEY);
  if (existing && /^[a-zA-Z0-9-]{8,80}$/.test(existing)) {
    return existing;
  }

  const created =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : 'km-' + Date.now() + '-' + Math.random().toString(36).slice(2, 12);

  safeSessionSet(IDEM_STORAGE_KEY, created);
  return created;
}

export function clearIdempotencyKey(): void {
  safeSessionRemove(IDEM_STORAGE_KEY);
}

function waitMs(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function postOnce(payload: BookingRequestPayload): Promise<ApiResponse> {
  if (!isSafeAppsScriptUrl(CONFIG.APPS_SCRIPT_URL)) {
    return { ok: false, code: 'ERROR' };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), CONFIG.FETCH_TIMEOUT_MS);

  try {
    // Content-Type: text/plain;charset=utf-8 prevents CORS preflight against Google Apps Script
    const response = await fetch(CONFIG.APPS_SCRIPT_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'text/plain;charset=utf-8',
      },
      body: JSON.stringify(sanitizePayload(payload)),
      signal: controller.signal,
      redirect: 'follow',
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
    });

    const text = await response.text();
    if (!text || text.length > MAX_RESPONSE_BYTES) {
      return { ok: false, code: 'ERROR' };
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch {
      return { ok: false, code: 'ERROR' };
    }

    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { ok: false, code: 'ERROR' };
    }

    const obj = parsed as Record<string, unknown>;
    if (
      Object.prototype.hasOwnProperty.call(obj, 'ok') &&
      obj.ok === true &&
      typeof obj.bookingId === 'string' &&
      obj.bookingId.length <= 64
    ) {
      return {
        ok: true,
        bookingId: stripControlChars(obj.bookingId, 64),
        duplicate: obj.duplicate === true,
      };
    }

    const code = Object.prototype.hasOwnProperty.call(obj, 'code') ? obj.code : undefined;
    if (code === 'INVALID' || code === 'BUSY' || code === 'CLOSED' || code === 'ERROR') {
      return {
        ok: false,
        code,
        fields: Array.isArray(obj.fields)
          ? obj.fields.slice(0, 20).map((item) => stripControlChars(String(item), 32))
          : undefined,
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
  const now = Date.now();
  if (now - lastSubmitAttemptAt < MIN_SUBMIT_INTERVAL_MS) {
    return { ok: false, code: 'BUSY' };
  }
  lastSubmitAttemptAt = now;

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
