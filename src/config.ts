/**
 * Central application configuration (`src/config.ts`).
 *
 * Purpose:
 *   Single place to configure deployment URLs, support contacts, service-area
 *   map center/radius, retention constants, Turnstile spam check, and progressive
 *   motion/video feature flags.
 *
 * Public exports:
 *   - TimeSlotConfig
 *   - CONFIG
 *   - warnPlaceholderConfig
 */

export interface TimeSlotConfig {
  id: 'morning' | 'afternoon' | 'evening';
  hoursEn: string;
  hoursTa: string;
}

export const CONFIG = {
  // TODO: Replace with your deployed Google Apps Script Web App /exec URL
  APPS_SCRIPT_URL: 'https://script.google.com/macros/s/REPLACE_WITH_YOUR_DEPLOYMENT_ID/exec',

  // TODO: Replace with KindMate official WhatsApp number (digits with country code, no +)
  WHATSAPP_NUMBER: '919999999999',

  // TODO: Replace with KindMate official support phone number
  CALL_NUMBER: '+919999999999',
  SUPPORT_PHONE: '+919999999999',

  // TODO: Replace with KindMate official support email address
  SUPPORT_EMAIL: 'support@kindmate.in',

  SERVICE_AREA: 'Vaniyambadi',
  // Verify exact launch-point coordinates on Google Maps before going live
  SERVICE_AREA_CENTER: {
    lat: 12.6819,
    lng: 78.6203,
  },
  SERVICE_AREA_RADIUS_KM: 15,

  // Map feature flags
  MAP_SEARCH_ENABLED: false,
  MAP_DEBUG_DEFAULT: false,

  CONSENT_VERSION: '2026-12-v1',

  // Optional Cloudflare Turnstile site key; leave empty '' to keep Turnstile disabled
  TURNSTILE_SITE_KEY: '',

  TIME_SLOTS: [
    { id: 'morning', hoursEn: '8:00 AM – 12:00 PM', hoursTa: 'காலை 8:00 – மதியம் 12:00' },
    { id: 'afternoon', hoursEn: '12:00 PM – 4:00 PM', hoursTa: 'மதியம் 12:00 – மாலை 4:00' },
    { id: 'evening', hoursEn: '4:00 PM – 8:00 PM', hoursTa: 'மாலை 4:00 – இரவு 8:00' },
  ] as readonly TimeSlotConfig[],

  MAX_PHOTOS: 3,
  MAX_DAYS_AHEAD: 60,
  FETCH_TIMEOUT_MS: 60000,

  // TODO: Replace grievance contact details before launch
  GRIEVANCE: {
    nameEn: 'KindMate Grievance Desk (Placeholder)',
    nameTa: 'KindMate புகார் பிரிவு (தற்காலிக தகவல்)',
    contactEn: 'Replace with designated Grievance Officer name, phone, and office address in Vaniyambadi before launch.',
    contactTa: 'வெளியீட்டிற்கு முன் வாணியம்பாடி புகார் அலுவலர் பெயர், தொலைபேசி எண் மற்றும் முகவரியை இங்கே மாற்றவும்.',
  },

  RETENTION_PHOTO_DAYS: 90,
  RETENTION_DATA_DAYS: 365,
  SHOW_DRAFT_LEGAL_BANNER: true,

  // Progressive motion & video enhancement flags
  FX_ENABLED: true,
  FX_VIDEO_ENABLED: false,
  FX_EXPLAINER_SRC: '',
} as const;

export function warnPlaceholderConfig(): void {
  const warnings: string[] = [];
  if (CONFIG.APPS_SCRIPT_URL.includes('REPLACE_WITH_YOUR_DEPLOYMENT_ID')) {
    warnings.push('APPS_SCRIPT_URL is still a placeholder in src/config.ts');
  }
  if (CONFIG.WHATSAPP_NUMBER === '919999999999') {
    warnings.push('WHATSAPP_NUMBER is still a placeholder in src/config.ts');
  }
  if (CONFIG.CALL_NUMBER === '+919999999999') {
    warnings.push('CALL_NUMBER is still a placeholder in src/config.ts');
  }
  if (CONFIG.GRIEVANCE.nameEn.includes('Placeholder')) {
    warnings.push('GRIEVANCE contact is still a placeholder in src/config.ts');
  }
  if (warnings.length > 0 && import.meta.env?.DEV) {
    console.warn('[KindMate Config] Placeholders detected before launch:\n - ' + warnings.join('\n - '));
  }
}
