/**
 * Primary SPA router, fixed full-screen module shell, and booking wizard (`src/app.ts`).
 *
 * Purpose:
 *   Mounts the KindMate 3-module app shell (HOME, CONTACT, ABOUT) with a detached
 *   floating bottom pill navbar, manages theme, language, PWA install/SW banners,
 *   global error boundary, 5-step booking wizard overlay, Service Area map modal,
 *   Legal & Information modal (Terms, Privacy, Refund & Cancellation), and live
 *   interactive Google Maps location picker.
 *
 * Public exports:
 *   - startApp
 */

import {
  clearIdempotencyKey,
  getOrCreateIdempotencyKey,
  submitBookingRequest,
} from './api';
import { CONFIG, warnPlaceholderConfig } from './config';
import { formatDisplayDate, getSavedLang, Lang, saveLang, t, TranslationDict } from './i18n';
import {
  iconAlertTriangle,
  iconArrowLeft,
  iconArrowRight,
  iconCamera,
  iconCheckCircle,
  iconChevronRight,
  iconClose,
  iconCopy,
  iconDocumentSeal,
  iconDownload,
  iconExternalLink,
  iconHeadset,
  iconHome,
  iconInfo,
  iconLocate,
  iconMail,
  iconMapPin,
  iconMenu,
  iconMoon,
  iconPhone,
  iconSun,
  iconTarget,
  iconValidCheck,
  iconWhatsApp,
  serviceSimpleIconSvg,
  vaniyambadiStaticMapSvg,
} from './icons';
import { getConfiguredMapsKey, initPicker, PickerResult, showFallback } from './map';
import { CompressedPhoto, compressPhotoFile } from './photo';
import { getServiceById, ServiceDefinition, SERVICES } from './services';
import {
  safeLocalGet,
  safeLocalSet,
  safeSessionGet,
  safeSessionRemove,
  safeSessionSet,
} from './storage';
import {
  BookingDraft,
  BookingFieldId,
  ErrorKeyMap,
  getIstDateString,
  isCityOutsideServiceArea,
  isPinOutsideServiceArea,
  isValidLatLngPair,
  normalizeIndianMobile,
  ORDERED_FIELDS,
  roundCoord6,
  validateAll,
  validateField,
} from './validation';

const DRAFT_KEY = 'km_booking_draft';
const LAST_BOOKING_KEY = 'km_last_booking';
const THEME_KEY = 'km_theme';
const ACTIVE_SECTION_KEY = 'km_active_section';
const DRAFT_TTL_MS = 30 * 60 * 1000; // Auto-expire saved PII drafts after 30 minutes
const LAST_BOOKING_TTL_MS = 24 * 60 * 60 * 1000; // Reference ID only (zero PII)

type BookingFormState = 'idle' | 'editing' | 'submitting' | 'success' | 'error';
type MainSection = 'home' | 'contact' | 'about';
type AboutTab = 'aboutMission' | 'whyLegal';
type LegalDocType = 'terms' | 'privacy' | 'refund';

interface SavedBooking {
  bookingId: string;
  service: string;
  lang: Lang;
  time: string;
}

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

interface AppState {
  lang: Lang;
  theme: 'light' | 'dark';
  activeSection: MainSection;
  aboutTab: AboutTab;
  activeLegalModal: LegalDocType | null;
  showMapModal: boolean;
  showSidebar: boolean;
  isOnline: boolean;
  deferredInstallPrompt: BeforeInstallPromptEvent | null;
  showIosSheet: boolean;
  showInstallGuide: boolean;
  waitingSw: ServiceWorker | null;
  isSubmitting: boolean;
  toastMessage: string;
  mapsQuotaExceeded: boolean;
}

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs?: Record<string, string | boolean | number | undefined>,
  children?: (Node | string | null | undefined)[]
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (attrs) {
    for (const [key, val] of Object.entries(attrs)) {
      if (val === undefined || val === false) continue;
      if (val === true) {
        node.setAttribute(key, '');
      } else {
        node.setAttribute(key, String(val));
      }
    }
  }
  if (children) {
    for (const child of children) {
      if (child === null || child === undefined) continue;
      if (typeof child === 'string') {
        node.appendChild(document.createTextNode(child));
      } else {
        node.appendChild(child);
      }
    }
  }
  return node;
}

function getInitialTheme(): 'light' | 'dark' {
  const attr = document.documentElement.getAttribute('data-theme');
  if (attr === 'dark' || attr === 'light') return attr;
  const saved = safeLocalGet(THEME_KEY);
  if (saved === 'dark' || saved === 'light') return saved;
  return 'light';
}

function applyTheme(theme: 'light' | 'dark'): void {
  document.documentElement.setAttribute('data-theme', theme);
  if (theme === 'dark') {
    document.documentElement.classList.add('dark');
  } else {
    document.documentElement.classList.remove('dark');
  }
  safeLocalSet(THEME_KEY, theme);
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) {
    meta.setAttribute('content', theme === 'dark' ? '#1E1008' : '#FFF8EC');
  }
}

function getSavedSection(): MainSection {
  const saved = safeLocalGet(ACTIVE_SECTION_KEY);
  if (saved === 'home' || saved === 'contact' || saved === 'about') return saved;
  return 'home';
}

function saveSection(sec: MainSection): void {
  safeLocalSet(ACTIVE_SECTION_KEY, sec);
}

