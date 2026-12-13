/**
 * Safe storage wrapper (`src/storage.ts`).
 *
 * Purpose:
 *   Provides resilient `localStorage` and `sessionStorage` helpers backed by
 *   an in-memory `Map` fallback so Private Browsing or blocked-storage contexts
 *   never crash or silently discard active session state.
 *
 * Public exports:
 *   - safeLocalGet / safeLocalSet / safeLocalRemove
 *   - safeSessionGet / safeSessionSet / safeSessionRemove
 */

const memoryLocal = new Map<string, string>();
const memorySession = new Map<string, string>();

export function safeLocalGet(key: string): string | null {
  try {
    const val = window.localStorage.getItem(key);
    if (val !== null) return val;
  } catch {
    // Fallback to in-memory store
  }
  return memoryLocal.get(key) ?? null;
}

export function safeLocalSet(key: string, value: string): void {
  memoryLocal.set(key, value);
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Keep in-memory copy when storage is unavailable
  }
}

export function safeLocalRemove(key: string): void {
  memoryLocal.delete(key);
  try {
    window.localStorage.removeItem(key);
  } catch {
    // Ignore
  }
}

export function safeSessionGet(key: string): string | null {
  try {
    const val = window.sessionStorage.getItem(key);
    if (val !== null) return val;
  } catch {
    // Fallback to in-memory store
  }
  return memorySession.get(key) ?? null;
}

export function safeSessionSet(key: string, value: string): void {
  memorySession.set(key, value);
  try {
    window.sessionStorage.setItem(key, value);
  } catch {
    // Keep in-memory copy when storage is unavailable
  }
}

export function safeSessionRemove(key: string): void {
  memorySession.delete(key);
  try {
    window.sessionStorage.removeItem(key);
  } catch {
    // Ignore
  }
}
