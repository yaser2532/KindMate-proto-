/**
 * Service catalog definitions (`src/services.ts`).
 *
 * Purpose:
 *   Defines Phase 1 home-service categories (Plumbing and Electrical) with
 *   bilingual names, descriptions, image paths, and tap-to-fill problem chips.
 *
 * Public exports:
 *   - ServiceId, ProblemChip, ServiceDefinition, SERVICES, getServiceById
 */

export type ServiceId = 'plumbing' | 'electrical';

export interface ProblemChip {
  id: string;
  en: string;
  ta: string;
  markUrgent?: boolean;
}

export interface ServiceDefinition {
  id: ServiceId;
  name: { en: string; ta: string };
  description: { en: string; ta: string };
  image: string;
  chips: readonly ProblemChip[];
}

export const SERVICES: readonly ServiceDefinition[] = [
  {
    id: 'plumbing',
    name: {
      en: 'Plumbing',
      ta: 'பிளம்பிங் (குழாய் வேலை)',
    },
    description: {
      en: 'Tap leaks, pipe repairs, water tank, motor and drain issues at home.',
      ta: 'குழாய் ஒழுக்கு, பைப் உடைப்பு, டேங்க், மோட்டார் மற்றும் அடைப்பு சரிசெய்தல்.',
    },
    image: './assets/plumbing.webp',
    chips: [
      { id: 'tap_leaking', en: 'Tap leaking', ta: 'குழாய் ஒழுகுகிறது' },
      { id: 'pipe_burst', en: 'Pipe burst', ta: 'பைப் உடைந்துவிட்டது' },
      { id: 'no_water_tank', en: 'No water in tank', ta: 'டேங்கில் தண்ணீர் வரவில்லை' },
      { id: 'blocked_drain', en: 'Blocked drain', ta: 'வடிகால் அடைப்பு' },
      { id: 'motor_not_working', en: 'Motor not working', ta: 'மோட்டார் ஓடவில்லை' },
      { id: 'toilet_flush', en: 'Toilet flush problem', ta: 'டாய்லெட் ஃப்ளஷ் பிரச்சனை' },
    ],
  },
  {
    id: 'electrical',
    name: {
      en: 'Electrical',
      ta: 'எலக்ட்ரிக்கல் (மின்சார வேலை)',
    },
    description: {
      en: 'Switches, fans, lights, MCB tripping, wiring and meter board faults.',
      ta: 'சுவிட்ச், ஃபேன், லைட், MCB டிரிப் ஆகுதல் மற்றும் வயரிங் சரிசெய்தல்.',
    },
    image: './assets/electrical.webp',
    chips: [
      { id: 'switch_not_working', en: 'Switch not working', ta: 'சுவிட்ச் வேலை செய்யவில்லை' },
      { id: 'fan_not_working', en: 'Fan not working', ta: 'ஃபேன் ஓடவில்லை' },
      { id: 'mcb_tripping', en: 'Fuse or MCB keeps tripping', ta: 'ஃப்யூஸ் அல்லது MCB அடிக்கடி டிரிப் ஆகிறது' },
      { id: 'sparks_smell', en: 'Sparks or burning smell', ta: 'தீப்பொறி அல்லது கருகிய வாடை', markUrgent: true },
      { id: 'light_fitting', en: 'Light fitting problem', ta: 'லைட் மாட்டுதல் / எரியவில்லை' },
      { id: 'meter_board', en: 'Meter or board issue', ta: 'மீட்டர் அல்லது மெயின் போர்டு பிரச்சனை' },
    ],
  },
];

export function getServiceById(id: string | undefined | null): ServiceDefinition | undefined {
  return SERVICES.find((s) => s.id === id);
}