function isIosSafari(): boolean {
  const ua = (navigator.userAgent || '').toLowerCase();
  const isIos = /iphone|ipad|ipod/.test(ua);
  const isStandalone =
    window.matchMedia('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true;
  return isIos && !isStandalone;
}

function isStandaloneApp(): boolean {
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

function createWordmarkImg(): HTMLElement {
  const img = el('img', {
    src: './assets/aistudio/Name_without_background_32741f78.png',
    alt: 'KindMate',
    class: 'km-wordmark-img',
  });
  img.addEventListener(
    'error',
    () => {
      img.src = './assets/logo.svg';
    },
    { once: true }
  );
  return el('span', { class: 'km-wordmark-crop' }, [img]);
}

function getSafeSameOriginUrl(): string {
  try {
    const parsed = new URL(window.location.href);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return `${parsed.origin}${parsed.pathname}${parsed.hash}`;
    }
  } catch {
    // Fallback below
  }
  return './';
}

function buildWhatsAppHref(message?: string): string {
  const digits = CONFIG.WHATSAPP_NUMBER.replace(/[^0-9]/g, '');
  const base = `https://wa.me/${digits}`;
  return message ? `${base}?text=${encodeURIComponent(message)}` : base;
}

function buildCallHref(): string {
  const cleaned = CONFIG.CALL_NUMBER.replace(/[^0-9+]/g, '');
  return `tel:${cleaned}`;
}

function loadDraft(): BookingDraft {
  const fallback: BookingDraft = {
    fullName: '',
    mobile: '',
    altMobile: '',
    urgent: 'no',
    problem: '',
    house: '',
    street: '',
    area: '',
    city: CONFIG.SERVICE_AREA,
    landmark: '',
    mapsLink: '',
    lat: null,
    lng: null,
    date: '',
    slot: '',
    notes: '',
  };
  try {
    const raw = safeSessionGet(DRAFT_KEY);
    if (!raw || raw.length > 16384) return fallback;
    const envelope = JSON.parse(raw) as unknown;
    if (!envelope || typeof envelope !== 'object' || Array.isArray(envelope)) {
      clearDraft();
      return fallback;
    }
    const envObj = envelope as Record<string, unknown>;
    const expiresAt = typeof envObj.expiresAt === 'number' ? envObj.expiresAt : 0;
    const dataObj =
      Object.prototype.hasOwnProperty.call(envObj, 'data') &&
      envObj.data &&
      typeof envObj.data === 'object' &&
      !Array.isArray(envObj.data)
        ? (envObj.data as Partial<BookingDraft>)
        : null;

    if (!dataObj || !Number.isFinite(expiresAt) || Date.now() > expiresAt) {
      clearDraft();
      return fallback;
    }

    const coords = isValidLatLngPair(dataObj.lat, dataObj.lng);
    return {
      fullName: typeof dataObj.fullName === 'string' ? dataObj.fullName.slice(0, 60) : '',
      mobile: typeof dataObj.mobile === 'string' ? dataObj.mobile.slice(0, 16) : '',
      altMobile: typeof dataObj.altMobile === 'string' ? dataObj.altMobile.slice(0, 16) : '',
      urgent: dataObj.urgent === 'yes' ? 'yes' : 'no',
      problem: typeof dataObj.problem === 'string' ? dataObj.problem.slice(0, 1000) : '',
      house: typeof dataObj.house === 'string' ? dataObj.house.slice(0, 40) : '',
      street: typeof dataObj.street === 'string' ? dataObj.street.slice(0, 80) : '',
      area: typeof dataObj.area === 'string' ? dataObj.area.slice(0, 80) : '',
      city:
        typeof dataObj.city === 'string' && dataObj.city.trim()
          ? dataObj.city.slice(0, 60)
          : CONFIG.SERVICE_AREA,
      landmark: typeof dataObj.landmark === 'string' ? dataObj.landmark.slice(0, 80) : '',
      mapsLink: typeof dataObj.mapsLink === 'string' ? dataObj.mapsLink.slice(0, 300) : '',
      lat: coords.ok && coords.lat !== undefined ? coords.lat : null,
      lng: coords.ok && coords.lng !== undefined ? coords.lng : null,
      date: typeof dataObj.date === 'string' ? dataObj.date.slice(0, 20) : '',
      slot:
        dataObj.slot === 'morning' || dataObj.slot === 'afternoon' || dataObj.slot === 'evening'
          ? dataObj.slot
          : '',
      notes: typeof dataObj.notes === 'string' ? dataObj.notes.slice(0, 500) : '',
    };
  } catch {
    clearDraft();
    return fallback;
  }
}

function saveDraft(draft: BookingDraft): void {
  try {
    safeSessionSet(
      DRAFT_KEY,
      JSON.stringify({
        v: 1,
        expiresAt: Date.now() + DRAFT_TTL_MS,
        data: draft,
      })
    );
  } catch {
    // Ignore serialization edge errors
  }
}

function clearDraft(): void {
  safeSessionRemove(DRAFT_KEY);
}

function loadLastBooking(): SavedBooking | null {
  try {
    const raw = safeLocalGet(LAST_BOOKING_KEY);
    if (!raw || raw.length > 1024) return null;
    const obj = JSON.parse(raw) as unknown;
    if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return null;
    const rec = obj as Partial<SavedBooking> & { expiresAt?: unknown };
    if (
      typeof rec.bookingId !== 'string' ||
      !rec.bookingId ||
      rec.bookingId.length > 64 ||
      typeof rec.service !== 'string' ||
      !rec.service
    ) {
      return null;
    }
    if (typeof rec.expiresAt === 'number' && Date.now() > rec.expiresAt) {
      return null;
    }
    return {
      bookingId: rec.bookingId,
      service: rec.service,
      lang: rec.lang === 'ta' ? 'ta' : 'en',
      time: typeof rec.time === 'string' ? rec.time.slice(0, 40) : new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

export function startApp(root: HTMLElement): { setWaitingSw: (sw: ServiceWorker) => void } {
  warnPlaceholderConfig();

  const initialHash = window.location.hash || '#/';
  const initialSavedSection: MainSection =
    initialHash === '#/contact'
      ? 'contact'
      : initialHash === '#/about' ||
        initialHash === '#/privacy' ||
        initialHash === '#/terms' ||
        initialHash === '#/refund'
      ? 'about'
      : getSavedSection();

  const state: AppState = {
    lang: getSavedLang(),
    theme: getInitialTheme(),
    activeSection: initialSavedSection,
    aboutTab:
      initialHash === '#/privacy' || initialHash === '#/terms' || initialHash === '#/refund'
        ? 'whyLegal'
        : 'aboutMission',
    activeLegalModal:
      initialHash === '#/privacy'
        ? 'privacy'
        : initialHash === '#/terms'
        ? 'terms'
        : initialHash === '#/refund'
        ? 'refund'
        : null,
    showMapModal: false,
    showSidebar: false,
    isOnline: typeof navigator !== 'undefined' ? navigator.onLine : true,
    deferredInstallPrompt: null,
    showIosSheet: false,
    showInstallGuide: false,
    waitingSw: null,
    isSubmitting: false,
    toastMessage: '',
    mapsQuotaExceeded: false,
  };

  let toastTimer: ReturnType<typeof setTimeout> | null = null;
  let activeRouteCleanup: (() => void) | null = null;
  let lastAnimatedSection: MainSection | null = null;
  let fatalShown = false;

  function renderFatalFallback(): void {
    if (fatalShown) return;
    fatalShown = true;
    const lang = state.lang;
    const reloadBtn = el(
      'button',
      { type: 'button', class: 'km-btn km-btn-primary w-full' },
      [t(lang, 'fatalReloadBtn')]
    );
    reloadBtn.addEventListener('click', () => window.location.reload());

    root.replaceChildren(
      el('div', { class: 'km-app-frame justify-center p-6' }, [
        el('div', { class: 'km-card p-6 flex flex-col gap-4 text-center items-center' }, [
          iconAlertTriangle(32),
          el('h1', { class: 'text-xl font-semibold' }, [t(lang, 'fatalHeading')]),
          el('p', { class: 'text-sm', style: 'color: var(--text-secondary);' }, [t(lang, 'fatalBody')]),
          reloadBtn,
          el('div', { class: 'grid grid-cols-2 gap-2.5 w-full' }, [
            el('a', { href: buildCallHref(), class: 'km-btn km-btn-secondary' }, [
              iconPhone(16),
              el('span', {}, [t(lang, 'callLabel')]),
            ]),
            el(
              'a',
              {
                href: buildWhatsAppHref(),
                target: '_blank',
                rel: 'noopener noreferrer',
                referrerpolicy: 'no-referrer',
                class: 'km-btn km-btn-secondary',
              },
              [iconWhatsApp(16), el('span', {}, [t(lang, 'whatsappLabel')])]
            ),
          ]),
        ]),
      ])
    );
  }

  window.addEventListener('error', () => {
    renderFatalFallback();
  });
  window.addEventListener('unhandledrejection', () => {
    renderFatalFallback();
  });

  function showToast(msg: string): void {
    state.toastMessage = msg;
    renderToast();
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      state.toastMessage = '';
      renderToast();
    }, 3200);
  }

  function renderToast(): void {
    const existing = document.getElementById('km-toast-region');
    if (existing) existing.remove();
    if (!state.toastMessage) return;
    const toast = el(
      'div',
      { id: 'km-toast-region', class: 'km-toast', role: 'status', 'aria-live': 'polite' },
      [state.toastMessage]
    );
    document.body.appendChild(toast);
  }

  window.addEventListener('online', () => {
    state.isOnline = true;
    render(false);
  });
  window.addEventListener('offline', () => {
    state.isOnline = false;
    render(false);
  });
  window.addEventListener('beforeinstallprompt', (evt) => {
    evt.preventDefault();
    state.deferredInstallPrompt = evt as BeforeInstallPromptEvent;
    render(false);
  });
  window.addEventListener('appinstalled', () => {
    state.deferredInstallPrompt = null;
    state.showIosSheet = false;
    render(false);
  });

  window.addEventListener('beforeunload', (evt) => {
    if (state.isSubmitting) {
      evt.preventDefault();
      evt.returnValue = '';
    }
  });

  window.addEventListener('gmp-quota-exceeded', () => {
    if (!state.mapsQuotaExceeded) {
      state.mapsQuotaExceeded = true;
      render(false);
    }
  });

  function parseRoute():
    | { name: 'section'; section: MainSection }
    | { name: 'book'; service: ServiceDefinition }
    | { name: 'done' }
    | { name: 'legal'; doc: LegalDocType } {
    const rawHash = window.location.hash || '#/';
    const clean = rawHash.replace(/^#/, '');
    if (clean === '' || clean === '/') {
      return { name: 'section', section: state.activeSection };
    }
    if (clean === '/home') return { name: 'section', section: 'home' };
    if (clean === '/contact') return { name: 'section', section: 'contact' };
    if (clean === '/about') return { name: 'section', section: 'about' };
    if (clean === '/done') return { name: 'done' };
    if (clean === '/privacy') return { name: 'legal', doc: 'privacy' };
    if (clean === '/terms') return { name: 'legal', doc: 'terms' };
    if (clean === '/refund') return { name: 'legal', doc: 'refund' };
    if (clean.startsWith('/book/')) {
      const id = clean.slice('/book/'.length).replace(/\/+$/, '');
      if (/^[a-z0-9-]+$/.test(id)) {
        const svc = getServiceById(id);
        if (svc) return { name: 'book', service: svc };
      }
    }
    // Any unknown / neutralized route falls back safely to Home
    return { name: 'section', section: 'home' };
  }

  function switchSection(section: MainSection): void {
    state.activeSection = section;
    state.activeLegalModal = null;
    state.showMapModal = false;
    state.showSidebar = false;
    saveSection(section);
    const targetHash = section === 'home' ? '#/' : `#/${section}`;
    try {
      if (window.location.hash !== targetHash) {
        window.history.replaceState(null, '', targetHash);
      }
    } catch {
      window.location.hash = targetHash;
    }
    render(true);
  }

  function navigate(hash: string): void {
    state.showSidebar = false;
    if (hash === '#/home' || hash === '#/') {
      state.activeSection = 'home';
      saveSection('home');
    } else if (hash === '#/contact') {
      state.activeSection = 'contact';
      saveSection('contact');
    } else if (hash === '#/about') {
      state.activeSection = 'about';
      saveSection('about');
    }

    if (window.location.hash === hash) {
      render(true);
      return;
    }
    window.location.hash = hash;
  }

  async function triggerInstallApp(): Promise<void> {
    if (state.deferredInstallPrompt) {
      await state.deferredInstallPrompt.prompt();
      const choice = await state.deferredInstallPrompt.userChoice;
      if (choice.outcome === 'accepted') {
        state.deferredInstallPrompt = null;
      }
      render(false);
      return;
    }
    if (isIosSafari()) {
      state.showIosSheet = true;
      renderIosSheet();
      return;
    }
    state.showInstallGuide = true;
    renderInstallGuideSheet();
  }

  function renderAppHeader(isHome: boolean): HTMLElement {
    const brandContent = createWordmarkImg();
    const centerBrand = isHome
      ? el('div', { class: 'km-wordmark-wrap km-app-wordmark-wrap' }, [brandContent])
      : (() => {
          const link = el(
            'a',
            {
              href: '#/',
              class: 'km-wordmark-wrap km-app-wordmark-wrap',
              'aria-label': 'KindMate',
            },
            [brandContent]
          );
          link.addEventListener('click', (ev) => {
            ev.preventDefault();
            switchSection('home');
          });
          return link;
        })();

    return el('header', { class: 'km-app-header' }, [
      createSidebarMenuBtn(),
      el('div', { class: 'km-app-header-center' }, [centerBrand]),
      el('span', { class: 'w-10 shrink-0', 'aria-hidden': 'true' }),
    ]);
  }

  function createSidebarMenuBtn(): HTMLButtonElement {
    const lang = state.lang;
    const btn = el(
      'button',
      {
        type: 'button',
        class: 'km-ctrl-chip',
        'aria-label': t(lang, 'navMenuOpenAria'),
        'aria-expanded': state.showSidebar ? 'true' : 'false',
      },
      [iconMenu(19)]
    );
    btn.addEventListener('click', () => {
      state.showSidebar = !state.showSidebar;
      render(false);
    });
    return btn;
  }

  function buildSidebarDrawer(): HTMLElement {
    const lang = state.lang;
    const standalone = isStandaloneApp();

    const closeBtn = el(
      'button',
      {
        type: 'button',
        class: 'km-ctrl-chip',
        'aria-label': t(lang, 'navMenuCloseAria'),
      },
      [iconClose(18)]
    );
    closeBtn.addEventListener('click', () => {
      state.showSidebar = false;
      render(false);
    });

    const mapBtn = el('button', { type: 'button', class: 'km-sidebar-item' }, [
      el('div', { class: 'flex items-center gap-2.5 min-w-0' }, [
        el('span', { class: 'shrink-0', style: 'color: var(--gold-copper);' }, [iconMapPin(19)]),
        el('div', { class: 'min-w-0' }, [
          el('p', { class: 'text-sm font-bold truncate' }, [t(lang, 'homeServiceAreaBtn')]),
          el('p', { class: 'text-xs truncate', style: 'color: var(--text-secondary);' }, [
            t(lang, 'menuAreaSub', { km: CONFIG.SERVICE_AREA_RADIUS_KM }),
          ]),
        ]),
      ]),
      iconChevronRight(16),
    ]);
    mapBtn.addEventListener('click', () => {
      state.showSidebar = false;
      state.showMapModal = true;
      render(false);
    });

    const installBtn = !standalone
      ? (() => {
          const b = el('button', { type: 'button', class: 'km-sidebar-item' }, [
            el('div', { class: 'flex items-center gap-2.5 min-w-0' }, [
              el('span', { class: 'shrink-0', style: 'color: var(--gold-copper);' }, [
                iconDownload(19),
              ]),
              el('div', { class: 'min-w-0' }, [
                el('p', { class: 'text-sm font-bold truncate' }, [t(lang, 'navInstallApp')]),
                el('p', { class: 'text-xs truncate', style: 'color: var(--text-secondary);' }, [
                  t(lang, 'menuInstallSub'),
                ]),
              ]),
            ]),
            iconChevronRight(16),
          ]);
          b.addEventListener('click', () => {
            state.showSidebar = false;
            render(false);
            void triggerInstallApp();
          });
          return b;
        })()
      : null;

    const makeLangChoice = (code: Lang, label: string) => {
      const btn = el(
        'button',
        {
          type: 'button',
          class: 'km-sidebar-seg-btn',
          'aria-pressed': state.lang === code ? 'true' : 'false',
        },
        [label]
      );
      btn.addEventListener('click', () => {
        if (state.lang !== code) {
          state.lang = code;
          saveLang(code);
          render(false);
        }
      });
      return btn;
    };

    const langGroup = el('div', { class: 'km-sidebar-group' }, [
      el('p', { class: 'text-xs font-bold', style: 'color: var(--text-secondary);' }, [
        t(lang, 'langToggleLabel'),
      ]),
      el('div', { class: 'km-sidebar-seg' }, [
        makeLangChoice('en', t(lang, 'langEn')),
        makeLangChoice('ta', t(lang, 'langTa')),
      ]),
    ]);

    const makeThemeChoice = (mode: 'light' | 'dark', label: string, icon: SVGSVGElement) => {
      const btn = el(
        'button',
        {
          type: 'button',
          class: 'km-sidebar-seg-btn',
          'aria-pressed': state.theme === mode ? 'true' : 'false',
        },
        [icon, el('span', {}, [label])]
      );
      btn.addEventListener('click', () => {
        if (state.theme !== mode) {
          state.theme = mode;
          applyTheme(mode);
          render(false);
        }
      });
      return btn;
    };

    const themeGroup = el('div', { class: 'km-sidebar-group' }, [
      el('p', { class: 'text-xs font-bold', style: 'color: var(--text-secondary);' }, [
        t(lang, 'menuThemeLabel'),
      ]),
      el('div', { class: 'km-sidebar-seg' }, [
        makeThemeChoice('light', t(lang, 'navThemeLight'), iconSun(15)),
        makeThemeChoice('dark', t(lang, 'navThemeDark'), iconMoon(15)),
      ]),
    ]);

    const panel = el(
      'aside',
      {
        class: 'km-sidebar-panel',
        role: 'dialog',
        'aria-modal': 'true',
        'aria-label': t(lang, 'navMenuOpenAria'),
      },
      [
        el('div', { class: 'km-sidebar-top' }, [
          el('div', { class: 'km-wordmark-wrap' }, [createWordmarkImg()]),
          closeBtn,
        ]),
        el('div', { class: 'km-scroll-inner flex flex-col gap-2.5 flex-1 min-h-0' }, [
          mapBtn,
          installBtn,
          langGroup,
          themeGroup,
        ]),
      ]
    );

    const backdrop = el('div', { class: 'km-sidebar-backdrop' }, [panel]);
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) {
        state.showSidebar = false;
        render(false);
      }
    });
    return backdrop;
  }

  /* Sidebar-triggered menu & drawer helpers defined above; header is unified via renderAppHeader() */

  function renderBanners(): HTMLElement | null {
    const lang = state.lang;
    const items: HTMLElement[] = [];

    if (state.mapsQuotaExceeded) {
      items.push(
        el(
          'div',
          {
            role: 'alert',
            class: 'km-banner-pill',
            style: 'background-color: var(--warn-bg); color: var(--warn-text); border: 1px solid var(--warn-border);',
          },
          [
            el('div', { class: 'flex items-center gap-2 min-w-0' }, [
              iconAlertTriangle(16),
              el('span', { class: 'truncate' }, [t(lang, 'quotaBannerText')]),
            ]),
            el(
              'a',
              {
                href: 'https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors',
                target: '_blank',
                rel: 'noopener noreferrer',
                referrerpolicy: 'no-referrer',
                class: 'underline shrink-0',
                style: 'color: inherit;',
              },
              [t(lang, 'quotaBannerLink')]
            ),
          ]
        )
      );
    }

    if (!state.isOnline) {
      items.push(
        el(
          'div',
          {
            role: 'status',
            'aria-live': 'polite',
            class: 'km-banner-pill',
            style: 'background-color: var(--warn-bg); color: var(--warn-text); border: 1px solid var(--warn-border);',
          },
          [
            el('div', { class: 'flex items-center gap-2 min-w-0' }, [
              iconAlertTriangle(16),
              el('span', {}, [t(lang, 'offlineBanner')]),
            ]),
          ]
        )
      );
    }

    if (state.waitingSw) {
      const updateBtn = el(
        'button',
        {
          type: 'button',
          class: 'km-btn km-btn-primary',
          style: 'min-height: 34px; padding: 4px 12px; font-size: 0.78rem;',
        },
        [t(lang, 'updateBannerAction')]
      );
      updateBtn.addEventListener('click', () => {
        state.waitingSw?.postMessage({ type: 'SKIP_WAITING' });
      });
      items.push(
        el('div', { role: 'status', class: 'km-banner-pill km-card' }, [
          el('span', { class: 'truncate' }, [t(lang, 'updateBannerText')]),
          updateBtn,
        ])
      );
    }

    if (items.length === 0) return null;
    return el('div', { class: 'km-banners' }, items);
  }

  function renderFloatingNavbar(activeSection: MainSection): HTMLElement {
    const lang = state.lang;
    const navSpecs: Array<{
      id: MainSection;
      label: string;
      icon: (filled: boolean) => SVGSVGElement;
    }> = [
      { id: 'home', label: t(lang, 'navHome'), icon: (filled) => iconHome(18, filled) },
      { id: 'contact', label: t(lang, 'navContact'), icon: (filled) => iconPhone(18, filled) },
      { id: 'about', label: t(lang, 'navAbout'), icon: (filled) => iconInfo(18, filled) },
    ];

    const buttons = navSpecs.map((item) => {
      const isActive = activeSection === item.id;
      const btn = el(
        'button',
        {
          type: 'button',
          class: 'km-nav-item',
          'data-nav-tab': item.id,
          'aria-current': isActive ? 'page' : undefined,
        },
        [
          item.icon(isActive),
          el('span', { class: 'km-nav-label' }, [item.label]),
        ]
      );
      btn.addEventListener('click', () => {
        if (state.activeSection !== item.id) {
          switchSection(item.id);
        }
      });
      return btn;
    });

    const navPill = el(
      'nav',
      {
        class: 'km-floating-nav',
        'aria-label': 'Primary Navigation',
      },
      buttons
    );

    return el('div', { class: 'km-floating-nav-dock' }, [navPill]);
  }

  /* ============================================================================
   * SECTION 1: HOME (Single-screen, zero page scroll)
   * ============================================================================ */
  function buildHomeView(animate: boolean): HTMLElement {
    const lang = state.lang;

    const header = renderAppHeader(true);

    const headline = el('div', { class: 'km-home-hero' }, [
      el('h1', { id: 'page-heading', tabindex: '-1', class: 'km-home-headline' }, [
        t(lang, 'heroHeadlinePart1'),
        el('span', { class: 'km-home-headline-accent' }, [t(lang, 'heroHeadlineAccent')]),
      ]),
      el('p', { class: 'km-home-subtitle' }, [t(lang, 'heroSubtitle')]),
    ]);

    const servicesTitleDivider = el('div', { class: 'km-section-divider-title' }, [
      el('h2', { class: 'km-pill-heading' }, [t(lang, 'servicesHeading')]),
    ]);

    const servicesGrid = el(
      'div',
      { class: 'km-home-services-grid' },
      SERVICES.map((svc) => {
        const iconBox = el('div', { class: 'flex items-center justify-center' }, [
          serviceSimpleIconSvg(svc.id),
        ]);

        const tileBtn = el(
          'a',
          {
            href: `#/book/${svc.id}`,
            class: 'km-service-tile',
          },
          [
            iconBox,
            el('div', { class: 'w-full' }, [
              el('h3', { class: 'km-service-tile-title' }, [svc.name[lang]]),
              el('p', { class: 'km-service-tile-desc' }, [svc.description[lang]]),
            ]),
            el(
              'span',
              {
                class: 'km-btn km-btn-primary w-full mt-2',
                style: 'min-height: 38px; padding: 6px 8px; font-size: clamp(0.7rem, 2.3vw, 0.78rem); line-height: 1.15;',
              },
              [t(lang, 'selectServiceBtn')]
            ),
          ]
        );
        return tileBtn;
      })
    );

    const areaMapBtn = el(
      'button',
      {
        type: 'button',
        class: 'km-btn km-btn-secondary shrink-0',
        style: 'min-height: 34px; padding: 4px 12px; font-size: 0.74rem;',
      },
      [iconMapPin(14), el('span', {}, [t(lang, 'homeServiceAreaBtn')])]
    );
    areaMapBtn.addEventListener('click', () => {
      state.showMapModal = true;
      render(false);
    });

    const areaStrip = el('div', { class: 'km-home-area-bar' }, [
      el('span', { class: 'truncate' }, [t(lang, 'heroAreaNote')]),
      areaMapBtn,
    ]);

    return el(
      'section',
      {
        class: `km-module-view${animate ? ' km-module-enter' : ''}`,
        'aria-labelledby': 'page-heading',
      },
      [
        header,
        el('div', { class: 'km-home-body km-scroll-inner' }, [
          headline,
          servicesTitleDivider,
          servicesGrid,
          areaStrip,
        ]),
      ]
    );
  }

  /* ============================================================================
   * SECTION 2: CONTACT (3 horizontal cards fitting cleanly in 1 screen)
   * ============================================================================ */
  function buildContactView(animate: boolean): HTMLElement {
    const lang = state.lang;

    const titleWrap = el('div', { class: 'km-section-divider-title' }, [
      el('h1', { id: 'page-heading', tabindex: '-1', class: 'text-xl sm:text-2xl font-bold' }, [
        t(lang, 'contactTitle'),
      ]),
    ]);

    const makeContactCard = (
      iconNode: SVGSVGElement,
      title: string,
      desc: string,
      actionEl: HTMLElement
    ) =>
      el('article', { class: 'km-card km-split-card' }, [
        el('div', { class: 'km-split-icon-col' }, [iconNode]),
        el('div', { class: 'flex flex-col gap-1.5 min-w-0' }, [
          el('h2', { class: 'text-base sm:text-lg font-bold leading-tight' }, [title]),
          el('p', { class: 'text-xs sm:text-sm leading-snug', style: 'color: var(--text-secondary);' }, [
            desc,
          ]),
          el('div', { class: 'pt-0.5' }, [actionEl]),
        ]),
      ]);

    const callCard = makeContactCard(
      iconHeadset(34),
      t(lang, 'contactSupportTitle'),
      t(lang, 'contactSupportDesc'),
      el('a', { href: buildCallHref(), class: 'km-btn km-btn-primary' }, [
        iconPhone(15),
        el('span', {}, [t(lang, 'contactCallBtn')]),
      ])
    );

    const emailCard = makeContactCard(
      iconMail(34),
      t(lang, 'contactEmailTitle'),
      t(lang, 'contactEmailDesc'),
      el('a', { href: `mailto:${CONFIG.SUPPORT_EMAIL}`, class: 'km-btn km-btn-primary' }, [
        el('span', {}, [t(lang, 'contactEmailBtn')]),
      ])
    );

    const waCard = makeContactCard(
      iconWhatsApp(30),
      t(lang, 'contactWaTitle'),
      t(lang, 'contactWaDesc'),
      el(
        'a',
        {
          href: buildWhatsAppHref(),
          target: '_blank',
          rel: 'noopener noreferrer',
          referrerpolicy: 'no-referrer',
          class: 'km-btn km-btn-primary',
        },
        [iconWhatsApp(15), el('span', {}, [t(lang, 'contactWaBtn')])]
      )
    );

    return el(
      'section',
      {
        class: `km-module-view${animate ? ' km-module-enter' : ''}`,
        'aria-labelledby': 'page-heading',
      },
      [
        renderAppHeader(false),
        el('div', { class: 'km-section-content' }, [
          titleWrap,
          el('div', { class: 'km-contact-stack km-scroll-inner' }, [callCard, emailCard, waCard]),
        ]),
      ]
    );
  }

  /* ============================================================================
   * SECTION 3: ABOUT (2 Combined Segments + Legal modal sheet)
   * ============================================================================ */
  function buildAboutView(animate: boolean): HTMLElement {
    const lang = state.lang;

    const titleWrap = el('div', { class: 'km-section-divider-title' }, [
      el('h1', { id: 'page-heading', tabindex: '-1', class: 'text-lg sm:text-xl font-bold' }, [
        t(lang, 'aboutTitle'),
      ]),
    ]);

    const tabs: Array<{ id: AboutTab; label: string }> = [
      { id: 'aboutMission', label: t(lang, 'aboutTabOverviewMission') },
      { id: 'whyLegal', label: t(lang, 'aboutTabWhyLegal') },
    ];

    const tabBar = el(
      'div',
      { class: 'km-segmented-tabs', role: 'tablist', 'aria-label': t(lang, 'aboutTitle') },
      tabs.map((tab) => {
        const b = el(
          'button',
          {
            type: 'button',
            role: 'tab',
            class: 'km-seg-tab',
            'aria-selected': state.aboutTab === tab.id ? 'true' : 'false',
          },
          [tab.label]
        );
        b.addEventListener('click', () => {
          if (state.aboutTab !== tab.id) {
            state.aboutTab = tab.id;
            render(false);
          }
        });
        return b;
      })
    );

    let panelStack: HTMLElement;

    if (state.aboutTab === 'aboutMission') {
      const overviewCard = el('article', { class: 'km-card km-split-card km-about-card', style: 'align-items: start;' }, [
        el('div', { class: 'km-split-icon-col' }, [iconInfo(32)]),
        el('div', { class: 'flex flex-col gap-1 min-w-0' }, [
          el('h2', { class: 'text-sm sm:text-base font-bold' }, [t(lang, 'aboutUsCardTitle')]),
          el('p', { class: 'text-xs sm:text-sm leading-snug', style: 'color: var(--text-secondary);' }, [
            t(lang, 'aboutPlatformDesc'),
          ]),
          el('p', { class: 'text-xs font-semibold pt-0.5', style: 'color: var(--text-primary);' }, [
            t(lang, 'aboutServingNote'),
          ]),
        ]),
      ]);

      const missionCard = el('article', { class: 'km-card km-split-card km-about-card', style: 'align-items: start;' }, [
        el('div', { class: 'km-split-icon-col' }, [iconTarget(34)]),
        el('div', { class: 'flex flex-col gap-1 min-w-0' }, [
          el('h2', { class: 'text-sm sm:text-base font-bold' }, [t(lang, 'aboutMissionTitle')]),
          el('p', { class: 'text-xs sm:text-sm leading-snug', style: 'color: var(--text-secondary);' }, [
            t(lang, 'aboutMissionBody'),
          ]),
        ]),
      ]);

      panelStack = el('div', { class: 'km-about-combo-stack' }, [overviewCard, missionCard]);
    } else {
      const bullets = (['aboutWhy1', 'aboutWhy2', 'aboutWhy3', 'aboutWhy4'] as const).map((k) =>
        el('li', { class: 'flex items-start gap-1.5 text-xs sm:text-sm leading-snug' }, [
          el('span', { class: 'shrink-0 mt-0.5', style: 'color: var(--gold-copper);' }, [
            iconCheckCircle(15),
          ]),
          el('span', { style: 'color: var(--text-primary);' }, [t(lang, k) as string]),
        ])
      );
      const whyCard = el('article', { class: 'km-card km-split-card km-about-card', style: 'align-items: start;' }, [
        el('div', { class: 'km-split-icon-col' }, [iconCheckCircle(32)]),
        el('div', { class: 'flex flex-col gap-1.5 min-w-0' }, [
          el('h2', { class: 'text-sm sm:text-base font-bold' }, [t(lang, 'aboutWhyTitle')]),
          el('ul', { class: 'space-y-1 list-none p-0 m-0' }, bullets),
        ]),
      ]);

      const makeLegalRow = (doc: LegalDocType, label: string) => {
        const row = el('button', { type: 'button', class: 'km-legal-row-btn' }, [
          el('span', { class: 'truncate' }, [label]),
          iconChevronRight(16),
        ]);
        row.addEventListener('click', () => {
          state.activeLegalModal = doc;
          render(false);
        });
        return row;
      };

      const legalCard = el('article', { class: 'km-card km-split-card km-about-card', style: 'align-items: start;' }, [
        el('div', { class: 'km-split-icon-col' }, [iconDocumentSeal(32)]),
        el('div', { class: 'flex flex-col gap-1.5 min-w-0' }, [
          el('h2', { class: 'text-sm sm:text-base font-bold' }, [t(lang, 'aboutLegalTitle')]),
          makeLegalRow('terms', t(lang, 'footerTerms')),
          makeLegalRow('privacy', t(lang, 'footerPrivacy')),
          makeLegalRow('refund', t(lang, 'footerRefund')),
        ]),
      ]);

      panelStack = el('div', { class: 'km-about-combo-stack' }, [whyCard, legalCard]);
    }

    return el(
      'section',
      {
        class: `km-module-view${animate ? ' km-module-enter' : ''}`,
        'aria-labelledby': 'page-heading',
      },
      [
        renderAppHeader(false),
        el('div', { class: 'km-section-content' }, [
          titleWrap,
          tabBar,
          el('div', { class: 'km-about-panel km-scroll-inner' }, [panelStack]),
        ]),
      ]
    );
  }

  /* ============================================================================
   * OVERLAY: SERVICE AREA MAP SHEET (Triggered cleanly from Home)
   * ============================================================================ */
  function buildServiceAreaOverlay(): HTMLElement {
    const lang = state.lang;
    const closeBtn = el(
      'button',
      { type: 'button', class: 'km-icon-btn', 'aria-label': t(lang, 'installGuideClose') },
      [iconClose(18)]
    );
    closeBtn.addEventListener('click', () => {
      state.showMapModal = false;
      render(false);
    });

    const bookFromArea = (serviceId: 'plumbing' | 'electrical') => {
      const current = loadDraft();
      current.city = CONFIG.SERVICE_AREA;
      saveDraft(current);
      state.showMapModal = false;
      navigate(`#/book/${serviceId}`);
    };

    const bookPlumbingBtn = el(
      'button',
      { type: 'button', class: 'km-btn km-btn-primary w-full' },
      [t(lang, 'mapBookPlumbing')]
    );
    bookPlumbingBtn.addEventListener('click', () => bookFromArea('plumbing'));

    const bookElectricalBtn = el(
      'button',
      { type: 'button', class: 'km-btn km-btn-secondary w-full' },
      [t(lang, 'mapBookElectrical')]
    );
    bookElectricalBtn.addEventListener('click', () => bookFromArea('electrical'));

    const openExternalMapsBtn = el(
      'a',
      {
        href: `https://www.google.com/maps/search/?api=1&query=${CONFIG.SERVICE_AREA_CENTER.lat},${CONFIG.SERVICE_AREA_CENTER.lng}`,
        target: '_blank',
        rel: 'noopener noreferrer',
        referrerpolicy: 'no-referrer',
        class: 'km-btn km-btn-secondary w-full',
      },
      [el('span', {}, [t(lang, 'mapOpenExternal')]), iconExternalLink(16)]
    );

    return el(
      'div',
      {
        class: 'km-overlay-view',
        role: 'dialog',
        'aria-modal': 'true',
        'aria-labelledby': 'km-map-modal-title',
      },
      [
        el('div', { class: 'km-wizard-topbar' }, [
          el('div', { class: 'flex items-center gap-2 min-w-0' }, [
            iconMapPin(20),
            el('h2', { id: 'km-map-modal-title', class: 'text-base sm:text-lg font-bold truncate' }, [
              t(lang, 'mapHeading'),
            ]),
          ]),
          closeBtn,
        ]),
        el('div', { class: 'km-wizard-body km-scroll-inner flex flex-col gap-3.5' }, [
          el('p', { class: 'text-sm', style: 'color: var(--text-secondary);' }, [
            t(lang, 'mapSubheading', { km: CONFIG.SERVICE_AREA_RADIUS_KM }),
          ]),
          el('div', { class: 'km-static-map-frame' }, [vaniyambadiStaticMapSvg(lang)]),
          el('div', { class: 'km-card p-3.5 text-sm' }, [
            el('p', { class: 'font-bold' }, [t(lang, 'footerServiceAreaValue')]),
            el('p', { class: 'text-xs mt-0.5', style: 'color: var(--text-secondary);' }, [
              t(lang, 'mapAreaRadiusNote', { km: CONFIG.SERVICE_AREA_RADIUS_KM }),
            ]),
          ]),
          el('div', { class: 'flex flex-col gap-2.5' }, [
            bookPlumbingBtn,
            bookElectricalBtn,
            openExternalMapsBtn,
          ]),
        ]),
      ]
    );
  }

  /* ============================================================================
   * OVERLAY: LEGAL MODAL (Terms, Privacy, Refund & Cancellation)
   * ============================================================================ */
  function buildLegalOverlay(doc: LegalDocType, isStandaloneHashRoute: boolean): HTMLElement {
    const lang = state.lang;
    const title = t(
      lang,
      doc === 'privacy' ? 'privacyTitle' : doc === 'terms' ? 'termsTitle' : 'refundTitle'
    );
    const intro = t(
      lang,
      doc === 'privacy' ? 'privacyIntro' : doc === 'terms' ? 'termsIntro' : 'refundIntro'
    );
    const sections = t(
      lang,
      doc === 'privacy'
        ? 'privacySections'
        : doc === 'terms'
        ? 'termsSections'
        : 'refundSections'
    ) as readonly { heading: string; body: string }[];

    const closeBtn = el(
      'button',
      { type: 'button', class: 'km-icon-btn', 'aria-label': t(lang, 'installGuideClose') },
      [iconClose(18)]
    );
    closeBtn.addEventListener('click', () => {
      state.activeLegalModal = null;
      if (isStandaloneHashRoute) {
        switchSection('about');
      } else {
        render(false);
      }
    });

    const contentNodes: HTMLElement[] = [];
    if (CONFIG.SHOW_DRAFT_LEGAL_BANNER) {
      contentNodes.push(
        el(
          'div',
          {
            class: 'p-3 rounded-xl text-xs font-semibold',
            role: 'note',
            style: 'background-color: var(--warn-bg); color: var(--warn-text); border: 1px solid var(--warn-border);',
          },
          [t(lang, 'draftBanner')]
        )
      );
    }

    contentNodes.push(
      el('p', { class: 'text-sm', style: 'color: var(--text-secondary);' }, [intro])
    );

    sections.forEach((sec) => {
      const renderedBody = sec.body
        .replaceAll('{photoDays}', String(CONFIG.RETENTION_PHOTO_DAYS))
        .replaceAll('{dataDays}', String(CONFIG.RETENTION_DATA_DAYS))
        .replaceAll('{grievanceName}', lang === 'ta' ? CONFIG.GRIEVANCE.nameTa : CONFIG.GRIEVANCE.nameEn)
        .replaceAll('{grievanceContact}', lang === 'ta' ? CONFIG.GRIEVANCE.contactTa : CONFIG.GRIEVANCE.contactEn);

      contentNodes.push(
        el('section', { class: 'km-card p-4' }, [
          el('h3', { class: 'text-base font-bold' }, [sec.heading]),
          el('p', { class: 'mt-1.5 text-sm leading-relaxed', style: 'color: var(--text-secondary);' }, [
            renderedBody,
          ]),
        ])
      );
    });

    return el(
      'div',
      {
        class: 'km-overlay-view',
        role: 'dialog',
        'aria-modal': 'true',
        'aria-labelledby': 'km-legal-modal-title',
      },
      [
        el('div', { class: 'km-wizard-topbar' }, [
          el('h2', { id: 'km-legal-modal-title', class: 'text-base sm:text-lg font-bold truncate' }, [
            title,
          ]),
          closeBtn,
        ]),
        el('div', { class: 'km-wizard-body km-scroll-inner flex flex-col gap-3' }, contentNodes),
      ]
    );
  }

  /* ============================================================================
   * OVERLAY: 5-STEP BOOKING WIZARD (#/book/:service)
   * Preserves ALL existing fields, validation, photo compression, location picker,
   * Turnstile check, draft storage, and submitBookingRequest API flow.
   * ============================================================================ */
  function buildBookingWizardOverlay(svc: ServiceDefinition): HTMLElement {
    const lang = state.lang;
    const draft = loadDraft();
    const idempotencyKey = getOrCreateIdempotencyKey();
    let formState: BookingFormState = 'idle';
    let currentStep = 1;
    let consent = false;
    let photos: CompressedPhoto[] = [];
    let errors: ErrorKeyMap = {};
    let turnstileToken = '';
    let apiBannerState:
      | null
      | { kind: 'busy' }
      | { kind: 'closed' }
      | { kind: 'error' } = null;
    let pickerController: {
      dispose: () => void;
      clearPin: () => void;
      locateMe: () => Promise<'ok' | 'denied' | 'timeout' | 'unsupported'>;
      searchPlace?: (query: string) => Promise<void>;
    } | null = null;
    let pickerMounted = false;

    const minDate = getIstDateString(0);
    const maxDate = getIstDateString(CONFIG.MAX_DAYS_AHEAD);

    const STEP_FIELDS: Record<number, readonly BookingFieldId[]> = {
      1: ['fullName', 'mobile', 'altMobile'],
      2: ['problem'],
      3: ['house', 'street', 'area', 'city', 'landmark', 'mapsLink', 'location'],
      4: ['date', 'slot', 'notes'],
      5: ['consent'],
    };

    const closeBtn = el(
      'button',
      { type: 'button', class: 'km-icon-btn', 'aria-label': t(lang, 'wizardCloseAria') },
      [iconClose(18)]
    );
    closeBtn.addEventListener('click', () => navigate('#/'));

    const clearDraftBtn = el(
      'button',
      {
        type: 'button',
        class: 'km-ctrl-chip',
      },
      [t(lang, 'clearFormBtn')]
    );
    clearDraftBtn.addEventListener('click', () => {
      clearDraft();
      clearIdempotencyKey();
      showToast(t(lang, 'clearFormDoneToast'));
      render(false);
    });

    const stepIndicatorEl = el('span', { class: 'text-xs font-bold tabular-nums', style: 'color: var(--text-secondary);' }, [
      t(lang, 'wizardStepOf', { current: currentStep, total: 5 }),
    ]);

    const stepBars = [1, 2, 3, 4, 5].map(() => el('div', { class: 'km-wizard-step-bar', 'data-state': 'idle' }));
    const progressTrack = el('div', { class: 'km-wizard-steps', 'aria-hidden': 'true' }, stepBars);

    const errorSummary = el('div', {
      id: 'km-error-summary',
      role: 'alert',
      'aria-live': 'assertive',
      class: 'hidden mb-3 p-3 rounded-xl text-sm',
      style: 'background-color: var(--error-bg); color: var(--error-text); border: 1px solid var(--error-border);',
    });

    const apiBannerSlot = el('div', { id: 'km-api-banner', 'aria-live': 'polite' });
    const wizardScrollBody = el('div', { class: 'km-wizard-body km-scroll-inner' });

    const form = el('form', { novalidate: true, class: 'flex flex-col' });
    const honeypotInput = el('input', {
      type: 'text',
      name: 'website',
      id: 'field-website',
      tabindex: -1,
      autocomplete: 'off',
      'aria-hidden': 'true',
      class: 'km-hp',
    });
    form.appendChild(honeypotInput);

    const fieldErrorNodes: Partial<Record<BookingFieldId, HTMLElement>> = {};
    const fieldInputNodes: Partial<Record<BookingFieldId, HTMLElement>> = {};
    const fieldCheckNodes: Partial<Record<BookingFieldId, HTMLElement>> = {};
    const fieldRequiredMap: Partial<Record<BookingFieldId, boolean>> = {};
    const fieldWrapperNodes: Partial<Record<BookingFieldId, HTMLElement>> = {};

    function createFieldShell(
      id: BookingFieldId,
      labelText: string,
      isRequired: boolean,
      hintText?: string
    ): { wrapper: HTMLElement; errorEl: HTMLElement; hintEl: HTMLElement | null } {
      fieldRequiredMap[id] = isRequired;
      const wrapper = el('div', { class: 'km-field', 'data-field': id });
      fieldWrapperNodes[id] = wrapper;

      const checkBadge = el(
        'span',
        { class: 'fx-valid-check hidden', 'aria-hidden': 'true' },
        [iconValidCheck(15)]
      );
      fieldCheckNodes[id] = checkBadge;

      const labelRow = el('div', { class: 'km-label-row' }, [
        el('div', { class: 'inline-flex items-center' }, [
          el('label', { for: `input-${id}`, class: 'km-label' }, [labelText]),
          checkBadge,
        ]),
        el('span', { class: 'km-req-tag' }, [
          isRequired ? t(lang, 'requiredTag') : t(lang, 'optionalTag'),
        ]),
      ]);
      wrapper.appendChild(labelRow);

      let hintEl: HTMLElement | null = null;
      if (hintText) {
        hintEl = el('p', { id: `hint-${id}`, class: 'km-hint' }, [hintText]);
      }
      const errorEl = el('div', { id: `err-${id}`, class: 'km-error-msg hidden', role: 'alert' });
      fieldErrorNodes[id] = errorEl;

      return { wrapper, errorEl, hintEl };
    }

    function setFieldError(id: BookingFieldId, errKey: string | null): void {
      if (errKey) {
        errors[id] = errKey;
      } else {
        delete errors[id];
      }
      const errNode = fieldErrorNodes[id];
      const inputNode = fieldInputNodes[id];
      const checkNode = fieldCheckNodes[id];

      if (errNode) {
        errNode.replaceChildren();
        if (errKey) {
          const msg = t(lang, errKey as keyof TranslationDict, {
            days: CONFIG.MAX_DAYS_AHEAD,
            max: CONFIG.MAX_PHOTOS,
          }) as string;
          errNode.appendChild(iconAlertTriangle(15));
          errNode.appendChild(el('span', {}, [msg]));
          errNode.classList.remove('hidden');
        } else {
          errNode.classList.add('hidden');
        }
      }

      if (checkNode) {
        const raw = id in draft ? (draft as unknown as Record<string, unknown>)[id] : '';
        const draftVal = raw == null ? '' : String(raw).trim();
        if (!errKey && fieldRequiredMap[id] && draftVal.length > 0) {
          checkNode.classList.remove('hidden');
        } else {
          checkNode.classList.add('hidden');
        }
      }

      if (inputNode) {
        if (errKey) inputNode.setAttribute('aria-invalid', 'true');
        else inputNode.removeAttribute('aria-invalid');
      }
    }

    function renderErrorSummary(scopeFields?: readonly BookingFieldId[]): void {
      errorSummary.replaceChildren();
      const targetFields = scopeFields || ORDERED_FIELDS;
      const failing = targetFields.filter((f) => Boolean(errors[f]));
      if (failing.length === 0) {
        errorSummary.classList.add('hidden');
        return;
      }
      errorSummary.classList.remove('hidden');
      errorSummary.appendChild(
        el('p', { class: 'font-semibold mb-1.5' }, [
          t(lang, 'errSummaryTitle', { count: failing.length }),
        ])
      );
      const list = el('ul', { class: 'list-disc pl-5 space-y-1 text-xs' });
      failing.forEach((f) => {
        const msg = t(lang, errors[f] as keyof TranslationDict, {
          days: CONFIG.MAX_DAYS_AHEAD,
          max: CONFIG.MAX_PHOTOS,
        }) as string;
        list.appendChild(el('li', {}, [msg]));
      });
      errorSummary.appendChild(list);
    }

    /* ----- Step 1: Your Details ----- */
    const sec1 = el('section', { class: 'km-card p-4' }, [
      el('h2', { class: 'text-lg font-bold mb-3' }, [t(lang, 'section1Title')]),
    ]);
    {
      const shell = createFieldShell('fullName', t(lang, 'fullNameLabel'), true, t(lang, 'fullNameHint'));
      const input = el('input', {
        id: 'input-fullName',
        type: 'text',
        class: 'km-input',
        autocomplete: 'name',
        maxlength: 60,
        placeholder: t(lang, 'fullNamePlaceholder'),
        'aria-describedby': 'hint-fullName err-fullName',
      });
      input.value = draft.fullName;
      input.addEventListener('input', () => {
        draft.fullName = input.value;
        saveDraft(draft);
      });
      input.addEventListener('blur', () => {
        setFieldError('fullName', validateField('fullName', draft, consent));
      });
      fieldInputNodes.fullName = input;
      shell.wrapper.appendChild(input);
      if (shell.hintEl) shell.wrapper.appendChild(shell.hintEl);
      shell.wrapper.appendChild(shell.errorEl);
      sec1.appendChild(shell.wrapper);
    }
    {
      const shell = createFieldShell('mobile', t(lang, 'mobileLabel'), true, t(lang, 'mobileHint'));
      const input = el('input', {
        id: 'input-mobile',
        type: 'tel',
        inputmode: 'tel',
        class: 'km-input tabular-nums',
        autocomplete: 'tel',
        maxlength: 16,
        placeholder: t(lang, 'mobilePlaceholder'),
        'aria-describedby': 'hint-mobile err-mobile',
      });
      input.value = draft.mobile;
      input.addEventListener('input', () => {
        draft.mobile = input.value;
        saveDraft(draft);
      });
      input.addEventListener('blur', () => {
        setFieldError('mobile', validateField('mobile', draft, consent));
        if (draft.altMobile.trim()) {
          setFieldError('altMobile', validateField('altMobile', draft, consent));
        }
      });
      fieldInputNodes.mobile = input;
      shell.wrapper.appendChild(input);
      if (shell.hintEl) shell.wrapper.appendChild(shell.hintEl);
      shell.wrapper.appendChild(shell.errorEl);
      sec1.appendChild(shell.wrapper);
    }
    {
      const shell = createFieldShell('altMobile', t(lang, 'altMobileLabel'), false, t(lang, 'altMobileHint'));
      const input = el('input', {
        id: 'input-altMobile',
        type: 'tel',
        inputmode: 'tel',
        class: 'km-input tabular-nums',
        autocomplete: 'tel',
        maxlength: 16,
        placeholder: t(lang, 'altMobilePlaceholder'),
        'aria-describedby': 'hint-altMobile err-altMobile',
      });
      input.value = draft.altMobile;
      input.addEventListener('input', () => {
        draft.altMobile = input.value;
        saveDraft(draft);
      });
      input.addEventListener('blur', () => {
        setFieldError('altMobile', validateField('altMobile', draft, consent));
      });
      fieldInputNodes.altMobile = input;
      shell.wrapper.appendChild(input);
      if (shell.hintEl) shell.wrapper.appendChild(shell.hintEl);
      shell.wrapper.appendChild(shell.errorEl);
      sec1.appendChild(shell.wrapper);
    }

    /* ----- Step 2: Problem Details + Photos ----- */
    const sec2 = el('section', { class: 'km-card p-4' }, [
      el('h2', { class: 'text-lg font-bold mb-3' }, [t(lang, 'section2Title')]),
    ]);
    const urgentNoticeBox = el(
      'div',
      {
        class: `km-soft-note ${draft.urgent === 'yes' ? '' : 'hidden'}`,
        role: 'note',
      },
      [t(lang, 'urgentNotice')]
    );
    const dateInputRef: { node: HTMLInputElement | null } = { node: null };
    function setUrgentState(isUrgent: boolean): void {
      draft.urgent = isUrgent ? 'yes' : 'no';
      saveDraft(draft);
      if (isUrgent) {
        urgentNoticeBox.classList.remove('hidden');
        const today = getIstDateString(0);
        draft.date = today;
        saveDraft(draft);
        if (dateInputRef.node) {
          dateInputRef.node.value = today;
          setFieldError('date', validateField('date', draft, consent));
        }
      } else {
        urgentNoticeBox.classList.add('hidden');
      }
    }
    const urgentField = el('fieldset', { class: 'km-field border-0 p-0 m-0 mb-4' });
    urgentField.appendChild(
      el('div', { class: 'km-label-row' }, [
        el('legend', { class: 'km-label p-0' }, [t(lang, 'urgentLabel')]),
        el('span', { class: 'km-req-tag' }, [t(lang, 'requiredTag')]),
      ])
    );
    const urgentRadioNo = el('input', {
      type: 'radio',
      name: 'urgent',
      value: 'no',
      checked: draft.urgent !== 'yes',
    });
    const urgentRadioYes = el('input', {
      type: 'radio',
      name: 'urgent',
      value: 'yes',
      checked: draft.urgent === 'yes',
    });
    urgentRadioNo.addEventListener('change', () => {
      if (urgentRadioNo.checked) setUrgentState(false);
    });
    urgentRadioYes.addEventListener('change', () => {
      if (urgentRadioYes.checked) setUrgentState(true);
    });
    urgentField.appendChild(
      el('div', { class: 'km-radio-grid grid-cols-2' }, [
        el('label', { class: 'km-radio-card' }, [urgentRadioNo, el('span', { class: 'text-sm font-medium' }, [t(lang, 'urgentNo')])]),
        el('label', { class: 'km-radio-card' }, [urgentRadioYes, el('span', { class: 'text-sm font-medium' }, [t(lang, 'urgentYes')])]),
      ])
    );
    urgentField.appendChild(urgentNoticeBox);
    sec2.appendChild(urgentField);

    {
      const shell = createFieldShell('problem', t(lang, 'problemLabel'), true);
      const chipsLabel = el('p', { class: 'text-xs mt-0.5', style: 'color: var(--text-secondary);' }, [
        t(lang, 'problemChipsLabel'),
      ]);
      const chipList = el('div', { class: 'km-chip-list' });
      const problemTextarea = el('textarea', {
        id: 'input-problem',
        class: 'km-textarea',
        maxlength: 1000,
        placeholder: t(lang, 'problemPlaceholder'),
        'aria-describedby': 'counter-problem err-problem',
      });
      problemTextarea.value = draft.problem;
      const counterEl = el('p', { id: 'counter-problem', class: 'km-hint tabular-nums' }, [
        t(lang, 'problemCounter', { count: draft.problem.length }),
      ]);

      svc.chips.forEach((chip) => {
        const chipBtn = el('button', { type: 'button', class: 'km-chip-btn' }, [chip[lang]]);
        chipBtn.addEventListener('click', () => {
          const textToAdd = chip[lang];
          const current = problemTextarea.value.trim();
          if (!current) {
            problemTextarea.value = textToAdd;
          } else if (!current.toLowerCase().includes(textToAdd.toLowerCase())) {
            problemTextarea.value = `${current}, ${textToAdd}`;
          }
          draft.problem = problemTextarea.value;
          counterEl.textContent = t(lang, 'problemCounter', { count: draft.problem.length });
          saveDraft(draft);
          setFieldError('problem', validateField('problem', draft, consent));
          if (chip.markUrgent) {
            urgentRadioYes.checked = true;
            setUrgentState(true);
          }
          problemTextarea.focus();
        });
        chipList.appendChild(chipBtn);
      });

      problemTextarea.addEventListener('input', () => {
        draft.problem = problemTextarea.value;
        counterEl.textContent = t(lang, 'problemCounter', { count: draft.problem.length });
        saveDraft(draft);
      });
      problemTextarea.addEventListener('blur', () => {
        setFieldError('problem', validateField('problem', draft, consent));
      });
      fieldInputNodes.problem = problemTextarea;
      shell.wrapper.appendChild(chipsLabel);
      shell.wrapper.appendChild(chipList);
      shell.wrapper.appendChild(problemTextarea);
      shell.wrapper.appendChild(counterEl);
      shell.wrapper.appendChild(shell.errorEl);
      sec2.appendChild(shell.wrapper);
    }

    {
      const shell = createFieldShell(
        'photos',
        t(lang, 'photosLabel'),
        false,
        t(lang, 'photosHint', { max: CONFIG.MAX_PHOTOS })
      );
      const fileInput = el('input', {
        id: 'input-photos',
        type: 'file',
        accept: 'image/*',
        multiple: true,
        class: 'sr-only',
      });
      const pickBtn = el(
        'button',
        { type: 'button', class: 'km-btn km-btn-secondary w-full' },
        [iconCamera(18), el('span', {}, [t(lang, 'photosChooseBtn')])]
      );
      pickBtn.addEventListener('click', () => fileInput.click());

      const photoGrid = el('div', { class: 'km-photo-grid hidden' });
      const photoStatusMsg = el('div', { class: 'km-error-msg hidden', role: 'alert' });

      function showPhotoError(errMsg: string | null): void {
        photoStatusMsg.replaceChildren();
        if (errMsg) {
          photoStatusMsg.appendChild(iconAlertTriangle(15));
          photoStatusMsg.appendChild(el('span', {}, [errMsg]));
          photoStatusMsg.classList.remove('hidden');
        } else {
          photoStatusMsg.classList.add('hidden');
        }
      }

      function renderPhotos(): void {
        photoGrid.replaceChildren();
        if (photos.length === 0) {
          photoGrid.classList.add('hidden');
          pickBtn.disabled = false;
          return;
        }
        photoGrid.classList.remove('hidden');
        pickBtn.disabled = photos.length >= CONFIG.MAX_PHOTOS;

        photos.forEach((p, idx) => {
          const img = el('img', { src: p.previewUrl, alt: `${t(lang, 'photosLabel')} ${idx + 1}` });
          const removeBtn = el(
            'button',
            {
              type: 'button',
              class: 'km-photo-remove',
              'aria-label': `${t(lang, 'photosRemoveAria')} ${idx + 1}`,
            },
            [iconClose(14)]
          );
          removeBtn.addEventListener('click', () => {
            URL.revokeObjectURL(p.previewUrl);
            photos = photos.filter((item) => item.id !== p.id);
            showPhotoError(null);
            renderPhotos();
          });
          photoGrid.appendChild(el('div', { class: 'km-photo-item' }, [img, removeBtn]));
        });
      }

      fileInput.addEventListener('change', async () => {
        showPhotoError(null);
        const selected = Array.from(fileInput.files || []);
        fileInput.value = '';
        if (selected.length === 0) return;

        if (photos.length + selected.length > CONFIG.MAX_PHOTOS) {
          showPhotoError(t(lang, 'errPhotoLimit', { max: CONFIG.MAX_PHOTOS }));
        }

        const room = Math.max(0, CONFIG.MAX_PHOTOS - photos.length);
        for (const file of selected.slice(0, room)) {
          try {
            const compressed = await compressPhotoFile(file);
            photos.push(compressed);
          } catch (err) {
            const code = err instanceof Error ? err.message : '';
            if (code === 'PHOTO_TOO_LARGE') showPhotoError(t(lang, 'errPhotoTooLarge'));
            else showPhotoError(t(lang, 'errPhotoDecode'));
          }
        }
        renderPhotos();
      });

      shell.wrapper.appendChild(fileInput);
      shell.wrapper.appendChild(pickBtn);
      if (shell.hintEl) shell.wrapper.appendChild(shell.hintEl);
      shell.wrapper.appendChild(photoStatusMsg);
      shell.wrapper.appendChild(photoGrid);
      sec2.appendChild(shell.wrapper);
    }

    /* ----- Step 3: Service Address + Location Picker ----- */
    const sec3 = el('section', { class: 'km-card p-4' }, [
      el('h2', { class: 'text-lg font-bold mb-3' }, [t(lang, 'section3Title')]),
    ]);

    function addTextField(
      parent: HTMLElement,
      id: keyof BookingDraft & BookingFieldId,
      labelKey: keyof TranslationDict,
      placeholderKey: keyof TranslationDict,
      required: boolean,
      maxLength: number,
      autocompleteAttr: string,
      hintKey?: keyof TranslationDict
    ): HTMLInputElement {
      const shell = createFieldShell(
        id,
        t(lang, labelKey) as string,
        required,
        hintKey ? (t(lang, hintKey) as string) : undefined
      );
      const input = el('input', {
        id: `input-${id}`,
        type: id === 'mapsLink' ? 'url' : 'text',
        class: 'km-input',
        autocomplete: autocompleteAttr,
        maxlength: maxLength,
        placeholder: t(lang, placeholderKey) as string,
        'aria-describedby': `${hintKey ? `hint-${id} ` : ''}err-${id}`,
      });
      input.value = draft[id];
      input.addEventListener('input', () => {
        (draft[id] as string) = input.value;
        saveDraft(draft);
      });
      input.addEventListener('blur', () => {
        setFieldError(id, validateField(id, draft, consent));
      });
      fieldInputNodes[id] = input;
      shell.wrapper.appendChild(input);
      if (shell.hintEl) shell.wrapper.appendChild(shell.hintEl);
      shell.wrapper.appendChild(shell.errorEl);
      parent.appendChild(shell.wrapper);
      return input;
    }

    addTextField(sec3, 'house', 'houseLabel', 'housePlaceholder', true, 40, 'address-line1');
    addTextField(sec3, 'street', 'streetLabel', 'streetPlaceholder', true, 80, 'address-line2');
    addTextField(sec3, 'area', 'areaLabel', 'areaPlaceholder', true, 80, 'address-level3');

    {
      const shell = createFieldShell('city', t(lang, 'cityLabel'), true);
      const cityInput = el('input', {
        id: 'input-city',
        type: 'text',
        class: 'km-input',
        autocomplete: 'address-level2',
        maxlength: 60,
        'aria-describedby': 'err-city',
      });
      cityInput.value = draft.city || CONFIG.SERVICE_AREA;
      const softNote = el(
        'div',
        { class: `km-soft-note ${isCityOutsideServiceArea(cityInput.value) ? '' : 'hidden'}` },
        [t(lang, 'citySoftNote')]
      );
      cityInput.addEventListener('input', () => {
        draft.city = cityInput.value;
        saveDraft(draft);
        if (isCityOutsideServiceArea(cityInput.value)) softNote.classList.remove('hidden');
        else softNote.classList.add('hidden');
      });
      cityInput.addEventListener('blur', () => {
        setFieldError('city', validateField('city', draft, consent));
      });
      fieldInputNodes.city = cityInput;
      shell.wrapper.appendChild(cityInput);
      shell.wrapper.appendChild(softNote);
      shell.wrapper.appendChild(shell.errorEl);
      sec3.appendChild(shell.wrapper);
    }

    addTextField(sec3, 'landmark', 'landmarkLabel', 'landmarkPlaceholder', false, 80, 'off');
    const mapsLinkInput = addTextField(
      sec3,
      'mapsLink',
      'mapsLinkLabel',
      'mapsLinkPlaceholder',
      false,
      300,
      'off',
      'mapsLinkHint'
    );

    const hasMapsKey = Boolean(getConfiguredMapsKey());
    const pickerCard = el('div', {
      class: 'mt-3 p-3.5 rounded-2xl',
      style: 'background-color: var(--bg-surface-subtle); border: 1px solid var(--border-color);',
    });
    const locateBtn = el(
      'button',
      { type: 'button', class: 'km-btn km-btn-secondary w-full', style: 'min-height: 44px;' },
      [iconLocate(16), el('span', {}, [t(lang, 'pickerUseLocationBtn')])]
    );
    const clearPinBtn = el(
      'button',
      {
        type: 'button',
        class: `km-btn km-btn-secondary w-full ${draft.lat !== null && draft.lng !== null ? '' : 'hidden'}`,
        style: 'min-height: 44px;',
      },
      [iconClose(15), el('span', {}, [t(lang, 'pickerClearPinBtn')])]
    );
    const pickerCanvas = el('div', {
      class: 'km-picker-canvas km-skeleton mt-3 flex items-center justify-center p-4 text-center',
    }, [
      el('p', { class: 'text-sm font-medium', style: 'color: var(--text-secondary);' }, [
        t(lang, 'mapLoading'),
      ]),
    ]);
    const pickerDebugSlot = el('div');
    const pinCoordsText = el(
      'p',
      {
        class: `text-xs font-semibold mt-2 tabular-nums ${draft.lat !== null && draft.lng !== null ? '' : 'hidden'}`,
        style: 'color: var(--success-text);',
      },
      [
        draft.lat !== null && draft.lng !== null
          ? t(lang, 'pickerPickedNote', { lat: draft.lat, lng: draft.lng })
          : '',
      ]
    );
    const pickerWarnNote = el('div', { class: 'km-soft-note hidden', role: 'note' });
    const pickerErrNote = el('div', { class: 'km-error-msg hidden', role: 'alert' });

    const showGeoStatus = (msg: string | null) => {
      pickerErrNote.replaceChildren();
      if (msg) {
        pickerErrNote.appendChild(iconAlertTriangle(15));
        pickerErrNote.appendChild(el('span', {}, [msg]));
        pickerErrNote.classList.remove('hidden');
      } else {
        pickerErrNote.classList.add('hidden');
      }
    };

    const syncPickerUi = (res: PickerResult, userTriggered: boolean) => {
      draft.lat = res.lat;
      draft.lng = res.lng;
      if (res.lat !== null && res.lng !== null) {
        draft.mapsLink = res.mapsLink;
        mapsLinkInput.value = res.mapsLink;
        setFieldError('mapsLink', validateField('mapsLink', draft, consent));
        setFieldError('location', validateField('location', draft, consent));
        pinCoordsText.textContent = t(lang, 'pickerPickedNote', { lat: res.lat, lng: res.lng });
        pinCoordsText.classList.remove('hidden');
        clearPinBtn.classList.remove('hidden');
      } else {
        if (userTriggered && draft.mapsLink.startsWith('https://www.google.com/maps?q=')) {
          draft.mapsLink = '';
          mapsLinkInput.value = '';
        }
        setFieldError('location', null);
        pinCoordsText.textContent = '';
        pinCoordsText.classList.add('hidden');
        clearPinBtn.classList.add('hidden');
      }
      if (res.outsideArea) {
        pickerWarnNote.textContent = t(lang, 'pickerOutsideNote', { km: CONFIG.SERVICE_AREA_RADIUS_KM });
        pickerWarnNote.classList.remove('hidden');
      } else {
        pickerWarnNote.classList.add('hidden');
      }
      saveDraft(draft);
    };

    const mountStaticFallbackMap = () => {
      pickerCanvas.classList.remove('km-skeleton', 'km-picker-canvas');
      pickerCanvas.classList.add('km-static-map-frame', 'mt-3');
      pickerCanvas.replaceChildren(vaniyambadiStaticMapSvg(lang));
    };

    const mountPickerMap = async () => {
      if (pickerMounted) return;
      pickerMounted = true;
      if (!hasMapsKey) {
        mountStaticFallbackMap();
        return;
      }
      pickerController = await initPicker({
        canvasEl: pickerCanvas,
        debugSlot: pickerDebugSlot,
        lang,
        theme: state.theme,
        initialLat: draft.lat,
        initialLng: draft.lng,
        onChange: (res) => {
          showGeoStatus(null);
          syncPickerUi(res, true);
        },
        onFallback: () => {
          pickerCanvas.classList.remove('km-skeleton');
          showFallback(pickerCanvas, {
            title: t(lang, 'mapFallbackTitle'),
            desc: t(lang, 'pickerUnavailable'),
            retryLabel: t(lang, 'mapRetryBtn'),
            externalLabel: t(lang, 'mapOpenExternal'),
            onRetry: () => {
              pickerMounted = false;
              pickerCanvas.classList.add('km-skeleton');
              void mountPickerMap();
            },
          });
        },
      });
      pickerCanvas.classList.remove('km-skeleton');
    };

    const directGeolocateFallback = (): Promise<'ok' | 'denied' | 'timeout' | 'unsupported'> => {
      if (!navigator.geolocation) return Promise.resolve('unsupported');
      return new Promise((resolve) => {
        navigator.geolocation.getCurrentPosition(
          (pos) => {
            const lat = roundCoord6(pos.coords.latitude);
            const lng = roundCoord6(pos.coords.longitude);
            syncPickerUi(
              {
                lat,
                lng,
                mapsLink: `https://www.google.com/maps?q=${lat},${lng}`,
                outsideArea: isPinOutsideServiceArea(lat, lng),
              },
              true
            );
            resolve('ok');
          },
          (err) => {
            if (err.code === err.PERMISSION_DENIED) resolve('denied');
            else if (err.code === err.TIMEOUT) resolve('timeout');
            else resolve('unsupported');
          },
          { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 }
        );
      });
    };

    locateBtn.addEventListener('click', async () => {
      showGeoStatus(null);
      if (!pickerMounted) await mountPickerMap();
      locateBtn.disabled = true;
      const span = locateBtn.querySelector('span');
      if (span) span.textContent = t(lang, 'pickerLocating');
      const outcome = pickerController ? await pickerController.locateMe() : await directGeolocateFallback();
      locateBtn.disabled = false;
      if (span) span.textContent = t(lang, 'pickerUseLocationBtn');
      if (outcome === 'denied') showGeoStatus(t(lang, 'pickerGeoDenied'));
      else if (outcome === 'timeout') showGeoStatus(t(lang, 'pickerGeoTimeout'));
      else if (outcome === 'unsupported') showGeoStatus(t(lang, 'pickerGeoUnsupported'));
    });

    clearPinBtn.addEventListener('click', () => {
      showGeoStatus(null);
      if (pickerController) pickerController.clearPin();
      else syncPickerUi({ lat: null, lng: null, mapsLink: '', outsideArea: false }, true);
    });

    pickerCard.appendChild(el('p', { class: 'font-semibold text-sm' }, [t(lang, 'pickerHeading')]));
    pickerCard.appendChild(
      el('p', { class: 'text-xs mt-1', style: 'color: var(--text-secondary);' }, [t(lang, 'pickerHint')])
    );
    if (CONFIG.MAP_SEARCH_ENABLED && hasMapsKey) {
      const searchInput = el('input', {
        type: 'search',
        class: 'km-input mt-2',
        placeholder: t(lang, 'pickerSearchPlaceholder'),
        'aria-label': t(lang, 'pickerSearchPlaceholder'),
      });
      searchInput.addEventListener('input', () => {
        if (pickerController?.searchPlace) void pickerController.searchPlace(searchInput.value);
      });
      pickerCard.appendChild(searchInput);
    }
    pickerCard.appendChild(el('div', { class: 'flex flex-col gap-2 mt-2.5' }, [locateBtn, clearPinBtn]));
    pickerCard.appendChild(pickerCanvas);
    pickerCard.appendChild(pickerDebugSlot);
    pickerCard.appendChild(pinCoordsText);
    pickerCard.appendChild(pickerWarnNote);
    pickerCard.appendChild(pickerErrNote);
    sec3.appendChild(pickerCard);

    /* ----- Step 4: Preferred Appointment ----- */
    const sec4 = el('section', { class: 'km-card p-4' }, [
      el('h2', { class: 'text-lg font-bold mb-3' }, [t(lang, 'section4Title')]),
    ]);
    {
      const shell = createFieldShell('date', t(lang, 'dateLabel'), true, t(lang, 'dateHint', { days: CONFIG.MAX_DAYS_AHEAD }));
      const dateInput = el('input', {
        id: 'input-date',
        type: 'date',
        class: 'km-input tabular-nums',
        min: minDate,
        max: maxDate,
        'aria-describedby': 'hint-date err-date',
      });
      dateInput.value = draft.date;
      dateInputRef.node = dateInput;
      dateInput.addEventListener('change', () => {
        draft.date = dateInput.value;
        saveDraft(draft);
        setFieldError('date', validateField('date', draft, consent));
      });
      dateInput.addEventListener('blur', () => {
        setFieldError('date', validateField('date', draft, consent));
      });
      fieldInputNodes.date = dateInput;
      shell.wrapper.appendChild(dateInput);
      if (shell.hintEl) shell.wrapper.appendChild(shell.hintEl);
      shell.wrapper.appendChild(shell.errorEl);
      sec4.appendChild(shell.wrapper);
    }
    {
      const slotFieldset = el('fieldset', { class: 'km-field border-0 p-0 m-0 mb-4' });
      slotFieldset.appendChild(
        el('div', { class: 'km-label-row' }, [
          el('legend', { class: 'km-label p-0' }, [t(lang, 'slotLabel')]),
          el('span', { class: 'km-req-tag' }, [t(lang, 'requiredTag')]),
        ])
      );
      const slotErrEl = el('div', { id: 'err-slot', class: 'km-error-msg hidden', role: 'alert' });
      fieldErrorNodes.slot = slotErrEl;
      const slotGrid = el('div', { class: 'km-radio-grid' });
      const slotLabels: Record<'morning' | 'afternoon' | 'evening', keyof TranslationDict> = {
        morning: 'slotMorning',
        afternoon: 'slotAfternoon',
        evening: 'slotEvening',
      };
      CONFIG.TIME_SLOTS.forEach((slotCfg, idx) => {
        const radio = el('input', {
          id: idx === 0 ? 'input-slot' : `input-slot-${slotCfg.id}`,
          type: 'radio',
          name: 'slot',
          value: slotCfg.id,
          checked: draft.slot === slotCfg.id,
        });
        if (idx === 0) fieldInputNodes.slot = radio;
        radio.addEventListener('change', () => {
          if (radio.checked) {
            draft.slot = slotCfg.id;
            saveDraft(draft);
            setFieldError('slot', null);
          }
        });
        slotGrid.appendChild(
          el('label', { class: 'km-radio-card justify-between' }, [
            el('div', { class: 'flex items-center gap-2.5' }, [
              radio,
              el('span', { class: 'font-semibold text-sm' }, [t(lang, slotLabels[slotCfg.id]) as string]),
            ]),
            el('span', { class: 'text-xs tabular-nums', style: 'color: var(--text-secondary);' }, [
              lang === 'ta' ? slotCfg.hoursTa : slotCfg.hoursEn,
            ]),
          ])
        );
      });
      slotFieldset.appendChild(slotGrid);
      slotFieldset.appendChild(slotErrEl);
      sec4.appendChild(slotFieldset);
    }
    {
      const shell = createFieldShell('notes', t(lang, 'notesLabel'), false);
      const notesTextarea = el('textarea', {
        id: 'input-notes',
        class: 'km-textarea',
        style: 'min-height: 76px;',
        maxlength: 500,
        placeholder: t(lang, 'notesPlaceholder'),
        'aria-describedby': 'counter-notes err-notes',
      });
      notesTextarea.value = draft.notes;
      const counterEl = el('p', { id: 'counter-notes', class: 'km-hint tabular-nums' }, [
        t(lang, 'notesCounter', { count: draft.notes.length }),
      ]);
      notesTextarea.addEventListener('input', () => {
        draft.notes = notesTextarea.value;
        counterEl.textContent = t(lang, 'notesCounter', { count: draft.notes.length });
        saveDraft(draft);
      });
      notesTextarea.addEventListener('blur', () => {
        setFieldError('notes', validateField('notes', draft, consent));
      });
      fieldInputNodes.notes = notesTextarea;
      shell.wrapper.appendChild(notesTextarea);
      shell.wrapper.appendChild(counterEl);
      shell.wrapper.appendChild(shell.errorEl);
      sec4.appendChild(shell.wrapper);
    }

    /* ----- Step 5: Consent & Submit ----- */
    const sec5 = el('section', { class: 'km-card p-4' }, [
      el('h2', { class: 'text-lg font-bold mb-3' }, [t(lang, 'section5Title')]),
    ]);
    const privacyNotice = el(
      'div',
      {
        class: 'p-3.5 rounded-xl mb-3 text-xs leading-relaxed',
        style: 'background-color: var(--bg-surface-subtle); border: 1px solid var(--border-color); color: var(--text-secondary);',
      },
      [
        el('p', { class: 'font-bold mb-1 text-sm', style: 'color: var(--text-primary);' }, [
          t(lang, 'privacySummaryTitle'),
        ]),
        el('p', {}, [
          t(lang, 'privacySummaryBody', {
            photoDays: CONFIG.RETENTION_PHOTO_DAYS,
            dataDays: CONFIG.RETENTION_DATA_DAYS,
          }),
        ]),
        el('div', { class: 'mt-2 flex flex-wrap gap-3' }, [
          (() => {
            const pBtn = el('button', { type: 'button', class: 'underline font-semibold bg-transparent border-0 p-0 cursor-pointer', style: 'color: var(--text-primary);' }, [
              t(lang, 'footerPrivacy'),
            ]);
            pBtn.addEventListener('click', () => {
              state.activeLegalModal = 'privacy';
              render(false);
            });
            return pBtn;
          })(),
          (() => {
            const tBtn = el('button', { type: 'button', class: 'underline font-semibold bg-transparent border-0 p-0 cursor-pointer', style: 'color: var(--text-primary);' }, [
              t(lang, 'footerTerms'),
            ]);
            tBtn.addEventListener('click', () => {
              state.activeLegalModal = 'terms';
              render(false);
            });
            return tBtn;
          })(),
        ]),
      ]
    );
    sec5.appendChild(privacyNotice);

    {
      const shell = createFieldShell('consent', '', true);
      shell.wrapper.replaceChildren();
      const consentCheckbox = el('input', {
        id: 'input-consent',
        type: 'checkbox',
        'aria-describedby': 'err-consent',
      });
      consentCheckbox.checked = consent;
      consentCheckbox.addEventListener('change', () => {
        consent = consentCheckbox.checked;
        setFieldError('consent', validateField('consent', draft, consent));
      });
      fieldInputNodes.consent = consentCheckbox;
      shell.wrapper.appendChild(
        el('label', { class: 'km-checkbox-row', for: 'input-consent' }, [
          consentCheckbox,
          el('span', { class: 'text-sm' }, [
            `${t(lang, 'consentText')} `,
            el('span', { class: 'km-req-tag' }, [`(${t(lang, 'requiredTag')})`]),
          ]),
        ])
      );
      shell.wrapper.appendChild(shell.errorEl);
      sec5.appendChild(shell.wrapper);
    }

    if (CONFIG.TURNSTILE_SITE_KEY.trim() !== '') {
      const tsContainer = el('div', { id: 'km-turnstile-box', class: 'mb-3' });
      sec5.appendChild(tsContainer);
      const tsWindow = window as Window & {
        turnstile?: { render: (container: HTMLElement, opts: Record<string, unknown>) => void };
      };
      const mountTurnstile = () => {
        if (tsWindow.turnstile) {
          tsWindow.turnstile.render(tsContainer, {
            sitekey: CONFIG.TURNSTILE_SITE_KEY,
            theme: state.theme,
            callback: (tok: string) => {
              turnstileToken = tok;
            },
          });
        }
      };
      if (tsWindow.turnstile) mountTurnstile();
      else {
        const script = document.createElement('script');
        script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
        script.async = true;
        script.defer = true;
        script.onload = mountTurnstile;
        document.head.appendChild(script);
      }
    }

    const sendingNote = el(
      'div',
      {
        id: 'km-sending-note',
        class: 'hidden mt-3 p-3 rounded-xl text-xs font-semibold',
        role: 'status',
        'aria-live': 'polite',
        style: 'background-color: var(--bg-surface-subtle); border: 1px solid var(--border-color);',
      },
      [t(lang, 'sendingOverlayMsg')]
    );
    sec5.appendChild(sendingNote);

    const stepSections = [sec1, sec2, sec3, sec4, sec5];
    stepSections.forEach((s) => form.appendChild(s));

    const backBtn = el('button', { type: 'button', class: 'km-btn km-btn-secondary flex-1' }, [
      iconArrowLeft(16),
      el('span', {}, [t(lang, 'wizardBackBtn')]),
    ]);
    const nextBtn = el('button', { type: 'button', class: 'km-btn km-btn-primary flex-1' }, [
      el('span', {}, [t(lang, 'wizardNextBtn')]),
      iconArrowRight(16),
    ]);
    const submitBtn = el(
      'button',
      {
        type: 'button',
        id: 'km-submit-btn',
        class: 'km-btn km-btn-primary flex-1 hidden',
        disabled: !state.isOnline,
      },
      [t(lang, 'bookServiceBtn')]
    );

    const syncStepView = (scrollTop = true) => {
      stepSections.forEach((sec, idx) => {
        if (idx + 1 === currentStep) sec.classList.remove('hidden');
        else sec.classList.add('hidden');
      });
      stepBars.forEach((bar, idx) => {
        bar.setAttribute(
          'data-state',
          idx + 1 < currentStep ? 'done' : idx + 1 === currentStep ? 'active' : 'idle'
        );
      });
      stepIndicatorEl.textContent = t(lang, 'wizardStepOf', { current: currentStep, total: 5 });

      if (currentStep < 5) {
        nextBtn.classList.remove('hidden');
        submitBtn.classList.add('hidden');
      } else {
        nextBtn.classList.add('hidden');
        submitBtn.classList.remove('hidden');
      }

      if (currentStep === 3 && !pickerMounted) {
        void mountPickerMap();
      }
      if (scrollTop) wizardScrollBody.scrollTop = 0;
    };

    backBtn.addEventListener('click', () => {
      if (state.isSubmitting) return;
      errorSummary.classList.add('hidden');
      if (currentStep > 1) {
        currentStep -= 1;
        syncStepView();
      } else {
        navigate('#/');
      }
    });

    nextBtn.addEventListener('click', () => {
      const fields = STEP_FIELDS[currentStep] || [];
      const found = validateAll(draft, consent);
      let firstBad: BookingFieldId | undefined;
      fields.forEach((f) => {
        const err = found[f] || null;
        setFieldError(f, err);
        if (err && !firstBad) firstBad = f;
      });
      renderErrorSummary(fields);
      if (firstBad) {
        fieldInputNodes[firstBad]?.focus();
        return;
      }
      errorSummary.classList.add('hidden');
      if (currentStep < 5) {
        currentStep += 1;
        syncStepView();
      }
    });

    function renderApiBanner(): void {
      apiBannerSlot.replaceChildren();
      if (!apiBannerState) return;
      const box = el('div', {
        class: 'mb-3 p-3.5 rounded-xl flex flex-col gap-2.5 text-sm',
        role: 'alert',
        style: 'background-color: var(--error-bg); color: var(--error-text); border: 1px solid var(--error-border);',
      });
      const msgKey =
        apiBannerState.kind === 'busy'
          ? 'apiBusyMsg'
          : apiBannerState.kind === 'closed'
          ? 'apiClosedMsg'
          : 'apiErrorMsg';
      box.appendChild(
        el('div', { class: 'flex items-start gap-2 font-medium' }, [
          iconAlertTriangle(18),
          el('span', {}, [t(lang, msgKey)]),
        ])
      );
      const actions = el('div', { class: 'flex flex-wrap gap-2' });
      if (apiBannerState.kind === 'busy' || apiBannerState.kind === 'error') {
        const retryBtn = el('button', { type: 'button', class: 'km-btn km-btn-primary' }, [
          t(lang, 'retryBtn'),
        ]);
        retryBtn.addEventListener('click', () => void handleSubmit());
        actions.appendChild(retryBtn);
      }
      if (apiBannerState.kind === 'closed' || apiBannerState.kind === 'error') {
        actions.appendChild(
          el('a', { href: buildCallHref(), class: 'km-btn km-btn-secondary' }, [
            iconPhone(16),
            el('span', {}, [t(lang, 'callLabel')]),
          ])
        );
        actions.appendChild(
          el(
            'a',
            {
              href: buildWhatsAppHref(),
              target: '_blank',
              rel: 'noopener noreferrer',
              referrerpolicy: 'no-referrer',
              class: 'km-btn km-btn-secondary',
            },
            [iconWhatsApp(16), el('span', {}, [t(lang, 'whatsappLabel')])]
          )
        );
      }
      box.appendChild(actions);
      apiBannerSlot.appendChild(box);
      wizardScrollBody.scrollTop = 0;
    }

    function setSubmittingUi(submitting: boolean): void {
      state.isSubmitting = submitting;
      formState = submitting ? 'submitting' : formState === 'success' ? 'success' : 'editing';
      submitBtn.disabled = submitting || !state.isOnline;
      backBtn.disabled = submitting;
      submitBtn.replaceChildren();
      if (submitting) {
        submitBtn.appendChild(el('span', { class: 'km-spinner', 'aria-hidden': 'true' }));
        submitBtn.appendChild(el('span', {}, [t(lang, 'sendingBtn')]));
        sendingNote.classList.remove('hidden');
      } else {
        submitBtn.appendChild(el('span', {}, [t(lang, 'bookServiceBtn')]));
        sendingNote.classList.add('hidden');
      }
    }

    async function handleSubmit(): Promise<void> {
      if (state.isSubmitting || formState === 'submitting') return;
      apiBannerState = null;
      renderApiBanner();

      if (!state.isOnline) {
        formState = 'error';
        showToast(t(lang, 'errOfflineSubmit'));
        return;
      }

      const found = validateAll(draft, consent);
      ORDERED_FIELDS.forEach((f) => setFieldError(f, found[f] || null));

      const firstBad = ORDERED_FIELDS.find((f) => Boolean(found[f]));
      if (firstBad) {
        formState = 'error';
        const badStep = Object.entries(STEP_FIELDS).find(([, list]) => list.includes(firstBad));
        if (badStep) {
          currentStep = Number(badStep[0]);
          syncStepView(false);
        }
        renderErrorSummary();
        fieldInputNodes[firstBad]?.focus();
        return;
      }

      const normMobile = normalizeIndianMobile(draft.mobile);
      const normAlt = draft.altMobile.trim() ? normalizeIndianMobile(draft.altMobile) : '';
      if (!normMobile) return;
      const coords = isValidLatLngPair(draft.lat, draft.lng);

      setSubmittingUi(true);
      try {
        const result = await submitBookingRequest({
          v: 1,
          idempotencyKey,
          website: honeypotInput.value,
          turnstileToken: CONFIG.TURNSTILE_SITE_KEY ? turnstileToken : undefined,
          fullName: draft.fullName.trim(),
          mobile: normMobile,
          altMobile: normAlt || '',
          service: svc.id,
          urgent: draft.urgent === 'yes',
          problem: draft.problem.trim(),
          notes: draft.notes.trim(),
          house: draft.house.trim(),
          street: draft.street.trim(),
          area: draft.area.trim(),
          city: draft.city.trim(),
          landmark: draft.landmark.trim(),
          mapsLink: draft.mapsLink.trim(),
          lat: coords.ok && coords.lat !== undefined ? coords.lat : undefined,
          lng: coords.ok && coords.lng !== undefined ? coords.lng : undefined,
          date: draft.date.trim(),
          slot: draft.slot as 'morning' | 'afternoon' | 'evening',
          lang,
          consent: true,
          consentVersion: CONFIG.CONSENT_VERSION,
          photos: photos.map((p) => ({ name: p.name, mime: p.mime, data: p.data })),
        });

        if (result.ok) {
          formState = 'success';
          const saved: SavedBooking & { expiresAt: number } = {
            bookingId: result.bookingId,
            service: svc.id,
            lang,
            time: new Date().toISOString(),
            expiresAt: Date.now() + LAST_BOOKING_TTL_MS,
          };
          safeLocalSet(LAST_BOOKING_KEY, JSON.stringify(saved));
          clearDraft();
          clearIdempotencyKey();
          state.isSubmitting = false;
          navigate('#/done');
          return;
        }

        formState = 'error';
        if (result.code === 'INVALID') {
          const serverFields = result.fields || [];
          serverFields.forEach((f) => {
            const key = `err${f.charAt(0).toUpperCase()}${f.slice(1)}`;
            if (f === 'turnstile') showToast(t(lang, 'errTurnstile'));
            else if ((ORDERED_FIELDS as readonly string[]).includes(f)) {
              setFieldError(f as BookingFieldId, key);
            }
          });
          renderErrorSummary();
          const focusTarget = serverFields.find((f) => fieldInputNodes[f as BookingFieldId]);
          if (focusTarget) fieldInputNodes[focusTarget as BookingFieldId]?.focus();
        } else if (result.code === 'BUSY') {
          apiBannerState = { kind: 'busy' };
          renderApiBanner();
        } else if (result.code === 'CLOSED') {
          apiBannerState = { kind: 'closed' };
          renderApiBanner();
        } else {
          apiBannerState = { kind: 'error' };
          renderApiBanner();
        }
      } finally {
        setSubmittingUi(false);
      }
    }

    submitBtn.addEventListener('click', () => {
      void handleSubmit();
    });

    form.addEventListener('submit', (e) => {
      e.preventDefault();
      if (currentStep < 5) nextBtn.click();
      else void handleSubmit();
    });

    wizardScrollBody.appendChild(progressTrack);
    wizardScrollBody.appendChild(errorSummary);
    wizardScrollBody.appendChild(apiBannerSlot);
    wizardScrollBody.appendChild(form);

    syncStepView();

    activeRouteCleanup = () => {
      if (pickerController) pickerController.dispose();
      photos.forEach((p) => URL.revokeObjectURL(p.previewUrl));
    };

    return el(
      'div',
      {
        class: 'km-overlay-view',
        role: 'region',
        'aria-labelledby': 'page-heading',
      },
      [
        el('div', { class: 'km-wizard-topbar' }, [
          el('div', { class: 'min-w-0' }, [
            el('h1', { id: 'page-heading', tabindex: '-1', class: 'text-base sm:text-lg font-bold truncate' }, [
              `${svc.name[lang]} · ${t(lang, 'bookPageTitle')}`,
            ]),
            stepIndicatorEl,
          ]),
          el('div', { class: 'flex items-center gap-1.5 shrink-0' }, [clearDraftBtn, closeBtn]),
        ]),
        wizardScrollBody,
        el('div', { class: 'km-wizard-footer' }, [backBtn, nextBtn, submitBtn]),
      ]
    );
  }

  /* ============================================================================
   * OVERLAY: CONFIRMATION VIEW (#/done)
   * ============================================================================ */
  function buildDoneOverlay(): HTMLElement {
    const saved = loadLastBooking();
    if (!saved) {
      switchSection('home');
      return buildHomeView(false);
    }

    const lang = state.lang;
    const svc = getServiceById(saved.service);
    const serviceDisplay = svc ? svc.name[lang] : saved.service;

    const copyBtn = el(
      'button',
      { type: 'button', class: 'km-btn km-btn-secondary', style: 'min-height: 40px; padding: 6px 14px; font-size: 0.84rem;' },
      [iconCopy(16), el('span', {}, [t(lang, 'doneCopyBtn')])]
    );
    copyBtn.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(saved.bookingId);
        showToast(t(lang, 'doneCopiedToast'));
      } catch {
        showToast(saved.bookingId);
      }
    });

    const waMessage = t(lang, 'doneWhatsappPrefill', { id: saved.bookingId });
    const waBtn = el(
      'a',
      {
        href: buildWhatsAppHref(waMessage),
        target: '_blank',
        rel: 'noopener noreferrer',
        referrerpolicy: 'no-referrer',
        class: 'km-btn km-btn-primary w-full',
      },
      [iconWhatsApp(18), el('span', {}, [t(lang, 'doneWhatsappBtn')])]
    );

    const callBtn = el('a', { href: buildCallHref(), class: 'km-btn km-btn-secondary w-full' }, [
      iconPhone(16),
      el('span', {}, [`${t(lang, 'callLabel')}: ${CONFIG.CALL_NUMBER}`]),
    ]);

    const anotherBtn = el('button', { type: 'button', class: 'km-btn km-btn-secondary w-full' }, [
      t(lang, 'doneBookAnotherBtn'),
    ]);
    anotherBtn.addEventListener('click', () => navigate('#/'));

    const formattedTime = (() => {
      try {
        return formatDisplayDate(saved.time.slice(0, 10), lang);
      } catch {
        return '';
      }
    })();

    return el(
      'div',
      { class: 'km-overlay-view', role: 'region', 'aria-labelledby': 'page-heading' },
      [
        el('div', { class: 'km-wizard-topbar' }, [
          el('div', { class: 'flex items-center gap-2', style: 'color: var(--success-text);' }, [
            iconCheckCircle(20),
            el('span', { class: 'font-bold text-sm' }, [t(lang, 'doneStampLabel')]),
          ]),
          el('span', { class: 'text-xs font-semibold', style: 'color: var(--text-secondary);' }, [
            formattedTime,
          ]),
        ]),
        el('div', { class: 'km-wizard-body km-scroll-inner flex flex-col gap-3.5' }, [
          el('section', { class: 'km-card fx-ticket p-4', 'data-fx-booking-id': saved.bookingId }, [
            el('h1', { id: 'page-heading', tabindex: '-1', class: 'text-xl font-bold' }, [
              t(lang, 'doneHeading'),
            ]),
            el('p', { class: 'mt-2 text-sm', style: 'color: var(--text-secondary);' }, [
              t(lang, 'doneMessage'),
            ]),
            el(
              'div',
              {
                class: 'mt-3.5 p-3.5 rounded-xl',
                style: 'background-color: var(--bg-surface-subtle); border: 1px solid var(--border-color);',
              },
              [
                el('p', { class: 'text-xs font-medium', style: 'color: var(--text-secondary);' }, [
                  t(lang, 'doneRefLabel'),
                ]),
                el('div', { class: 'flex flex-wrap items-center justify-between gap-2 mt-1' }, [
                  el('p', { class: 'text-2xl font-bold tabular-nums' }, [saved.bookingId]),
                  copyBtn,
                ]),
                el('p', { class: 'text-xs mt-1.5', style: 'color: var(--text-secondary);' }, [
                  t(lang, 'doneKeepNote'),
                ]),
              ]
            ),
            el('div', { class: 'mt-3 text-sm' }, [
              el('span', { style: 'color: var(--text-secondary);' }, [`${t(lang, 'doneServiceLabel')}: `]),
              el('span', { class: 'font-bold' }, [serviceDisplay]),
            ]),
            el(
              'p',
              {
                class: 'mt-3 text-xs p-3 rounded-xl',
                style: 'background-color: var(--warn-bg); color: var(--warn-text); border: 1px solid var(--warn-border);',
              },
              [t(lang, 'doneRequestNote')]
            ),
            el('div', { class: 'mt-4 flex flex-col gap-2.5' }, [waBtn, callBtn]),
          ]),
          el('section', { class: 'km-card p-4' }, [
            el('h2', { class: 'text-base font-bold' }, [t(lang, 'doneNextHeading')]),
            el('ol', { class: 'space-y-1.5 list-none p-0 m-0 mt-2 text-sm', style: 'color: var(--text-secondary);' }, [
              el('li', {}, [t(lang, 'step1Title')]),
              el('li', {}, [t(lang, 'step2Title')]),
              el('li', {}, [t(lang, 'step3Title')]),
              el('li', {}, [t(lang, 'step4Title')]),
            ]),
          ]),
          anotherBtn,
        ]),
      ]
    );
  }

  /* ============================================================================
   * INSTALL SHEETS
   * ============================================================================ */
  function renderIosSheet(): void {
    const existing = document.getElementById('km-ios-sheet-root');
    if (existing) existing.remove();
    if (!state.showIosSheet) return;

    const lang = state.lang;
    const closeBtn = el('button', { type: 'button', class: 'km-btn km-btn-primary w-full mt-4' }, [
      t(lang, 'iosSheetClose'),
    ]);
    closeBtn.addEventListener('click', () => {
      state.showIosSheet = false;
      renderIosSheet();
    });

    const sheet = el(
      'div',
      { class: 'km-sheet', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'km-ios-sheet-title' },
      [
        el('div', { class: 'flex items-center justify-between gap-3 mb-2' }, [
          el('h2', { id: 'km-ios-sheet-title', class: 'text-lg font-bold' }, [t(lang, 'iosSheetTitle')]),
          (() => {
            const xBtn = el(
              'button',
              { type: 'button', class: 'km-icon-btn', 'aria-label': t(lang, 'iosSheetClose') },
              [iconClose(18)]
            );
            xBtn.addEventListener('click', () => {
              state.showIosSheet = false;
              renderIosSheet();
            });
            return xBtn;
          })(),
        ]),
        el('div', { class: 'km-scroll-inner space-y-2 text-sm' }, [
          el('p', {}, [t(lang, 'iosSheetStep1')]),
          el('p', {}, [t(lang, 'iosSheetStep2')]),
        ]),
        closeBtn,
      ]
    );

    const backdrop = el('div', { id: 'km-ios-sheet-root', class: 'km-sheet-backdrop' }, [sheet]);
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) {
        state.showIosSheet = false;
        renderIosSheet();
      }
    });
    document.body.appendChild(backdrop);
    closeBtn.focus();
  }

  function renderInstallGuideSheet(): void {
    const existing = document.getElementById('km-install-guide-root');
    if (existing) existing.remove();
    if (!state.showInstallGuide) return;

    const lang = state.lang;
    const inIframe = (() => {
      try {
        return window.self !== window.top;
      } catch {
        return true;
      }
    })();

    const closeBtn = el('button', { type: 'button', class: 'km-btn km-btn-secondary w-full' }, [
      t(lang, 'installGuideClose'),
    ]);
    closeBtn.addEventListener('click', () => {
      state.showInstallGuide = false;
      renderInstallGuideSheet();
    });

    const openTabLink = inIframe
      ? el(
          'a',
          {
            href: getSafeSameOriginUrl(),
            target: '_blank',
            rel: 'noopener noreferrer',
            referrerpolicy: 'no-referrer',
            class: 'km-btn km-btn-primary w-full',
          },
          [iconExternalLink(16), el('span', {}, [t(lang, 'installGuideOpenTab')])]
        )
      : null;

    const sheet = el(
      'div',
      { class: 'km-sheet', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'km-install-guide-title' },
      [
        el('div', { class: 'flex items-center justify-between gap-3 mb-2' }, [
          el('h2', { id: 'km-install-guide-title', class: 'text-lg font-bold' }, [
            t(lang, 'installGuideTitle'),
          ]),
          (() => {
            const xBtn = el(
              'button',
              { type: 'button', class: 'km-icon-btn', 'aria-label': t(lang, 'installGuideClose') },
              [iconClose(18)]
            );
            xBtn.addEventListener('click', () => {
              state.showInstallGuide = false;
              renderInstallGuideSheet();
            });
            return xBtn;
          })(),
        ]),
        el('div', { class: 'km-scroll-inner space-y-2 text-sm' }, [
          el('p', { style: 'color: var(--text-secondary);' }, [t(lang, 'installGuideDesc')]),
          el('p', {}, [t(lang, 'installGuideStep1')]),
          el('p', {}, [t(lang, 'installGuideStep2')]),
          inIframe ? el('p', { class: 'km-soft-note' }, [t(lang, 'installGuideIframeNote')]) : null,
        ]),
        el('div', { class: 'flex flex-col gap-2 mt-4' }, [openTabLink, closeBtn]),
      ]
    );

    const backdrop = el('div', { id: 'km-install-guide-root', class: 'km-sheet-backdrop' }, [sheet]);
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) {
        state.showInstallGuide = false;
        renderInstallGuideSheet();
      }
    });
    document.body.appendChild(backdrop);
    closeBtn.focus();
  }

  /* ============================================================================
   * MASTER RENDER
   * ============================================================================ */
  function render(animateSection = false): void {
    if (activeRouteCleanup) {
      activeRouteCleanup();
      activeRouteCleanup = null;
    }

    const route = parseRoute();
    const rawHash = window.location.hash || '#/';
    if (route.name === 'section' && route.section === 'home' && rawHash !== '#/' && rawHash !== '#' && rawHash !== '' && rawHash !== '#/home') {
      // Unknown or neutralized routes redirect cleanly to Home
      window.location.replace('#/');
      return;
    }

    document.documentElement.setAttribute('lang', state.lang);

    if (route.name === 'section') {
      state.activeSection = route.section;
      saveSection(route.section);
    } else if (route.name === 'legal') {
      state.activeSection = 'about';
      state.aboutTab = 'whyLegal';
      saveSection('about');
    }

    const shouldAnimate = animateSection && lastAnimatedSection !== state.activeSection;
    lastAnimatedSection = state.activeSection;

    const skip = el('a', { href: '#main-content', class: 'skip-link' }, [t(state.lang, 'skipToContent')]);
    const banners = renderBanners();
    const stage = el('main', { id: 'main-content', tabindex: '-1', class: 'km-module-stage' });

    if (state.activeSection === 'contact') {
      stage.appendChild(buildContactView(shouldAnimate));
    } else if (state.activeSection === 'about') {
      stage.appendChild(buildAboutView(shouldAnimate));
    } else {
      stage.appendChild(buildHomeView(shouldAnimate));
    }

    const hasFullOverlay =
      route.name === 'book' ||
      route.name === 'done' ||
      route.name === 'legal' ||
      Boolean(state.activeLegalModal) ||
      state.showMapModal;

    const frameChildren: (HTMLElement | null)[] = [skip, banners, stage];

    if (route.name === 'book') {
      frameChildren.push(buildBookingWizardOverlay(route.service));
    } else if (route.name === 'done') {
      frameChildren.push(buildDoneOverlay());
    } else if (route.name === 'legal') {
      frameChildren.push(buildLegalOverlay(route.doc, true));
    } else if (state.activeLegalModal) {
      frameChildren.push(buildLegalOverlay(state.activeLegalModal, false));
    } else if (state.showMapModal) {
      frameChildren.push(buildServiceAreaOverlay());
    } else if (state.showSidebar) {
      frameChildren.push(buildSidebarDrawer());
    }

    const appFrame = el('div', { class: 'km-app-frame' }, frameChildren);
    const rootChildren: HTMLElement[] = [appFrame];
    if (!hasFullOverlay) {
      rootChildren.push(renderFloatingNavbar(state.activeSection));
    }
    root.replaceChildren(...rootChildren);

    renderIosSheet();
    renderInstallGuideSheet();
    renderToast();

    window.dispatchEvent(
      new CustomEvent('km:rendered', {
        detail: { route: route.name === 'section' ? state.activeSection : route.name },
      })
    );
  }

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (state.showSidebar) {
        state.showSidebar = false;
        render(false);
      } else if (state.activeLegalModal) {
        state.activeLegalModal = null;
        render(false);
      } else if (state.showMapModal) {
        state.showMapModal = false;
        render(false);
      }
    }
  });

  window.addEventListener('hashchange', () => {
    const r = parseRoute();
    state.showSidebar = false;
    if (r.name === 'section') {
      state.activeSection = r.section;
      state.activeLegalModal = null;
      state.showMapModal = false;
      saveSection(r.section);
    }
    render(true);
  });

  render(false);

  return {
    setWaitingSw(sw: ServiceWorker) {
      state.waitingSw = sw;
      render(false);
    },
  };
}
