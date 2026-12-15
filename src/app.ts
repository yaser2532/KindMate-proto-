/**
 * Primary SPA router, views, and booking workflow (`src/app.ts`).
 *
 * Purpose:
 *   Mounts the KindMate hash-routed application (`#/`, `#/book/:service`,
 *   `#/done`, `#/privacy`, `#/terms`), manages theme, language, PWA install/SW
 *   banners, global error boundary, formal booking form state machine, and
 *   both the Home service-area map and Booking Form interactive location picker.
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
  clayIconUse,
  claySpriteSvg,
  hero3dSceneSvg,
  iconAlertTriangle,
  iconArrowRight,
  iconCamera,
  iconCheckCircle,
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
const DRAFT_TTL_MS = 30 * 60 * 1000; // Auto-expire saved PII drafts after 30 minutes
const LAST_BOOKING_TTL_MS = 24 * 60 * 60 * 1000; // Reference ID only (zero PII)

type BookingFormState = 'idle' | 'editing' | 'submitting' | 'success' | 'error';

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
  isOnline: boolean;
  deferredInstallPrompt: BeforeInstallPromptEvent | null;
  showIosSheet: boolean;
  showInstallGuide: boolean;
  mobileMenuOpen: boolean;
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
    meta.setAttribute('content', theme === 'dark' ? '#1A0A04' : '#FDEBD2');
  }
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

function createLogoImg(sizePx: number): HTMLImageElement {
  const img = el('img', {
    src: './assets/aistudio/Logo_without_background_4a57a5d8.png',
    alt: 'KindMate',
    width: sizePx,
    height: sizePx,
    class: 'shrink-0 object-contain',
  });
  img.addEventListener(
    'error',
    () => {
      img.src = './assets/logo.svg';
    },
    { once: true }
  );
  return img;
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

  const state: AppState = {
    lang: getSavedLang(),
    theme: getInitialTheme(),
    isOnline: typeof navigator !== 'undefined' ? navigator.onLine : true,
    deferredInstallPrompt: null,
    showIosSheet: false,
    showInstallGuide: false,
    mobileMenuOpen: false,
    waitingSw: null,
    isSubmitting: false,
    toastMessage: '',
    mapsQuotaExceeded: false,
  };

  let toastTimer: ReturnType<typeof setTimeout> | null = null;
  let activeRouteCleanup: (() => void) | null = null;
  let lastRenderedRoute = '';
  let fatalShown = false;

  function renderFatalFallback(): void {
    if (fatalShown) return;
    fatalShown = true;
    const lang = state.lang;
    const reloadBtn = el(
      'button',
      { type: 'button', class: 'km-btn km-btn-primary w-full sm:w-auto' },
      [t(lang, 'fatalReloadBtn')]
    );
    reloadBtn.addEventListener('click', () => window.location.reload());

    root.replaceChildren(
      el('main', { class: 'km-container py-12 max-w-lg mx-auto' }, [
        el('div', { class: 'km-card p-6 sm:p-8 flex flex-col gap-4 text-center items-center' }, [
          iconAlertTriangle(32),
          el('h1', { class: 'text-2xl font-semibold' }, [t(lang, 'fatalHeading')]),
          el('p', { class: 'text-base', style: 'color: var(--text-secondary);' }, [t(lang, 'fatalBody')]),
          el('div', { class: 'flex flex-col sm:flex-row gap-3 w-full justify-center mt-2' }, [
            reloadBtn,
            el('a', { href: buildCallHref(), class: 'km-btn km-btn-secondary w-full sm:w-auto' }, [
              iconPhone(18),
              el('span', {}, [t(lang, 'callLabel')]),
            ]),
            el(
              'a',
              {
                href: buildWhatsAppHref(),
                target: '_blank',
                rel: 'noopener noreferrer',
                referrerpolicy: 'no-referrer',
                class: 'km-btn km-btn-secondary w-full sm:w-auto',
              },
              [iconWhatsApp(18), el('span', {}, [t(lang, 'whatsappLabel')])]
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

  function runWithViewTransition(fn: () => void): void {
    const fxTier = document.documentElement.getAttribute('data-fx');
    const docAny = document as Document & {
      startViewTransition?: (cb: () => void) => { finished?: Promise<void> };
    };
    if (fxTier === 'full' && typeof docAny.startViewTransition === 'function') {
      try {
        docAny.startViewTransition(fn);
        return;
      } catch {
        // Fallback immediately below
      }
    }
    fn();
  }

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
    render();
  });
  window.addEventListener('offline', () => {
    state.isOnline = false;
    render();
  });
  window.addEventListener('beforeinstallprompt', (evt) => {
    evt.preventDefault();
    state.deferredInstallPrompt = evt as BeforeInstallPromptEvent;
  });
  window.addEventListener('appinstalled', () => {
    state.deferredInstallPrompt = null;
    state.showIosSheet = false;
    render();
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
      render();
    }
  });

  window.addEventListener('km:fx-changed', () => {
    const toggleBtn = document.querySelector('[data-fx-toggle]');
    if (toggleBtn) {
      const tier = document.documentElement.getAttribute('data-fx');
      toggleBtn.textContent = `${t(state.lang, 'fxToggleLabel')} ${
        tier === 'off' ? t(state.lang, 'fxReduced') : t(state.lang, 'fxOn')
      }`;
    }
  });

  function parseRoute():
    | { name: 'home' }
    | { name: 'contact' }
    | { name: 'about' }
    | { name: 'book'; service: ServiceDefinition }
    | { name: 'done' }
    | { name: 'privacy' }
    | { name: 'terms' } {
    const rawHash = window.location.hash || '#/';
    const clean = rawHash.replace(/^#/, '');
    if (clean === '' || clean === '/') return { name: 'home' };
    if (clean === '/contact') return { name: 'contact' };
    if (clean === '/about') return { name: 'about' };
    if (clean === '/done') return { name: 'done' };
    if (clean === '/privacy') return { name: 'privacy' };
    if (clean === '/terms') return { name: 'terms' };
    if (clean.startsWith('/book/')) {
      const id = clean.slice('/book/'.length).replace(/\/+$/, '');
      if (/^[a-z0-9-]+$/.test(id)) {
        const svc = getServiceById(id);
        if (svc) return { name: 'book', service: svc };
      }
    }
    return { name: 'home' };
  }

  function navigate(hash: string): void {
    state.mobileMenuOpen = false;
    if (window.location.hash === hash) {
      render();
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
      render();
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

  function createHeaderBgSvg(): SVGSVGElement {
    const SVG_NS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('class', 'km-header-bg-svg');
    svg.setAttribute('viewBox', '0 0 1440 100');
    svg.setAttribute('preserveAspectRatio', 'none');
    svg.setAttribute('aria-hidden', 'true');

    const defs = document.createElementNS(SVG_NS, 'defs');

    const addStops = (gradEl: SVGLinearGradientElement, list: Array<[string, string]>) => {
      for (const [offset, color] of list) {
        const stop = document.createElementNS(SVG_NS, 'stop');
        stop.setAttribute('offset', offset);
        stop.setAttribute('stop-color', color);
        gradEl.appendChild(stop);
      }
    };

    const navFillGrad = document.createElementNS(SVG_NS, 'linearGradient');
    navFillGrad.setAttribute('id', 'km-nav-bg-grad');
    navFillGrad.setAttribute('x1', '0%');
    navFillGrad.setAttribute('y1', '0%');
    navFillGrad.setAttribute('x2', '100%');
    navFillGrad.setAttribute('y2', '0%');
    addStops(
      navFillGrad,
      state.theme === 'dark'
        ? [
            ['0%', '#3C2418'],
            ['20%', '#372015'],
            ['42%', '#311C12'],
            ['64%', '#2B180F'],
            ['84%', '#26140C'],
            ['100%', '#21110A'],
          ]
        : [
            ['0%', '#F7EBDC'],
            ['20%', '#F3E3CE'],
            ['42%', '#EDD9C0'],
            ['64%', '#E6CEB1'],
            ['84%', '#DFC3A2'],
            ['100%', '#D8B994'],
          ]
    );
    defs.appendChild(navFillGrad);

    const goldBorderGrad = document.createElementNS(SVG_NS, 'linearGradient');
    goldBorderGrad.setAttribute('id', 'km-wave-gold-border');
    goldBorderGrad.setAttribute('x1', '0%');
    goldBorderGrad.setAttribute('y1', '0%');
    goldBorderGrad.setAttribute('x2', '100%');
    goldBorderGrad.setAttribute('y2', '0%');
    addStops(goldBorderGrad, [
      ['0%', '#D4962A'],
      ['18%', '#E8B84B'],
      ['36%', '#F7DC7E'],
      ['52%', '#FCE89C'],
      ['68%', '#EAC054'],
      ['85%', '#D89D30'],
      ['100%', '#C88922'],
    ]);
    defs.appendChild(goldBorderGrad);

    svg.appendChild(defs);

    // Single seamless wavy navbar shape from y=0 down to the bottom curve (eliminates any straight seam line)
    const fillPath = document.createElementNS(SVG_NS, 'path');
    fillPath.setAttribute('d', 'M0,0 L1440,0 L1440,78 C980,58 380,102 0,76 Z');
    fillPath.setAttribute('fill', 'url(#km-nav-bg-grad)');
    svg.appendChild(fillPath);

    // Subtle soft golden sheen underneath the border
    const goldHaloPath = document.createElementNS(SVG_NS, 'path');
    goldHaloPath.setAttribute(
      'd',
      'M0,78 C380,104 980,60 1440,80 L1440,85 C980,62 380,106 0,83 Z'
    );
    goldHaloPath.setAttribute('fill', '#C98924');
    goldHaloPath.setAttribute('opacity', '0.22');
    svg.appendChild(goldHaloPath);

    // Smoothly tapered golden bottom border: defined at edges, sleek & thinned through the wave curves
    const goldBorderPath = document.createElementNS(SVG_NS, 'path');
    goldBorderPath.setAttribute(
      'd',
      'M0,76 C380,102 980,58 1440,78 L1440,82.6 C980,60.2 380,104.2 0,80.6 Z'
    );
    goldBorderPath.setAttribute('fill', 'url(#km-wave-gold-border)');
    svg.appendChild(goldBorderPath);

    return svg;
  }

  function renderHeader(currentRouteName: string): HTMLElement {
    const lang = state.lang;
    const standalone = isStandaloneApp();

    const enBtn = el(
      'button',
      {
        type: 'button',
        class: 'km-header-lang-btn',
        'aria-pressed': lang === 'en' ? 'true' : 'false',
      },
      [t(lang, 'langEn')]
    );
    enBtn.addEventListener('click', () => {
      if (state.lang !== 'en') {
        state.lang = 'en';
        saveLang('en');
        render();
      }
    });

    const taBtn = el(
      'button',
      {
        type: 'button',
        class: 'km-header-lang-btn',
        'aria-pressed': lang === 'ta' ? 'true' : 'false',
      },
      [t(lang, 'langTa')]
    );
    taBtn.addEventListener('click', () => {
      if (state.lang !== 'ta') {
        state.lang = 'ta';
        saveLang('ta');
        render();
      }
    });

    const langGroup = el(
      'div',
      { class: 'km-header-lang-group', role: 'group', 'aria-label': t(lang, 'langToggleLabel') },
      [enBtn, taBtn]
    );

    const themeBtn = el(
      'button',
      {
        type: 'button',
        class: 'km-header-ctrl',
        'aria-label': state.theme === 'dark' ? t(lang, 'themeToggleToLight') : t(lang, 'themeToggleToDark'),
      },
      [state.theme === 'dark' ? iconSun(18) : iconMoon(18)]
    );
    themeBtn.addEventListener('click', () => {
      runWithViewTransition(() => {
        state.theme = state.theme === 'dark' ? 'light' : 'dark';
        applyTheme(state.theme);
        render();
      });
    });

    // Single Install App button inside the navbar across all screen sizes
    const installAppBtn = !standalone
      ? (() => {
          const btn = el(
            'button',
            {
              type: 'button',
              class: 'km-header-install',
              'aria-label': t(lang, 'navInstallApp'),
            },
            [
              iconDownload(15),
              el('span', { class: 'hidden sm:inline' }, [t(lang, 'navInstallApp')]),
              el('span', { class: 'sm:hidden' }, [t(lang, 'installButton')]),
            ]
          );
          btn.addEventListener('click', () => {
            void triggerInstallApp();
          });
          return btn;
        })()
      : null;

    const navItems: Array<{ route: 'home' | 'about' | 'contact'; href: string; label: string }> = [
      { route: 'home', href: '#/', label: t(lang, 'navHome') },
      { route: 'about', href: '#/about', label: t(lang, 'navAbout') },
      { route: 'contact', href: '#/contact', label: t(lang, 'navContact') },
    ];

    const isLandingRoute =
      currentRouteName === 'home' || currentRouteName === 'about' || currentRouteName === 'contact';

    const handleSectionNavClick = (
      ev: MouseEvent,
      targetRoute: 'home' | 'about' | 'contact',
      targetHref: string
    ) => {
      if (!isLandingRoute) return;
      ev.preventDefault();
      if (state.mobileMenuOpen) {
        state.mobileMenuOpen = false;
        const headerEl = root.querySelector('header.km-header');
        headerEl?.querySelector('.km-mobile-drawer-wrap')?.remove();
        const toggle = headerEl?.querySelector('.km-menu-toggle');
        if (toggle) toggle.setAttribute('aria-expanded', 'false');
      }
      setActiveNavRoute(targetRoute);
      try {
        window.history.replaceState(null, '', targetHref);
      } catch {
        // Ignore history restrictions
      }
      scrollToLandingSection(targetRoute, 'smooth');
    };

    const desktopNav = el(
      'nav',
      { class: 'km-nav', 'aria-label': 'Primary' },
      navItems.map((item) => {
        const link = el(
          'a',
          {
            href: item.href,
            class: 'km-nav-link',
            'data-nav-route': item.route,
            'aria-current': currentRouteName === item.route ? 'page' : undefined,
          },
          [item.label]
        );
        link.addEventListener('click', (ev) => handleSectionNavClick(ev, item.route, item.href));
        return link;
      })
    );

    const menuToggleBtn = el(
      'button',
      {
        type: 'button',
        class: 'km-header-ctrl km-menu-toggle',
        'aria-expanded': state.mobileMenuOpen ? 'true' : 'false',
        'aria-controls': 'km-mobile-drawer',
        'aria-label': state.mobileMenuOpen ? t(lang, 'navMenuCloseAria') : t(lang, 'navMenuOpenAria'),
      },
      [state.mobileMenuOpen ? iconClose(20) : iconMenu(20)]
    );
    menuToggleBtn.addEventListener('click', () => {
      state.mobileMenuOpen = !state.mobileMenuOpen;
      render();
    });

    const brandLink = el('a', { href: '#/', class: 'km-brand' }, [
      createLogoImg(28),
      el('span', { class: 'km-brand-name' }, [t(lang, 'appName')]),
    ]);
    brandLink.addEventListener('click', (ev) => handleSectionNavClick(ev, 'home', '#/'));

    const headerChildren: HTMLElement[] = [
      el('div', { class: 'km-header-wrap' }, [
        createHeaderBgSvg(),
        el('div', { class: 'km-container km-header-inner' }, [
          brandLink,
          desktopNav,
          el('div', { class: 'km-header-actions' }, [
            el('div', { class: 'km-header-desktop-tools' }, [langGroup, themeBtn]),
            installAppBtn,
            menuToggleBtn,
          ]),
        ]),
      ]),
    ];

    if (state.mobileMenuOpen) {
      const mNavLinks = navItems.map((item) => {
        const iconNode =
          item.route === 'home'
            ? iconHome(18)
            : item.route === 'about'
            ? iconInfo(18)
            : iconPhone(18);
        const link = el(
          'a',
          {
            href: item.href,
            class: 'km-mobile-nav-item',
            'data-nav-route': item.route,
            'aria-current': currentRouteName === item.route ? 'page' : undefined,
          },
          [
            el('span', { class: 'inline-flex items-center gap-3' }, [iconNode, el('span', {}, [item.label])]),
            iconArrowRight(16),
          ]
        );
        link.addEventListener('click', (ev) => {
          state.mobileMenuOpen = false;
          handleSectionNavClick(ev, item.route, item.href);
        });
        return link;
      });

      const mEnBtn = el(
        'button',
        {
          type: 'button',
          class: 'km-lang-btn',
          'aria-pressed': lang === 'en' ? 'true' : 'false',
        },
        [t(lang, 'langEn')]
      );
      mEnBtn.addEventListener('click', () => {
        if (state.lang !== 'en') {
          state.lang = 'en';
          saveLang('en');
          render();
        }
      });

      const mTaBtn = el(
        'button',
        {
          type: 'button',
          class: 'km-lang-btn',
          'aria-pressed': lang === 'ta' ? 'true' : 'false',
        },
        [t(lang, 'langTa')]
      );
      mTaBtn.addEventListener('click', () => {
        if (state.lang !== 'ta') {
          state.lang = 'ta';
          saveLang('ta');
          render();
        }
      });

      const mThemeBtn = el(
        'button',
        {
          type: 'button',
          class: 'km-btn km-btn-secondary',
          style: 'min-height: 44px; padding: 8px 12px; font-size: 0.9rem;',
        },
        [
          state.theme === 'dark' ? iconSun(18) : iconMoon(18),
          el('span', {}, [state.theme === 'dark' ? t(lang, 'navThemeLight') : t(lang, 'navThemeDark')]),
        ]
      );
      mThemeBtn.addEventListener('click', () => {
        runWithViewTransition(() => {
          state.theme = state.theme === 'dark' ? 'light' : 'dark';
          applyTheme(state.theme);
          render();
        });
      });

      const drawer = el(
        'div',
        {
          id: 'km-mobile-drawer',
          class: 'km-mobile-drawer',
          role: 'region',
          'aria-label': t(lang, 'navMenuOpenAria'),
        },
        [
          ...mNavLinks,
          el('div', { class: 'km-mobile-drawer-divider' }),
          el('div', { class: 'flex flex-wrap items-center justify-between gap-2' }, [
            el('div', { class: 'km-lang-group', role: 'group', 'aria-label': t(lang, 'langToggleLabel') }, [
              mEnBtn,
              mTaBtn,
            ]),
            mThemeBtn,
          ]),
          el('div', { class: 'grid grid-cols-2 gap-2 pt-1' }, [
            el(
              'a',
              {
                href: buildCallHref(),
                class: 'km-btn km-btn-secondary',
                style: 'min-height: 44px; padding: 8px 10px; font-size: 0.9rem;',
              },
              [iconPhone(16), el('span', {}, [t(lang, 'callLabel')])]
            ),
            el(
              'a',
              {
                href: buildWhatsAppHref(),
                target: '_blank',
                rel: 'noopener noreferrer',
                referrerpolicy: 'no-referrer',
                class: 'km-btn km-btn-secondary',
                style: 'min-height: 44px; padding: 8px 10px; font-size: 0.9rem;',
              },
              [iconWhatsApp(16), el('span', {}, [t(lang, 'whatsappLabel')])]
            ),
          ]),
        ]
      );

      headerChildren.push(el('div', { class: 'km-mobile-drawer-wrap' }, [drawer]));
    }

    return el('header', { class: 'km-header' }, headerChildren);
  }

  function renderBanners(): HTMLElement {
    const lang = state.lang;
    const stack = el('div', { class: 'km-container' });

    if (state.mapsQuotaExceeded) {
      const quotaBanner = el(
        'div',
        {
          role: 'alert',
          class: 'sticky top-16 z-50 mt-3 p-3 rounded-xl flex flex-wrap items-center justify-between gap-2 text-sm font-medium',
          style: 'background-color: var(--warn-bg); color: var(--warn-text); border: 1px solid var(--warn-border);',
        },
        [
          el('div', { class: 'flex items-center gap-2' }, [
            iconAlertTriangle(18),
            el('span', {}, [
              `${t(lang, 'quotaBannerText')} `,
              el(
                'a',
                {
                  href: 'https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors',
                  target: '_blank',
                  rel: 'noopener noreferrer',
                  referrerpolicy: 'no-referrer',
                  class: 'underline font-semibold',
                  style: 'color: inherit;',
                },
                [t(lang, 'quotaBannerLink')]
              ),
            ]),
          ]),
        ]
      );
      stack.appendChild(quotaBanner);
    }

    if (!state.isOnline) {
      const offlineBox = el(
        'div',
        {
          role: 'status',
          'aria-live': 'polite',
          class: 'mt-3 p-3 rounded-xl flex items-center gap-2 text-sm font-medium',
          style: 'background-color: var(--warn-bg); color: var(--warn-text); border: 1px solid var(--warn-border);',
        },
        [iconAlertTriangle(18), el('span', {}, [t(lang, 'offlineBanner')])]
      );
      stack.appendChild(offlineBox);
    }

    if (state.waitingSw) {
      const updateBtn = el(
        'button',
        {
          type: 'button',
          class: 'km-btn km-btn-primary',
          style: 'min-height: 40px; padding: 8px 14px; font-size: 0.875rem;',
        },
        [t(lang, 'updateBannerAction')]
      );
      updateBtn.addEventListener('click', () => {
        if (state.waitingSw) {
          state.waitingSw.postMessage({ type: 'SKIP_WAITING' });
        }
      });

      const updateBox = el(
        'div',
        {
          role: 'status',
          class: 'mt-3 p-3 rounded-xl flex flex-wrap items-center justify-between gap-3 km-card',
        },
        [el('span', { class: 'text-sm font-medium' }, [t(lang, 'updateBannerText')]), updateBtn]
      );
      stack.appendChild(updateBox);
    }

    return stack;
  }

  function renderIosSheet(): void {
    const existing = document.getElementById('km-ios-sheet-root');
    if (existing) existing.remove();
    if (!state.showIosSheet) return;

    const lang = state.lang;
    const closeBtn = el(
      'button',
      { type: 'button', class: 'km-btn km-btn-primary w-full mt-5' },
      [t(lang, 'iosSheetClose')]
    );
    closeBtn.addEventListener('click', () => {
      state.showIosSheet = false;
      renderIosSheet();
    });

    const sheet = el(
      'div',
      {
        class: 'km-sheet',
        role: 'dialog',
        'aria-modal': 'true',
        'aria-labelledby': 'km-ios-sheet-title',
      },
      [
        el('div', { class: 'flex items-center justify-between gap-3 mb-3' }, [
          el('h2', { id: 'km-ios-sheet-title', class: 'text-lg font-semibold' }, [
            t(lang, 'iosSheetTitle'),
          ]),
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
        el('p', { class: 'text-base mb-2' }, [t(lang, 'iosSheetStep1')]),
        el('p', { class: 'text-base' }, [t(lang, 'iosSheetStep2')]),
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

    const closeBtn = el(
      'button',
      { type: 'button', class: 'km-btn km-btn-secondary w-full' },
      [t(lang, 'installGuideClose')]
    );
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
          [iconExternalLink(18), el('span', {}, [t(lang, 'installGuideOpenTab')])]
        )
      : null;

    const sheet = el(
      'div',
      {
        class: 'km-sheet',
        role: 'dialog',
        'aria-modal': 'true',
        'aria-labelledby': 'km-install-guide-title',
      },
      [
        el('div', { class: 'flex items-center justify-between gap-3 mb-3' }, [
          el('h2', { id: 'km-install-guide-title', class: 'text-lg font-semibold' }, [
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
        el('p', { class: 'text-sm mb-3', style: 'color: var(--text-secondary);' }, [
          t(lang, 'installGuideDesc'),
        ]),
        el('p', { class: 'text-base mb-2' }, [t(lang, 'installGuideStep1')]),
        el('p', { class: 'text-base mb-3' }, [t(lang, 'installGuideStep2')]),
        inIframe
          ? el('p', { class: 'km-soft-note mb-4 text-sm' }, [t(lang, 'installGuideIframeNote')])
          : null,
        el('div', { class: 'flex flex-col gap-2.5 mt-4' }, [openTabLink, closeBtn]),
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

  function setActiveNavRoute(active: 'home' | 'about' | 'contact'): void {
    const links = root.querySelectorAll<HTMLElement>('[data-nav-route]');
    links.forEach((link) => {
      if (link.getAttribute('data-nav-route') === active) {
        link.setAttribute('aria-current', 'page');
      } else {
        link.removeAttribute('aria-current');
      }
    });
  }

  function scrollToLandingSection(
    section: 'home' | 'about' | 'contact',
    behavior: ScrollBehavior = 'smooth'
  ): void {
    if (section === 'home') {
      window.scrollTo({ top: 0, behavior });
      return;
    }
    const targetId = section === 'about' ? 'about-section' : 'contact-section';
    const target = document.getElementById(targetId);
    if (target) {
      target.scrollIntoView({ behavior, block: 'start' });
    }
  }

  function renderFooter(): HTMLElement {
    const lang = state.lang;
    const year = new Date().getFullYear();

    const currentTier = document.documentElement.getAttribute('data-fx');
    const fxToggleBtn = el(
      'button',
      {
        type: 'button',
        'data-fx-toggle': 'true',
        class: 'underline underline-offset-4 bg-transparent border-0 p-0 cursor-pointer font-medium',
        style: 'color: var(--text-primary);',
      },
      [
        `${t(lang, 'fxToggleLabel')} ${
          currentTier === 'off' ? t(lang, 'fxReduced') : t(lang, 'fxOn')
        }`,
      ]
    );

    return el(
      'footer',
      {
        class: 'km-footer border-t',
        style: 'border-color: var(--border-color); background-color: var(--bg-surface-subtle);',
      },
      [
        el('div', { class: 'km-container py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 text-xs sm:text-sm' }, [
          el('div', { class: 'flex items-center gap-2 min-w-0' }, [
            createLogoImg(24),
            el('p', { class: 'truncate' }, [
              el('span', { class: 'font-semibold' }, [t(lang, 'appName')]),
              el('span', { style: 'color: var(--text-secondary);' }, [
                ` · ${t(lang, 'footerServiceAreaValue')}`,
              ]),
            ]),
          ]),
          el(
            'div',
            {
              class: 'flex flex-wrap items-center gap-x-4 gap-y-1',
              style: 'color: var(--text-secondary);',
            },
            [
              el('nav', { class: 'flex flex-wrap items-center gap-x-4 gap-y-1', 'aria-label': 'Legal' }, [
                el(
                  'a',
                  {
                    href: '#/privacy',
                    class: 'underline underline-offset-4 inline-flex items-center py-0.5',
                    style: 'color: var(--text-primary);',
                  },
                  [t(lang, 'footerPrivacy')]
                ),
                el(
                  'a',
                  {
                    href: '#/terms',
                    class: 'underline underline-offset-4 inline-flex items-center py-0.5',
                    style: 'color: var(--text-primary);',
                  },
                  [t(lang, 'footerTerms')]
                ),
                fxToggleBtn,
              ]),
              el('p', {}, [t(lang, 'footerCopyright', { year })]),
            ]
          ),
        ]),
      ]
    );
  }

  function renderHome(main: HTMLElement): void {
    const lang = state.lang;
    main.appendChild(claySpriteSvg());

    const ctaBtn = el('button', { type: 'button', class: 'km-btn km-btn-primary w-full sm:w-auto' }, [
      t(lang, 'heroCta'),
      iconArrowRight(18),
    ]);
    ctaBtn.addEventListener('click', () => {
      const sec = document.getElementById('services');
      if (sec) {
        sec.scrollIntoView({ behavior: 'smooth' });
        const heading = sec.querySelector('h2');
        if (heading instanceof HTMLElement) {
          heading.setAttribute('tabindex', '-1');
          heading.focus({ preventScroll: true });
        }
      }
    });

    const quickPlumbingBtn = el(
      'a',
      {
        href: '#/book/plumbing',
        class: 'km-btn km-btn-secondary w-full sm:w-auto',
      },
      [SERVICES[0].name[lang]]
    );

    const heroBackChildren: HTMLElement[] = [
      el('div', { class: 'fx-orb fx-orb-a' }),
      el('div', { class: 'fx-orb fx-orb-b' }),
      el('div', { class: 'fx-floor-grid' }),
    ];

    if (CONFIG.FX_VIDEO_ENABLED) {
      const heroVideo = el('video', {
        class: 'fx-hero-video fx-auto-vid',
        muted: true,
        loop: true,
        playsinline: true,
        preload: 'none',
        poster: './assets/hero-poster.svg',
        'data-src-portrait-webm': './assets/hero-portrait.webm',
        'data-src-portrait-mp4': './assets/hero-portrait.mp4',
        'data-src-landscape-webm': './assets/hero-landscape.webm',
        'data-src-landscape-mp4': './assets/hero-landscape.mp4',
      });
      heroBackChildren.unshift(
        el('div', { class: 'fx-hero-video-layer' }, [
          heroVideo,
          el('div', { class: 'fx-hero-video-scrim' }),
        ])
      );
    }

    const heroBack = el('div', { class: 'fx-hero-back', 'aria-hidden': 'true' }, heroBackChildren);

    const clayCluster = el(
      'div',
      { class: 'fx-clay-cluster', 'aria-hidden': 'true' },
      (
        [
          'fx-clay-wrench',
          'fx-clay-tap',
          'fx-clay-bulb',
          'fx-clay-plug',
          'fx-clay-bolt',
        ] as const
      ).map((symId) =>
        el('div', { class: 'fx-clay-item' }, [
          clayIconUse(symId),
          el('span', { class: 'fx-contact-shadow' }),
        ])
      )
    );

    const heroVisual = el('div', { class: 'fx-hero-mid w-full' }, [
      el('div', { class: 'km-hero-stage' }, [
        el('div', { class: 'km-hero-3d-frame' }, [
          el('div', { class: 'flex flex-wrap items-center justify-between gap-2 mb-2 px-1' }, [
            el('div', { class: 'flex items-center gap-2 min-w-0' }, [
              createLogoImg(26),
              el('span', { class: 'font-semibold text-sm truncate' }, [t(lang, 'appName')]),
            ]),
            el('span', { class: 'text-xs font-medium shrink-0', style: 'color: var(--text-secondary);' }, [
              CONFIG.SERVICE_AREA,
            ]),
          ]),
          hero3dSceneSvg(),
        ]),
      ]),
      clayCluster,
    ]);

    const weCallYouChip = el(
      'a',
      { href: '#contact-section', class: 'km-hero-chip-btn' },
      [t(lang, 'chipWeCallYou')]
    );
    weCallYouChip.addEventListener('click', (ev) => {
      ev.preventDefault();
      setActiveNavRoute('contact');
      scrollToLandingSection('contact', 'smooth');
    });

    const heroChips = el('div', { class: 'km-hero-chips', role: 'group', 'aria-label': t(lang, 'servicesHeading') }, [
      el('a', { href: '#/book/plumbing', class: 'km-hero-chip-btn' }, [t(lang, 'chipPlumbing')]),
      el('a', { href: '#/book/electrical', class: 'km-hero-chip-btn' }, [t(lang, 'chipElectrical')]),
      weCallYouChip,
    ]);

    const hero = el('section', { class: 'km-container pt-4 pb-3 sm:pt-7 sm:pb-5 lg:pt-9 lg:pb-6' }, [
      el('div', { class: 'km-card km-hero-card fx-hero-wrap fx-spotlight' }, [
        heroBack,
        el('div', { class: 'fx-hero-content grid grid-cols-1 md:grid-cols-12 gap-5 sm:gap-6 lg:gap-9 items-center' }, [
          el('div', { class: 'md:col-span-7 min-w-0 flex flex-col' }, [
            el('p', { class: 'text-sm sm:text-base font-medium mb-1.5', style: 'color: var(--text-secondary);' }, [
              t(lang, 'heroAreaNote'),
            ]),
            el('h1', { id: 'page-heading', tabindex: '-1', class: 'km-hero-title' }, [
              t(lang, 'heroHeadline'),
            ]),
            el('p', { class: 'mt-2.5 sm:mt-3 text-base sm:text-lg font-semibold km-hero-accent' }, [
              `${t(lang, 'heroShortTap')} ${t(lang, 'heroShortSorted')}`,
            ]),
            el('p', { class: 'mt-1.5 sm:mt-2 text-sm sm:text-base lg:text-lg max-w-2xl', style: 'color: var(--text-secondary);' }, [
              t(lang, 'heroSubtitle'),
            ]),
            heroChips,
            el('div', { class: 'mt-5 sm:mt-6 flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-3' }, [
              ctaBtn,
              quickPlumbingBtn,
            ]),
          ]),
          el('div', { class: 'md:col-span-5 min-w-0 flex flex-col items-center justify-center' }, [heroVisual]),
        ]),
      ]),
    ]);

    // E6: Subtle Marquee Strip
    const marqueeSection = el('section', { class: 'km-container pb-4', 'aria-hidden': 'true' }, [
      el('div', { class: 'fx-marquee-wrap fx-observe-anim' }, [
        el('div', { class: 'fx-marquee-track' }, [
          el('span', { class: 'fx-marquee-item' }, [t(lang, 'marqueeText')]),
          el('span', { class: 'fx-marquee-item fx-marquee-dup' }, [t(lang, 'marqueeText')]),
        ]),
      ]),
    ]);

    // Services section (E2 3D service cards)
    const cardsGrid = el('div', { class: 'fx-cards-perspective grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6 mt-4 items-stretch' });
    SERVICES.forEach((svc) => {
      const mediaBox = el('div', {
        class: 'w-full km-service-media',
      });
      mediaBox.appendChild(serviceSimpleIconSvg(svc.id));

      const selectLink = el(
        'a',
        { href: `#/book/${svc.id}`, class: 'km-btn km-btn-primary w-full mt-5' },
        [t(lang, 'selectServiceBtn'), iconArrowRight(18)]
      );

      const card = el(
        'article',
        {
          class: 'km-card km-interactive-card fx-card-3d fx-spotlight fx-reveal flex flex-col justify-between',
        },
        [
          mediaBox,
          el('div', { class: 'fx-card-flat p-5 sm:p-6 flex-1 flex flex-col justify-between' }, [
            el('div', {}, [
              el('h3', { class: 'text-xl sm:text-2xl font-semibold' }, [svc.name[lang]]),
              el('p', { class: 'mt-2 text-base sm:text-lg', style: 'color: var(--text-secondary);' }, [
                svc.description[lang],
              ]),
            ]),
            selectLink,
          ]),
        ]
      );

      cardsGrid.appendChild(card);
    });

    const servicesSection = el('section', { id: 'services', class: 'km-container km-scroll-section py-5 sm:py-6' }, [
      el('div', { class: 'km-section-divider-title mb-2' }, [
        el('h2', { class: 'text-2xl sm:text-3xl font-semibold text-center' }, [
          t(lang, 'servicesHeading'),
        ]),
      ]),
      el('p', { class: 'mt-1 text-base sm:text-lg text-center max-w-2xl mx-auto', style: 'color: var(--text-secondary);' }, [
        t(lang, 'servicesSubheading'),
      ]),
      cardsGrid,
    ]);

    // V2: Portrait 9:16 Explainer Card (hidden cleanly until FX_EXPLAINER_SRC is set)
    let explainerSection: HTMLElement | null = null;
    if (CONFIG.FX_EXPLAINER_SRC.trim() !== '') {
      const expVid = el(
        'video',
        {
          class: 'w-full h-full object-cover block',
          poster: './assets/explainer-poster.svg',
          preload: 'none',
          playsinline: true,
          controls: true,
          width: 360,
          height: 640,
        },
        [
          el('source', { src: CONFIG.FX_EXPLAINER_SRC }),
          el('track', { kind: 'captions', srclang: 'en', label: 'English' }),
          el('track', { kind: 'captions', srclang: 'ta', label: 'தமிழ்' }),
        ]
      );
      explainerSection = el('section', { class: 'km-container py-5 fx-below-fold fx-reveal' }, [
        el('h2', { class: 'text-2xl sm:text-3xl font-semibold mb-4 text-center' }, [
          t(lang, 'explainerHeading'),
        ]),
        el('div', { class: 'fx-explainer-wrap' }, [expVid]),
      ]);
    }

    // Hardcoded Non-Interactive Vaniyambadi Service Area Map (zero API-key dependency; works on GitHub Pages & offline)
    const staticMapFrame = el('div', { class: 'km-static-map-frame' }, [
      vaniyambadiStaticMapSvg(lang),
    ]);

    const bookPinPlumbingBtn = el(
      'button',
      { type: 'button', class: 'km-btn km-btn-primary w-full sm:w-auto', style: 'min-height: 46px; padding: 9px 16px;' },
      [t(lang, 'mapBookPlumbing')]
    );
    const bookPinElectricalBtn = el(
      'button',
      { type: 'button', class: 'km-btn km-btn-secondary w-full sm:w-auto', style: 'min-height: 46px; padding: 9px 16px;' },
      [t(lang, 'mapBookElectrical')]
    );
    const openExternalMapsBtn = el(
      'a',
      {
        href: `https://www.google.com/maps/search/?api=1&query=${CONFIG.SERVICE_AREA_CENTER.lat},${CONFIG.SERVICE_AREA_CENTER.lng}`,
        target: '_blank',
        rel: 'noopener noreferrer',
        referrerpolicy: 'no-referrer',
        class: 'km-btn km-btn-secondary w-full sm:w-auto',
        style: 'min-height: 46px; padding: 9px 14px;',
      },
      [el('span', {}, [t(lang, 'mapOpenExternal')]), iconExternalLink(16)]
    );

    const bookFromArea = (serviceId: 'plumbing' | 'electrical') => {
      const current = loadDraft();
      current.city = CONFIG.SERVICE_AREA;
      saveDraft(current);
      navigate(`#/book/${serviceId}`);
    };

    bookPinPlumbingBtn.addEventListener('click', () => bookFromArea('plumbing'));
    bookPinElectricalBtn.addEventListener('click', () => bookFromArea('electrical'));

    const mapSelectionBar = el(
      'div',
      {
        class: 'mt-4 p-4 rounded-xl flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3.5',
        style: 'background-color: var(--bg-surface-subtle); border: 1px solid var(--border-color);',
      },
      [
        el('div', {}, [
          el('p', { class: 'text-xs font-semibold', style: 'color: var(--text-secondary);' }, [
            t(lang, 'mapSelectedArea'),
          ]),
          el('p', { class: 'font-semibold text-base' }, [t(lang, 'footerServiceAreaValue')]),
          el('p', { class: 'text-sm mt-0.5', style: 'color: var(--text-secondary);' }, [
            t(lang, 'mapAreaRadiusNote', { km: CONFIG.SERVICE_AREA_RADIUS_KM }),
          ]),
        ]),
        el('div', { class: 'flex flex-col sm:flex-row flex-wrap gap-2.5 shrink-0' }, [
          bookPinPlumbingBtn,
          bookPinElectricalBtn,
          openExternalMapsBtn,
        ]),
      ]
    );

    const mapSection = el(
      'section',
      { id: 'service-area-map', class: 'km-container py-5 sm:py-6 fx-below-fold fx-reveal' },
      [
        el('div', { class: 'km-card p-5 sm:p-7' }, [
          el('div', { class: 'flex items-center gap-2.5' }, [
            iconMapPin(24),
            el('h2', { class: 'text-xl sm:text-3xl font-semibold' }, [t(lang, 'mapHeading')]),
          ]),
          el('p', { class: 'mt-1.5 mb-4 text-base sm:text-lg', style: 'color: var(--text-secondary);' }, [
            t(lang, 'mapSubheading', { km: CONFIG.SERVICE_AREA_RADIUS_KM }),
          ]),
          staticMapFrame,
          mapSelectionBar,
        ]),
      ]
    );

    // E4: How it works (isometric 4-step path with flat text overlay)
    const steps: Array<{ num: string; title: keyof TranslationDict; desc: keyof TranslationDict }> = [
      { num: '01', title: 'step1Title', desc: 'step1Desc' },
      { num: '02', title: 'step2Title', desc: 'step2Desc' },
      { num: '03', title: 'step3Title', desc: 'step3Desc' },
      { num: '04', title: 'step4Title', desc: 'step4Desc' },
    ];
    const stepsGrid = el('ol', {
      class: 'fx-iso-grid grid grid-cols-1 sm:grid-cols-2 gap-4 mt-5 list-none p-0 m-0',
    });
    steps.forEach((step) => {
      stepsGrid.appendChild(
        el('li', { class: 'km-card km-interactive-card fx-iso-tile fx-reveal p-5 sm:p-6' }, [
          el('span', { class: 'fx-iso-plate', 'aria-hidden': 'true' }),
          el('div', { class: 'fx-iso-overlay flex items-start gap-4' }, [
            el('span', { class: 'km-step-medallion tabular-nums', 'aria-hidden': 'true' }, [step.num]),
            el('div', {}, [
              el('p', { class: 'font-semibold text-lg' }, [t(lang, step.title) as string]),
              el('p', { class: 'mt-1.5 text-base', style: 'color: var(--text-secondary);' }, [
                t(lang, step.desc) as string,
              ]),
            ]),
          ]),
        ])
      );
    });

    const howSection = el('section', { class: 'km-container py-6 fx-below-fold' }, [
      el('h2', { class: 'text-2xl sm:text-3xl font-semibold' }, [t(lang, 'howItWorksHeading')]),
      stepsGrid,
    ]);

    // Trust strip
    const trustKeys: Array<keyof TranslationDict> = ['trust1', 'trust2', 'trust3', 'trust4'];
    const trustGrid = el('ul', { class: 'grid grid-cols-1 sm:grid-cols-2 gap-4 mt-5 list-none p-0 m-0' });
    trustKeys.forEach((key) => {
      trustGrid.appendChild(
        el('li', { class: 'flex items-start gap-3 text-base sm:text-lg' }, [
          el('span', { class: 'shrink-0 mt-1', style: 'color: var(--text-primary);' }, [
            iconCheckCircle(22),
          ]),
          el('span', {}, [t(lang, key) as string]),
        ])
      );
    });

    const trustSection = el('section', { class: 'km-container py-4 fx-below-fold fx-reveal' }, [
      el('div', { class: 'km-card p-6 sm:p-8' }, [
        el('h2', { class: 'text-xl sm:text-2xl font-semibold' }, [t(lang, 'trustHeading')]),
        trustGrid,
      ]),
    ]);

    const homeSection = el('div', { id: 'home-section', class: 'km-scroll-section' }, [
      hero,
      marqueeSection,
      servicesSection,
      explainerSection,
      mapSection,
      howSection,
      trustSection,
    ]);

    main.appendChild(homeSection);
    main.appendChild(buildAboutSection());
    main.appendChild(buildContactSection());
  }

  function renderBookingForm(main: HTMLElement, svc: ServiceDefinition): void {
    const lang = state.lang;
    const draft = loadDraft();
    const idempotencyKey = getOrCreateIdempotencyKey();
    let formState: BookingFormState = 'idle';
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
    let pickerObserver: IntersectionObserver | null = null;

    const minDate = getIstDateString(0);
    const maxDate = getIstDateString(CONFIG.MAX_DAYS_AHEAD);

    const container = el('div', { class: 'km-container-form pt-6 pb-24 sm:pb-10' });

    const clearDraftBtn = el(
      'button',
      {
        type: 'button',
        class: 'km-btn km-btn-secondary',
        style: 'min-height: 44px; padding: 8px 14px; font-size: 0.9rem;',
      },
      [t(lang, 'clearFormBtn')]
    );
    clearDraftBtn.addEventListener('click', () => {
      clearDraft();
      clearIdempotencyKey();
      showToast(t(lang, 'clearFormDoneToast'));
      render(false);
    });

    // Locked service chip with Clear & Change actions
    const lockedChip = el('div', { class: 'km-card p-4 sm:p-5 mb-5 flex flex-wrap items-center justify-between gap-3' }, [
      el('div', { class: 'min-w-0' }, [
        el('p', { class: 'text-sm font-medium', style: 'color: var(--text-secondary);' }, [
          t(lang, 'selectedServiceLabel'),
        ]),
        el('p', { class: 'text-xl font-semibold mt-0.5' }, [svc.name[lang]]),
      ]),
      el('div', { class: 'flex items-center gap-2 shrink-0' }, [
        clearDraftBtn,
        el(
          'a',
          {
            href: '#/',
            class: 'km-btn km-btn-secondary',
            style: 'min-height: 44px; padding: 8px 16px; font-size: 0.9375rem;',
          },
          [t(lang, 'changeServiceLink')]
        ),
      ]),
    ]);

    const heading = el('h1', { id: 'page-heading', tabindex: '-1', class: 'text-2xl sm:text-3xl font-semibold' }, [
      t(lang, 'bookPageTitle'),
    ]);
    const subtitle = el('p', { class: 'mt-2 mb-4 text-base sm:text-lg', style: 'color: var(--text-secondary);' }, [
      t(lang, 'bookSubtitle'),
    ]);

    // E8: 5 3D pill steps that light up as sections are completed
    const pillKeys: Array<keyof TranslationDict> = [
      'pillStep1',
      'pillStep2',
      'pillStep3',
      'pillStep4',
      'pillStep5',
    ];
    const progressSegs = pillKeys.map((k) =>
      el('div', { class: 'fx-pill-step', 'data-active': 'false' }, [t(lang, k) as string])
    );
    const progressRail = el('div', { class: 'fx-pill-steps', 'aria-hidden': 'true' }, progressSegs);
    const updateProgressRail = () => {
      const s1Done = draft.fullName.trim().length >= 2 && Boolean(normalizeIndianMobile(draft.mobile));
      const s2Done = draft.problem.trim().length >= 10;
      const s3Done =
        draft.house.trim().length >= 1 &&
        draft.street.trim().length >= 2 &&
        draft.area.trim().length >= 2 &&
        draft.city.trim().length >= 2;
      const s4Done = Boolean(draft.date) && Boolean(draft.slot);
      const s5Done = consent;
      const flags = [s1Done, s2Done, s3Done, s4Done, s5Done];
      flags.forEach((done, idx) => {
        progressSegs[idx].setAttribute('data-active', done ? 'true' : 'false');
      });
    };

    const errorSummary = el('div', {
      id: 'km-error-summary',
      role: 'alert',
      'aria-live': 'assertive',
      class: 'hidden mb-5 p-4 rounded-xl',
      style: 'background-color: var(--error-bg); color: var(--error-text); border: 1px solid var(--error-border);',
    });

    const apiBannerSlot = el('div', { id: 'km-api-banner', 'aria-live': 'polite' });

    const form = el('form', { novalidate: true, class: 'flex flex-col gap-6' });

    // Honeypot (off-screen)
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

    // Helper to create field wrapper with live error updates & inline valid SVG check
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
        [iconValidCheck(16)]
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
      const wrapperNode = fieldWrapperNodes[id];

      if (errNode) {
        errNode.replaceChildren();
        if (errKey) {
          const msg = t(lang, errKey as keyof TranslationDict, {
            days: CONFIG.MAX_DAYS_AHEAD,
            max: CONFIG.MAX_PHOTOS,
          }) as string;
          errNode.appendChild(iconAlertTriangle(16));
          errNode.appendChild(el('span', {}, [msg]));
          errNode.classList.remove('hidden');
          if (wrapperNode) {
            wrapperNode.classList.remove('fx-shake');
            void wrapperNode.offsetWidth;
            wrapperNode.classList.add('fx-shake');
            setTimeout(() => wrapperNode.classList.remove('fx-shake'), 280);
          }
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
        if (errKey) {
          inputNode.setAttribute('aria-invalid', 'true');
        } else {
          inputNode.removeAttribute('aria-invalid');
        }
      }
    }

    function renderErrorSummary(): void {
      errorSummary.replaceChildren();
      const failing = ORDERED_FIELDS.filter((f) => Boolean(errors[f]));
      if (failing.length === 0) {
        errorSummary.classList.add('hidden');
        return;
      }
      errorSummary.classList.remove('hidden');
      errorSummary.appendChild(
        el('p', { class: 'font-semibold mb-2' }, [
          t(lang, 'errSummaryTitle', { count: failing.length }),
        ])
      );
      const list = el('ul', { class: 'list-disc pl-5 space-y-1 text-sm' });
      failing.forEach((f) => {
        const msg = t(lang, errors[f] as keyof TranslationDict, {
          days: CONFIG.MAX_DAYS_AHEAD,
          max: CONFIG.MAX_PHOTOS,
        }) as string;
        const jump = el(
          'button',
          {
            type: 'button',
            class: 'underline text-left bg-transparent border-0 p-0 cursor-pointer',
            style: 'color: inherit; font-weight: 500;',
          },
          [msg]
        );
        jump.addEventListener('click', () => {
          const target = fieldInputNodes[f];
          if (target) {
            target.focus();
            target.scrollIntoView({ behavior: 'smooth', block: 'center' });
          }
        });
        list.appendChild(el('li', {}, [jump]));
      });
      errorSummary.appendChild(list);
    }

    /* ----- Section 1: Your Details ----- */
    const sec1 = el('section', { class: 'km-card p-5 sm:p-6' }, [
      el('h2', { class: 'text-xl font-semibold mb-4' }, [t(lang, 'section1Title')]),
    ]);

    // fullName
    {
      const shell = createFieldShell('fullName', t(lang, 'fullNameLabel'), true, t(lang, 'fullNameHint'));
      const input = el('input', {
        id: 'input-fullName',
        type: 'text',
        class: 'km-input',
        autocomplete: 'name',
        enterkeyhint: 'next',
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

    // mobile
    {
      const shell = createFieldShell('mobile', t(lang, 'mobileLabel'), true, t(lang, 'mobileHint'));
      const input = el('input', {
        id: 'input-mobile',
        type: 'tel',
        inputmode: 'tel',
        class: 'km-input tabular-nums',
        autocomplete: 'tel',
        enterkeyhint: 'next',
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

    // altMobile
    {
      const shell = createFieldShell('altMobile', t(lang, 'altMobileLabel'), false, t(lang, 'altMobileHint'));
      const input = el('input', {
        id: 'input-altMobile',
        type: 'tel',
        inputmode: 'tel',
        class: 'km-input tabular-nums',
        autocomplete: 'tel',
        enterkeyhint: 'next',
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
    form.appendChild(sec1);

    /* ----- Section 2: Problem Details ----- */
    const sec2 = el('section', { class: 'km-card p-5 sm:p-6' }, [
      el('h2', { class: 'text-xl font-semibold mb-4' }, [t(lang, 'section2Title')]),
    ]);

    // urgent radio + notice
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

    const urgentField = el('fieldset', { class: 'km-field border-0 p-0 m-0 mb-5' });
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
      el('div', { class: 'km-radio-grid grid-cols-1 sm:grid-cols-2' }, [
        el('label', { class: 'km-radio-card' }, [urgentRadioNo, el('span', { class: 'font-medium' }, [t(lang, 'urgentNo')])]),
        el('label', { class: 'km-radio-card' }, [urgentRadioYes, el('span', { class: 'font-medium' }, [t(lang, 'urgentYes')])]),
      ])
    );
    urgentField.appendChild(urgentNoticeBox);
    sec2.appendChild(urgentField);

    // problem description + common problem chips + live counter
    {
      const shell = createFieldShell('problem', t(lang, 'problemLabel'), true);
      const chipsLabel = el('p', { class: 'text-sm mt-1', style: 'color: var(--text-secondary);' }, [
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

    // photos picker (max 3)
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
        { type: 'button', class: 'km-btn km-btn-secondary w-full sm:w-auto' },
        [iconCamera(20), el('span', {}, [t(lang, 'photosChooseBtn')])]
      );
      pickBtn.addEventListener('click', () => fileInput.click());

      const photoGrid = el('div', { class: 'km-photo-grid hidden' });
      const photoStatusMsg = el('div', { class: 'km-error-msg hidden', role: 'alert' });

      function showPhotoError(errMsg: string | null): void {
        photoStatusMsg.replaceChildren();
        if (errMsg) {
          photoStatusMsg.appendChild(iconAlertTriangle(16));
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
            [iconClose(16)]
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
            if (code === 'PHOTO_TOO_LARGE') {
              showPhotoError(t(lang, 'errPhotoTooLarge'));
            } else {
              showPhotoError(t(lang, 'errPhotoDecode'));
            }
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
    form.appendChild(sec2);

    /* ----- Section 3: Service Address ----- */
    const sec3 = el('section', { class: 'km-card p-5 sm:p-6' }, [
      el('h2', { class: 'text-xl font-semibold mb-4' }, [t(lang, 'section3Title')]),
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
        enterkeyhint: 'next',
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

    // city with soft outside-Vaniyambadi note
    {
      const shell = createFieldShell('city', t(lang, 'cityLabel'), true);
      const cityInput = el('input', {
        id: 'input-city',
        type: 'text',
        class: 'km-input',
        autocomplete: 'address-level2',
        enterkeyhint: 'next',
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
        if (isCityOutsideServiceArea(cityInput.value)) {
          softNote.classList.remove('hidden');
        } else {
          softNote.classList.add('hidden');
        }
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

    // Interactive Location Picker (optional pin + explicit tap geolocation)
    {
      const pickerCard = el(
        'div',
        {
          class: 'mt-4 p-4 rounded-2xl',
          style: 'background-color: var(--bg-surface-subtle); border: 1px solid var(--border-color);',
        }
      );

      const pickerTitle = el('p', { class: 'font-semibold text-base' }, [t(lang, 'pickerHeading')]);
      const pickerHint = el('p', { class: 'text-sm mt-1', style: 'color: var(--text-secondary);' }, [
        t(lang, 'pickerHint'),
      ]);

      const locateBtn = el(
        'button',
        { type: 'button', class: 'km-btn km-btn-secondary w-full sm:w-auto', style: 'min-height: 48px;' },
        [iconLocate(18), el('span', {}, [t(lang, 'pickerUseLocationBtn')])]
      );
      const clearPinBtn = el(
        'button',
        {
          type: 'button',
          class: `km-btn km-btn-secondary w-full sm:w-auto ${draft.lat !== null && draft.lng !== null ? '' : 'hidden'}`,
          style: 'min-height: 48px;',
        },
        [iconClose(16), el('span', {}, [t(lang, 'pickerClearPinBtn')])]
      );

      const pickerCanvas = el('div', {
        class: 'km-picker-canvas km-skeleton mt-3 flex items-center justify-center p-4 text-center',
      }, [
        el('p', { class: 'text-sm font-medium', style: 'color: var(--text-secondary);' }, [
          t(lang, 'mapLoading'),
        ]),
      ]);
      const pickerDebugSlot = el('div');

      const pinCoordsText = el('p', {
        class: `text-sm font-medium mt-2 tabular-nums ${draft.lat !== null && draft.lng !== null ? '' : 'hidden'}`,
        style: 'color: var(--success-text);',
      }, [
        draft.lat !== null && draft.lng !== null
          ? t(lang, 'pickerPickedNote', { lat: draft.lat, lng: draft.lng })
          : '',
      ]);

      const pickerWarnNote = el('div', {
        class: 'km-soft-note hidden',
        role: 'note',
      });

      const pickerErrNote = el('div', {
        class: 'km-error-msg hidden',
        role: 'alert',
      });

      const showGeoStatus = (msg: string | null) => {
        pickerErrNote.replaceChildren();
        if (msg) {
          pickerErrNote.appendChild(iconAlertTriangle(16));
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
          pinCoordsText.textContent = t(lang, 'pickerPickedNote', {
            lat: res.lat,
            lng: res.lng,
          });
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
          pickerWarnNote.textContent = t(lang, 'pickerOutsideNote', {
            km: CONFIG.SERVICE_AREA_RADIUS_KM,
          });
          pickerWarnNote.classList.remove('hidden');
        } else {
          pickerWarnNote.classList.add('hidden');
        }

        saveDraft(draft);
        updateProgressRail();
      };

      const hasMapsKey = Boolean(getConfiguredMapsKey());
      let pickerMounted = false;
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
        if (!pickerMounted) {
          await mountPickerMap();
        }
        locateBtn.disabled = true;
        const labelSpan = locateBtn.querySelector('span');
        if (labelSpan) labelSpan.textContent = t(lang, 'pickerLocating');
        const outcome = pickerController
          ? await pickerController.locateMe()
          : await directGeolocateFallback();
        locateBtn.disabled = false;
        if (labelSpan) labelSpan.textContent = t(lang, 'pickerUseLocationBtn');

        if (outcome === 'denied') {
          showGeoStatus(t(lang, 'pickerGeoDenied'));
        } else if (outcome === 'timeout') {
          showGeoStatus(t(lang, 'pickerGeoTimeout'));
        } else if (outcome === 'unsupported') {
          showGeoStatus(t(lang, 'pickerGeoUnsupported'));
        }
      });

      clearPinBtn.addEventListener('click', () => {
        showGeoStatus(null);
        if (pickerController) {
          pickerController.clearPin();
        } else {
          syncPickerUi({ lat: null, lng: null, mapsLink: '', outsideArea: false }, true);
        }
      });

      pickerCard.appendChild(pickerTitle);
      pickerCard.appendChild(pickerHint);

      if (CONFIG.MAP_SEARCH_ENABLED && hasMapsKey) {
        const searchInput = el('input', {
          type: 'search',
          class: 'km-input mt-3',
          placeholder: t(lang, 'pickerSearchPlaceholder'),
          'aria-label': t(lang, 'pickerSearchPlaceholder'),
        });
        searchInput.addEventListener('input', () => {
          if (pickerController?.searchPlace) {
            void pickerController.searchPlace(searchInput.value);
          }
        });
        pickerCard.appendChild(searchInput);
      }

      pickerCard.appendChild(
        el('div', { class: 'flex flex-col sm:flex-row flex-wrap gap-2.5 mt-3' }, [
          locateBtn,
          clearPinBtn,
        ])
      );
      pickerCard.appendChild(pickerCanvas);
      pickerCard.appendChild(pickerDebugSlot);
      pickerCard.appendChild(pinCoordsText);
      pickerCard.appendChild(pickerWarnNote);
      pickerCard.appendChild(pickerErrNote);

      sec3.appendChild(pickerCard);

      if (!hasMapsKey) {
        void mountPickerMap();
      } else if (typeof IntersectionObserver === 'function') {
        pickerObserver = new IntersectionObserver(
          (entries) => {
            if (entries.some((e) => e.isIntersecting)) {
              pickerObserver?.disconnect();
              void mountPickerMap();
            }
          },
          { rootMargin: '240px 0px' }
        );
        pickerObserver.observe(pickerCard);
      } else {
        void mountPickerMap();
      }
    }
    form.appendChild(sec3);

    /* ----- Section 4: Preferred Appointment ----- */
    const sec4 = el('section', { class: 'km-card p-5 sm:p-6' }, [
      el('h2', { class: 'text-xl font-semibold mb-4' }, [t(lang, 'section4Title')]),
    ]);

    // date
    {
      const shell = createFieldShell(
        'date',
        t(lang, 'dateLabel'),
        true,
        t(lang, 'dateHint', { days: CONFIG.MAX_DAYS_AHEAD })
      );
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

    // slot radio cards
    {
      const slotFieldset = el('fieldset', { class: 'km-field border-0 p-0 m-0 mb-5' });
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
        const card = el('label', { class: 'km-radio-card justify-between' }, [
          el('div', { class: 'flex items-center gap-3' }, [
            radio,
            el('span', { class: 'font-semibold' }, [t(lang, slotLabels[slotCfg.id]) as string]),
          ]),
          el('span', { class: 'text-sm tabular-nums', style: 'color: var(--text-secondary);' }, [
            lang === 'ta' ? slotCfg.hoursTa : slotCfg.hoursEn,
          ]),
        ]);
        slotGrid.appendChild(card);
      });

      slotFieldset.appendChild(slotGrid);
      slotFieldset.appendChild(slotErrEl);
      sec4.appendChild(slotFieldset);
    }

    // notes
    {
      const shell = createFieldShell('notes', t(lang, 'notesLabel'), false);
      const notesTextarea = el('textarea', {
        id: 'input-notes',
        class: 'km-textarea',
        style: 'min-height: 88px;',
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
    form.appendChild(sec4);

    /* ----- Section 5: Consent & Submit ----- */
    const sec5 = el('section', { class: 'km-card p-5 sm:p-6' }, [
      el('h2', { class: 'text-xl font-semibold mb-4' }, [t(lang, 'section5Title')]),
    ]);

    // Short privacy notice directly above consent checkbox
    const privacyNotice = el(
      'div',
      {
        class: 'p-4 rounded-xl mb-4 text-sm',
        style: 'background-color: var(--bg-surface-subtle); border: 1px solid var(--border-color); color: var(--text-secondary);',
      },
      [
        el('p', { class: 'font-semibold mb-1', style: 'color: var(--text-primary);' }, [
          t(lang, 'privacySummaryTitle'),
        ]),
        el('p', {}, [
          t(lang, 'privacySummaryBody', {
            photoDays: CONFIG.RETENTION_PHOTO_DAYS,
            dataDays: CONFIG.RETENTION_DATA_DAYS,
          }),
        ]),
        el('p', { class: 'mt-2 flex flex-wrap gap-4' }, [
          el('a', { href: '#/privacy', class: 'underline font-medium', style: 'color: var(--text-primary);' }, [
            t(lang, 'footerPrivacy'),
          ]),
          el('a', { href: '#/terms', class: 'underline font-medium', style: 'color: var(--text-primary);' }, [
            t(lang, 'footerTerms'),
          ]),
        ]),
      ]
    );
    sec5.appendChild(privacyNotice);

    // Consent checkbox
    {
      const shell = createFieldShell('consent', t(lang, 'consentText').slice(0, 0), true);
      // Replace generic empty label with clean consent label row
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

      const consentRow = el('label', { class: 'km-checkbox-row', for: 'input-consent' }, [
        consentCheckbox,
        el('span', { class: 'text-sm sm:text-base' }, [
          `${t(lang, 'consentText')} `,
          el('span', { class: 'km-req-tag' }, [`(${t(lang, 'requiredTag')})`]),
        ]),
      ]);
      shell.wrapper.appendChild(consentRow);
      shell.wrapper.appendChild(shell.errorEl);
      sec5.appendChild(shell.wrapper);
    }

    // Optional Turnstile widget (only when TURNSTILE_SITE_KEY is configured)
    if (CONFIG.TURNSTILE_SITE_KEY.trim() !== '') {
      const tsContainer = el('div', { id: 'km-turnstile-box', class: 'mb-4' });
      sec5.appendChild(tsContainer);
      const tsWindow = window as Window & {
        turnstile?: {
          render: (container: HTMLElement, opts: Record<string, unknown>) => void;
        };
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
      if (tsWindow.turnstile) {
        mountTurnstile();
      } else {
        const script = document.createElement('script');
        script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
        script.async = true;
        script.defer = true;
        script.onload = mountTurnstile;
        document.head.appendChild(script);
      }
    }

    // In-flight sending status notice
    const sendingNote = el(
      'div',
      {
        id: 'km-sending-note',
        class: 'hidden mb-4 p-3 rounded-xl text-sm font-medium',
        role: 'status',
        'aria-live': 'polite',
        style: 'background-color: var(--bg-surface-subtle); border: 1px solid var(--border-color);',
      },
      [t(lang, 'sendingOverlayMsg')]
    );
    sec5.appendChild(sendingNote);

    // Sticky mobile BOOK SERVICE bar
    const submitBtn = el(
      'button',
      {
        type: 'submit',
        id: 'km-submit-btn',
        class: 'km-btn km-btn-primary w-full',
        disabled: !state.isOnline,
      },
      [t(lang, 'bookServiceBtn')]
    );

    const stickyBookBar = el('div', { class: 'km-sticky-book-bar' }, [
      el('div', { class: 'km-container-form p-0' }, [submitBtn]),
    ]);
    sec5.appendChild(stickyBookBar);
    form.appendChild(sec5);

    // Hide sticky bottom bar when virtual keyboard opens on mobile so it never covers fields
    const updateKeyboardVisibility = () => {
      const vv = window.visualViewport;
      const isNarrow = window.innerWidth < 640;
      if (isNarrow && vv && window.innerHeight - vv.height > 140) {
        stickyBookBar.style.position = 'static';
        stickyBookBar.style.padding = '0';
        stickyBookBar.style.background = 'transparent';
        stickyBookBar.style.borderTop = 'none';
      } else {
        stickyBookBar.style.position = '';
        stickyBookBar.style.padding = '';
        stickyBookBar.style.background = '';
        stickyBookBar.style.borderTop = '';
      }
    };
    const onFocusIn = (ev: FocusEvent) => {
      if (
        window.innerWidth < 640 &&
        (ev.target instanceof HTMLInputElement || ev.target instanceof HTMLTextAreaElement) &&
        ev.target.type !== 'radio' &&
        ev.target.type !== 'checkbox'
      ) {
        stickyBookBar.style.position = 'static';
        stickyBookBar.style.padding = '0';
        stickyBookBar.style.background = 'transparent';
        stickyBookBar.style.borderTop = 'none';
      }
    };
    const onFocusOut = () => {
      setTimeout(updateKeyboardVisibility, 120);
    };
    window.visualViewport?.addEventListener('resize', updateKeyboardVisibility);
    form.addEventListener('focusin', onFocusIn);
    form.addEventListener('focusout', onFocusOut);

    activeRouteCleanup = () => {
      window.visualViewport?.removeEventListener('resize', updateKeyboardVisibility);
      form.removeEventListener('focusin', onFocusIn);
      form.removeEventListener('focusout', onFocusOut);
      if (pickerObserver) pickerObserver.disconnect();
      if (pickerController) pickerController.dispose();
      photos.forEach((p) => URL.revokeObjectURL(p.previewUrl));
    };

    function renderApiBanner(): void {
      apiBannerSlot.replaceChildren();
      if (!apiBannerState) return;

      const box = el('div', {
        class: 'mb-5 p-4 rounded-xl flex flex-col gap-3',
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
          iconAlertTriangle(20),
          el('span', {}, [t(lang, msgKey)]),
        ])
      );

      const actions = el('div', { class: 'flex flex-wrap gap-2' });
      if (apiBannerState.kind === 'busy' || apiBannerState.kind === 'error') {
        const retryBtn = el('button', { type: 'button', class: 'km-btn km-btn-primary' }, [
          t(lang, 'retryBtn'),
        ]);
        retryBtn.addEventListener('click', () => {
          void handleSubmit();
        });
        actions.appendChild(retryBtn);
      }

      if (apiBannerState.kind === 'closed' || apiBannerState.kind === 'error') {
        actions.appendChild(
          el('a', { href: buildCallHref(), class: 'km-btn km-btn-secondary' }, [
            iconPhone(18),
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
            [iconWhatsApp(18), el('span', {}, [t(lang, 'whatsappLabel')])]
          )
        );
      }

      box.appendChild(actions);
      apiBannerSlot.appendChild(box);
      box.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }

    function setSubmittingUi(submitting: boolean): void {
      state.isSubmitting = submitting;
      formState = submitting ? 'submitting' : formState === 'success' ? 'success' : 'editing';
      submitBtn.disabled = submitting || !state.isOnline;
      submitBtn.replaceChildren();
      if (submitting) {
        submitBtn.appendChild(el('span', { class: 'km-spinner fx-ring-3d', 'aria-hidden': 'true' }));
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

      // Run full validation
      const found = validateAll(draft, consent);
      ORDERED_FIELDS.forEach((f) => setFieldError(f, found[f] || null));
      renderErrorSummary();

      const firstBad = ORDERED_FIELDS.find((f) => Boolean(found[f]));
      if (firstBad) {
        formState = 'error';
        const node = fieldInputNodes[firstBad];
        if (node) {
          node.focus();
          node.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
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
            if (f === 'turnstile') {
              showToast(t(lang, 'errTurnstile'));
            } else if ((ORDERED_FIELDS as readonly string[]).includes(f)) {
              setFieldError(f as BookingFieldId, key);
            }
          });
          renderErrorSummary();
          const focusTarget = serverFields.find((f) => fieldInputNodes[f as BookingFieldId]);
          if (focusTarget) {
            fieldInputNodes[focusTarget as BookingFieldId]?.focus();
          }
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

    form.addEventListener('input', () => {
      if (formState === 'idle') formState = 'editing';
      updateProgressRail();
    });
    form.addEventListener('change', () => {
      if (formState === 'idle') formState = 'editing';
      updateProgressRail();
    });
    updateProgressRail();

    form.addEventListener('submit', (e) => {
      e.preventDefault();
      void handleSubmit();
    });

    container.appendChild(lockedChip);
    container.appendChild(heading);
    container.appendChild(subtitle);
    container.appendChild(progressRail);
    container.appendChild(errorSummary);
    container.appendChild(apiBannerSlot);
    container.appendChild(form);
    main.appendChild(container);
  }

  function renderDone(main: HTMLElement): void {
    const saved = loadLastBooking();
    if (!saved) {
      navigate('#/');
      return;
    }

    const lang = state.lang;
    const svc = getServiceById(saved.service);
    const serviceDisplay = svc ? svc.name[lang] : saved.service;

    const copyBtn = el(
      'button',
      { type: 'button', class: 'km-btn km-btn-secondary', style: 'min-height: 44px; padding: 8px 16px;' },
      [iconCopy(18), el('span', {}, [t(lang, 'doneCopyBtn')])]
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
      [iconWhatsApp(20), el('span', {}, [t(lang, 'doneWhatsappBtn')])]
    );

    const callBtn = el('a', { href: buildCallHref(), class: 'km-btn km-btn-secondary w-full' }, [
      iconPhone(18),
      el('span', {}, [`${t(lang, 'callLabel')}: ${CONFIG.CALL_NUMBER}`]),
    ]);

    const stepsList = el('ol', { class: 'space-y-2.5 list-none p-0 m-0 mt-3 text-base' }, [
      el('li', {}, [t(lang, 'step1Title')]),
      el('li', {}, [t(lang, 'step2Title')]),
      el('li', {}, [t(lang, 'step3Title')]),
      el('li', {}, [t(lang, 'step4Title')]),
    ]);

    const formattedTime = (() => {
      try {
        return formatDisplayDate(saved.time.slice(0, 10), lang);
      } catch {
        return '';
      }
    })();

    const container = el('div', { class: 'km-container-form pt-8 pb-12 flex flex-col gap-5' }, [
      el('section', { class: 'km-card fx-ticket p-6 sm:p-8', 'data-fx-booking-id': saved.bookingId }, [
        el('div', { class: 'flex flex-wrap items-center justify-between gap-2 mb-3' }, [
          el('div', { class: 'flex items-center gap-2', style: 'color: var(--success-text);' }, [
            iconCheckCircle(24),
            el('span', { class: 'font-semibold text-sm' }, [formattedTime]),
          ]),
          el('span', { class: 'fx-stamp' }, [t(lang, 'doneStampLabel')]),
        ]),
        el('h1', { id: 'page-heading', tabindex: '-1', class: 'text-2xl sm:text-3xl font-semibold' }, [
          t(lang, 'doneHeading'),
        ]),
        el('p', { class: 'mt-3 text-base', style: 'color: var(--text-secondary);' }, [
          t(lang, 'doneMessage'),
        ]),
        el(
          'div',
          {
            class: 'mt-5 p-4 rounded-xl',
            style: 'background-color: var(--bg-surface-subtle); border: 1px solid var(--border-color);',
          },
          [
            el('p', { class: 'text-xs font-medium', style: 'color: var(--text-secondary);' }, [
              t(lang, 'doneRefLabel'),
            ]),
            el('div', { class: 'flex flex-wrap items-center justify-between gap-3 mt-1' }, [
              el('p', { class: 'text-2xl sm:text-3xl font-bold tabular-nums' }, [saved.bookingId]),
              copyBtn,
            ]),
            el('p', { class: 'text-sm mt-2', style: 'color: var(--text-secondary);' }, [
              t(lang, 'doneKeepNote'),
            ]),
          ]
        ),
        el('div', { class: 'mt-4 text-base' }, [
          el('span', { style: 'color: var(--text-secondary);' }, [`${t(lang, 'doneServiceLabel')}: `]),
          el('span', { class: 'font-semibold' }, [serviceDisplay]),
        ]),
        el('p', { class: 'mt-4 text-sm p-3 rounded-xl', style: 'background-color: var(--warn-bg); color: var(--warn-text); border: 1px solid var(--warn-border);' }, [
          t(lang, 'doneRequestNote'),
        ]),
        el('div', { class: 'mt-6 flex flex-col gap-3' }, [waBtn, callBtn]),
      ]),

      el('section', { class: 'km-card p-6' }, [
        el('h2', { class: 'text-xl font-semibold' }, [t(lang, 'doneNextHeading')]),
        stepsList,
      ]),

      el('div', { class: 'text-center' }, [
        el('a', { href: '#/', class: 'km-btn km-btn-secondary w-full sm:w-auto' }, [
          t(lang, 'doneBookAnotherBtn'),
        ]),
      ]),
    ]);

    main.appendChild(container);
  }

  function renderLegal(main: HTMLElement, page: 'privacy' | 'terms'): void {
    const lang = state.lang;
    const isPrivacy = page === 'privacy';
    const title = t(lang, isPrivacy ? 'privacyTitle' : 'termsTitle');
    const intro = t(lang, isPrivacy ? 'privacyIntro' : 'termsIntro');
    const sections = t(lang, isPrivacy ? 'privacySections' : 'termsSections') as readonly {
      heading: string;
      body: string;
    }[];

    const container = el('div', { class: 'km-container pt-8 pb-12 max-w-3xl' });

    if (CONFIG.SHOW_DRAFT_LEGAL_BANNER) {
      container.appendChild(
        el(
          'div',
          {
            class: 'mb-5 p-4 rounded-xl text-sm font-semibold',
            role: 'note',
            style: 'background-color: var(--warn-bg); color: var(--warn-text); border: 1px solid var(--warn-border);',
          },
          [t(lang, 'draftBanner')]
        )
      );
    }

    const card = el('article', { class: 'km-card p-6 sm:p-8 flex flex-col gap-5' }, [
      el('div', {}, [
        el('a', { href: '#/', class: 'underline text-sm font-medium', style: 'color: var(--text-secondary);' }, [
          t(lang, 'backHome'),
        ]),
        el('h1', { id: 'page-heading', tabindex: '-1', class: 'text-2xl sm:text-3xl font-semibold mt-3' }, [
          title,
        ]),
        el('p', { class: 'mt-2 text-base', style: 'color: var(--text-secondary);' }, [intro]),
      ]),
    ]);

    sections.forEach((sec) => {
      const renderedBody = sec.body
        .replaceAll('{photoDays}', String(CONFIG.RETENTION_PHOTO_DAYS))
        .replaceAll('{dataDays}', String(CONFIG.RETENTION_DATA_DAYS))
        .replaceAll('{grievanceName}', lang === 'ta' ? CONFIG.GRIEVANCE.nameTa : CONFIG.GRIEVANCE.nameEn)
        .replaceAll('{grievanceContact}', lang === 'ta' ? CONFIG.GRIEVANCE.contactTa : CONFIG.GRIEVANCE.contactEn);

      card.appendChild(
        el('section', { class: 'pt-4 border-t', style: 'border-color: var(--border-color);' }, [
          el('h2', { class: 'text-lg font-semibold' }, [sec.heading]),
          el('p', { class: 'mt-1.5 text-base', style: 'color: var(--text-secondary);' }, [renderedBody]),
        ])
      );
    });

    container.appendChild(card);
    main.appendChild(container);
  }

  function buildContactSection(): HTMLElement {
    const lang = state.lang;

    const headingWrap = el('div', { class: 'km-section-divider-title' }, [
      el('h2', { class: 'text-2xl sm:text-3xl font-semibold text-center' }, [
        t(lang, 'contactTitle'),
      ]),
    ]);

    const cards = el('div', { class: 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5 items-stretch' }, [
      el('article', { class: 'km-card km-interactive-card km-contact-card' }, [
        el('div', { class: 'flex items-center gap-3' }, [
          el('div', { style: 'color: var(--text-primary);' }, [iconHeadset(32)]),
          el('h3', { class: 'text-lg sm:text-xl font-semibold' }, [t(lang, 'contactSupportTitle')]),
        ]),
        el('p', { class: 'text-sm sm:text-base', style: 'color: var(--text-secondary);' }, [
          t(lang, 'contactSupportDesc'),
        ]),
        el('div', { class: 'mt-auto pt-1' }, [
          el(
            'a',
            { href: buildCallHref(), class: 'km-btn km-btn-primary w-full sm:w-auto', style: 'min-height: 44px; padding: 9px 18px;' },
            [iconPhone(17), el('span', {}, [t(lang, 'contactCallBtn')])]
          ),
        ]),
      ]),
      el('article', { class: 'km-card km-interactive-card km-contact-card' }, [
        el('div', { class: 'flex items-center gap-3' }, [
          el('div', { style: 'color: var(--text-primary);' }, [iconMail(32)]),
          el('h3', { class: 'text-lg sm:text-xl font-semibold' }, [t(lang, 'contactEmailTitle')]),
        ]),
        el('p', { class: 'text-sm sm:text-base', style: 'color: var(--text-secondary);' }, [
          t(lang, 'contactEmailDesc'),
        ]),
        el('div', { class: 'mt-auto pt-1' }, [
          el(
            'a',
            {
              href: `mailto:${CONFIG.SUPPORT_EMAIL}`,
              class: 'km-btn km-btn-primary w-full sm:w-auto',
              style: 'min-height: 44px; padding: 9px 18px;',
            },
            [el('span', {}, [t(lang, 'contactEmailBtn')])]
          ),
        ]),
      ]),
      el('article', { class: 'km-card km-interactive-card km-contact-card sm:col-span-2 lg:col-span-1' }, [
        el('div', { class: 'flex items-center gap-3' }, [
          el('div', { style: 'color: var(--text-primary);' }, [iconWhatsApp(30)]),
          el('h3', { class: 'text-lg sm:text-xl font-semibold' }, [t(lang, 'contactWaTitle')]),
        ]),
        el('p', { class: 'text-sm sm:text-base', style: 'color: var(--text-secondary);' }, [
          t(lang, 'contactWaDesc'),
        ]),
        el('div', { class: 'mt-auto pt-1' }, [
          el(
            'a',
            {
              href: buildWhatsAppHref(),
              target: '_blank',
              rel: 'noopener noreferrer',
              referrerpolicy: 'no-referrer',
              class: 'km-btn km-btn-primary w-full sm:w-auto',
              style: 'min-height: 44px; padding: 9px 18px;',
            },
            [iconWhatsApp(17), el('span', {}, [t(lang, 'contactWaBtn')])]
          ),
        ]),
      ]),
    ]);

    return el(
      'section',
      { id: 'contact-section', class: 'km-contact-band km-scroll-section fx-below-fold' },
      [el('div', { class: 'km-container' }, [headingWrap, cards])]
    );
  }

  function buildAboutSection(): HTMLElement {
    const lang = state.lang;

    const headingWrap = el('div', { class: 'km-section-divider-title' }, [
      el('h2', { class: 'text-2xl sm:text-3xl font-semibold text-center' }, [
        t(lang, 'aboutTitle'),
      ]),
    ]);

    const whyBullets = (
      ['aboutWhy1', 'aboutWhy2', 'aboutWhy3', 'aboutWhy4'] as const
    ).map((k) => el('li', {}, [t(lang, k) as string]));

    const cards = el('div', { class: 'grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5 items-stretch' }, [
      el('article', { class: 'km-card km-info-card' }, [
        el('div', { class: 'km-info-icon-col' }, [createLogoImg(44)]),
        el('div', { class: 'flex flex-col gap-2' }, [
          el('h3', { class: 'text-lg sm:text-xl font-semibold' }, [t(lang, 'aboutWhyTitle')]),
          el('ul', { class: 'list-disc pl-5 space-y-1.5 text-sm sm:text-base', style: 'color: var(--text-secondary);' }, whyBullets),
          el('p', { class: 'text-sm mt-1', style: 'color: var(--text-secondary);' }, [
            t(lang, 'aboutServingNote'),
          ]),
        ]),
      ]),
      el('article', { class: 'km-card km-info-card' }, [
        el('div', { class: 'km-info-icon-col' }, [iconDocumentSeal(42)]),
        el('div', { class: 'flex flex-col gap-2.5' }, [
          el('h3', { class: 'text-lg sm:text-xl font-semibold' }, [t(lang, 'aboutLegalTitle')]),
          el('ul', { class: 'list-disc pl-5 space-y-2 text-sm sm:text-base' }, [
            el('li', {}, [
              el('a', { href: '#/terms', class: 'underline underline-offset-4 font-medium', style: 'color: var(--text-primary);' }, [
                t(lang, 'footerTerms'),
              ]),
            ]),
            el('li', {}, [
              el('a', { href: '#/privacy', class: 'underline underline-offset-4 font-medium', style: 'color: var(--text-primary);' }, [
                t(lang, 'footerPrivacy'),
              ]),
            ]),
            el('li', { style: 'color: var(--text-secondary);' }, [t(lang, 'aboutPolicyBooking')]),
          ]),
        ]),
      ]),
    ]);

    return el(
      'section',
      { id: 'about-section', class: 'km-container km-scroll-section py-6 sm:py-8 fx-below-fold' },
      [headingWrap, cards]
    );
  }

  function setupLandingScrollSpy(): (() => void) | null {
    const sections: Array<{ id: string; route: 'home' | 'about' | 'contact' }> = [
      { id: 'home-section', route: 'home' },
      { id: 'about-section', route: 'about' },
      { id: 'contact-section', route: 'contact' },
    ];
    const nodes = sections
      .map((s) => ({ route: s.route, el: document.getElementById(s.id) }))
      .filter((item): item is { route: 'home' | 'about' | 'contact'; el: HTMLElement } => Boolean(item.el));
    if (nodes.length === 0) return null;

    let rafId = 0;
    const updateActiveFromScroll = () => {
      rafId = 0;
      const scrollBottom = window.scrollY + window.innerHeight;
      const docHeight = document.documentElement.scrollHeight;
      if (scrollBottom >= docHeight - 60) {
        setActiveNavRoute('contact');
        return;
      }
      const anchorY = 160;
      let current: 'home' | 'about' | 'contact' = 'home';
      for (const item of nodes) {
        const rect = item.el.getBoundingClientRect();
        if (rect.top <= anchorY) {
          current = item.route;
        }
      }
      setActiveNavRoute(current);
    };

    const onScroll = () => {
      if (!rafId) {
        rafId = window.requestAnimationFrame(updateActiveFromScroll);
      }
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }

  function render(isRouteTransition = false): void {
    if (activeRouteCleanup) {
      activeRouteCleanup();
      activeRouteCleanup = null;
    }

    const route = parseRoute();
    const rawHash = window.location.hash || '#/';
    if (route.name === 'home' && rawHash !== '#/' && rawHash !== '#' && rawHash !== '') {
      // Unknown route or unknown service redirects to home
      window.location.replace('#/');
      return;
    }

    document.documentElement.setAttribute('lang', state.lang);

    const isLandingPage =
      route.name === 'home' || route.name === 'about' || route.name === 'contact';
    const wasLandingPage =
      lastRenderedRoute === 'home' || lastRenderedRoute === 'about' || lastRenderedRoute === 'contact';

    const skip = el('a', { href: '#main-content', class: 'skip-link' }, [t(state.lang, 'skipToContent')]);
    const header = renderHeader(route.name);
    const banners = renderBanners();
    const main = el('main', {
      id: 'main-content',
      tabindex: '-1',
      class:
        isRouteTransition && !(isLandingPage && wasLandingPage) && lastRenderedRoute !== route.name
          ? 'fx-route-enter'
          : '',
    });

    if (isLandingPage) {
      renderHome(main);
    } else if (route.name === 'book') {
      renderBookingForm(main, route.service);
    } else if (route.name === 'done') {
      renderDone(main);
    } else if (route.name === 'privacy') {
      renderLegal(main, 'privacy');
    } else {
      renderLegal(main, 'terms');
    }

    const footer = renderFooter();

    // E12: Floating WhatsApp button on Home & Confirmation ONLY (never on booking form or legal)
    let floatingWa: HTMLAnchorElement | null = null;
    if (isLandingPage || route.name === 'done') {
      const savedDone = route.name === 'done' ? loadLastBooking() : null;
      const waPrefill = savedDone
        ? t(state.lang, 'doneWhatsappPrefill', { id: savedDone.bookingId })
        : undefined;
      floatingWa = el(
        'a',
        {
          href: buildWhatsAppHref(waPrefill),
          target: '_blank',
          rel: 'noopener noreferrer',
          referrerpolicy: 'no-referrer',
          class: 'fx-wa-float fx-observe-anim',
          'aria-label': t(state.lang, 'waFloatAria'),
        },
        [iconWhatsApp(22), el('span', {}, [t(state.lang, 'whatsappLabel')])]
      );
    }

    const nodesToMount: HTMLElement[] = [skip, header, banners, main, footer];
    if (floatingWa) nodesToMount.push(floatingWa);

    root.replaceChildren(...nodesToMount);
    renderIosSheet();
    renderInstallGuideSheet();
    renderToast();

    const shouldScrollLanding = isRouteTransition || !wasLandingPage;
    lastRenderedRoute = route.name;

    if (isLandingPage) {
      activeRouteCleanup = setupLandingScrollSpy();
      if (shouldScrollLanding) {
        if (route.name === 'about' || route.name === 'contact') {
          requestAnimationFrame(() => {
            scrollToLandingSection(route.name, isRouteTransition ? 'smooth' : 'auto');
          });
        } else if (isRouteTransition) {
          window.scrollTo({ top: 0, behavior: 'auto' });
        }
      }
    } else {
      const pageHeading = document.getElementById('page-heading');
      if (pageHeading && isRouteTransition) {
        pageHeading.focus({ preventScroll: true });
      }
      if (isRouteTransition) {
        window.scrollTo({ top: 0, behavior: 'auto' });
      }
    }

    window.dispatchEvent(new CustomEvent('km:rendered', { detail: { route: route.name } }));
  }

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && state.mobileMenuOpen) {
      state.mobileMenuOpen = false;
      render(false);
    }
  });

  document.addEventListener('click', (e) => {
    if (!state.mobileMenuOpen) return;
    const headerEl = root.querySelector('header.km-header');
    if (headerEl && e.target instanceof Node && !headerEl.contains(e.target)) {
      state.mobileMenuOpen = false;
      render(false);
    }
  });

  window.addEventListener('hashchange', () => {
    state.mobileMenuOpen = false;
    runWithViewTransition(() => render(true));
  });
  render(false);

  return {
    setWaitingSw(sw: ServiceWorker) {
      state.waitingSw = sw;
      render(false);
    },
  };
}
