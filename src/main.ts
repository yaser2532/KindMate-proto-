/**
 * Application bootstrap (`src/main.ts`).
 *
 * Purpose:
 *   Loads core styles, exposes motion feature flags for `public/fx.js`,
 *   attaches Google Maps auth/quota diagnostics listeners, starts the KindMate
 *   SPA controller, and registers the service worker (`./sw.js`).
 */

import './styles.css';
import { CONFIG } from './config';
import { startApp } from './app';

// Expose motion & video flags for progressive public/fx.js runtime
(window as unknown as { __KM_FX_CONFIG?: unknown }).__KM_FX_CONFIG = {
  fxEnabled: CONFIG.FX_ENABLED,
  videoEnabled: CONFIG.FX_VIDEO_ENABLED,
  explainerSrc: CONFIG.FX_EXPLAINER_SRC,
};

// Google Maps Platform Tier 1 auth/quota detection
(window as unknown as { gm_authFailure?: () => void }).gm_authFailure = () => {
  window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
};

const origConsoleError = console.error;
console.error = (...args: unknown[]) => {
  origConsoleError.apply(console, args);
  const msg = args.map((a) => String(a || '')).join(' ');
  if (
    msg.includes('OverQuotaMapError') ||
    msg.includes('OVER_QUERY_LIMIT') ||
    msg.includes('RESOURCE_EXHAUSTED')
  ) {
    window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
  }
};

const root = document.getElementById('app');
if (!root) {
  throw new Error('Root element #app not found');
}

const appController = startApp(root);

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register('./sw.js', { scope: './' })
      .then((reg) => {
        if (reg.waiting) {
          appController.setWaitingSw(reg.waiting);
        }
        reg.addEventListener('updatefound', () => {
          const installing = reg.installing;
          if (!installing) return;
          installing.addEventListener('statechange', () => {
            if (installing.state === 'installed' && navigator.serviceWorker.controller) {
              appController.setWaitingSw(installing);
            }
          });
        });
      })
      .catch(() => {
        // Service worker unavailable in restricted contexts
      });

    let refreshing = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!refreshing) {
        refreshing = true;
        window.location.reload();
      }
    });
  });
}
