/* KindMate Progressive Motion & Video Enhancement Runtime (fx.js)
 * Zero dependencies, wrapped in try/catch. Core booking flow never depends on this file.
 */
(function () {
  'use strict';

  try {
    var FX_KEY = 'kindmate-fx';
    var root = document.documentElement;
    var finePointer =
      window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)').matches;
    var ioAnim = null;
    var ioReveal = null;
    var pointerRaf = 0;
    var pointerIdleTimer = 0;
    var probeDone = false;

    function readConfig() {
      var bodyCfg = window.__KM_FX_CONFIG || {};
      return {
        fxEnabled: bodyCfg.fxEnabled !== false,
        videoEnabled: bodyCfg.videoEnabled === true,
        explainerSrc: typeof bodyCfg.explainerSrc === 'string' ? bodyCfg.explainerSrc : '',
      };
    }

    function getUserPref() {
      try {
        return localStorage.getItem(FX_KEY);
      } catch (e) {
        return null;
      }
    }

    function computeTier() {
      var cfg = readConfig();
      var reducedMotion =
        window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      var pref = getUserPref();
      if (reducedMotion || !cfg.fxEnabled || pref === 'reduced') {
        return 'off';
      }

      var nav = navigator;
      var conn = nav.connection || nav.mozConnection || nav.webkitConnection;
      if (conn) {
        if (conn.saveData === true) return 'lite';
        if (
          conn.effectiveType === '2g' ||
          conn.effectiveType === '3g' ||
          conn.effectiveType === 'slow-2g'
        ) {
          return 'lite';
        }
      }

      if (typeof nav.deviceMemory === 'number' && nav.deviceMemory <= 2) return 'lite';
      if (typeof nav.hardwareConcurrency === 'number' && nav.hardwareConcurrency <= 4) {
        return 'lite';
      }
      if (window.innerHeight < 480) return 'lite';
      return 'full';
    }

    function setTier(tier) {
      root.setAttribute('data-fx', tier);
      if (tier !== 'full') {
        root.classList.remove('fx-active');
      }
    }

    setTier(computeTier());

    // Frame probe: once during idle on full tier, downgrade to lite if avg > 24ms over 30 frames
    function scheduleFrameProbe() {
      if (probeDone || root.getAttribute('data-fx') !== 'full') return;
      probeDone = true;
      var startProbe = function () {
        if (root.getAttribute('data-fx') !== 'full' || document.hidden) return;
        var count = 0;
        var start = performance.now();
        function tick(now) {
          count += 1;
          if (count < 30) {
            requestAnimationFrame(tick);
            return;
          }
          var avg = (now - start) / 30;
          if (avg > 24 && getUserPref() !== 'on') {
            setTier('lite');
          }
        }
        requestAnimationFrame(tick);
      };

      if (typeof window.requestIdleCallback === 'function') {
        window.requestIdleCallback(startProbe, { timeout: 2500 });
      } else {
        setTimeout(startProbe, 700);
      }
    }

    // Pause animations when tab hidden
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) {
        root.classList.add('fx-doc-hidden');
        document.querySelectorAll('video.fx-auto-vid').forEach(function (v) {
          try { v.pause(); } catch (e) {}
        });
      } else {
        root.classList.remove('fx-doc-hidden');
        if (root.getAttribute('data-fx') === 'full') {
          document.querySelectorAll('video.fx-auto-vid[data-inview="1"]').forEach(function (v) {
            tryPlay(v);
          });
        }
      }
    });

    function tryPlay(videoEl) {
      if (!videoEl || typeof videoEl.play !== 'function') return;
      try {
        var p = videoEl.play();
        if (p && typeof p.catch === 'function') {
          p.catch(function () {
            // Low Power Mode or autoplay policy blocked: keep poster cleanly
            videoEl.classList.add('hidden');
          });
        }
      } catch (e) {}
    }

    // Single IntersectionObserver for off-screen animation pausing & video playback
    function setupObservers() {
      if (ioAnim) ioAnim.disconnect();
      if (ioReveal) ioReveal.disconnect();
      if (typeof IntersectionObserver !== 'function') return;

      var supportsViewTimeline =
        typeof CSS !== 'undefined' &&
        typeof CSS.supports === 'function' &&
        CSS.supports('animation-timeline', 'view()');

      if (!supportsViewTimeline) {
        root.classList.add('fx-has-io');
        ioReveal = new IntersectionObserver(
          function (entries) {
            entries.forEach(function (entry) {
              if (entry.isIntersecting) {
                entry.target.classList.add('fx-in');
                ioReveal.unobserve(entry.target);
              }
            });
          },
          { threshold: 0.12 }
        );
        document.querySelectorAll('.fx-reveal, .fx-iso-tile').forEach(function (el) {
          ioReveal.observe(el);
        });
      } else {
        // Still observe isometric tiles for staggered translateZ rise
        ioReveal = new IntersectionObserver(
          function (entries) {
            entries.forEach(function (entry) {
              if (entry.isIntersecting) {
                entry.target.classList.add('fx-in');
                ioReveal.unobserve(entry.target);
              }
            });
          },
          { threshold: 0.2 }
        );
        document.querySelectorAll('.fx-iso-tile').forEach(function (el) {
          ioReveal.observe(el);
        });
      }

      ioAnim = new IntersectionObserver(
        function (entries) {
          entries.forEach(function (entry) {
            var target = entry.target;
            if (entry.isIntersecting) {
              target.classList.remove('fx-offscreen');
              if (target.tagName === 'VIDEO') {
                target.setAttribute('data-inview', '1');
                if (root.getAttribute('data-fx') === 'full' && !document.hidden) {
                  tryPlay(target);
                }
              }
            } else {
              target.classList.add('fx-offscreen');
              if (target.tagName === 'VIDEO') {
                target.setAttribute('data-inview', '0');
                try { target.pause(); } catch (e) {}
              }
            }
          });
        },
        { rootMargin: '60px 0px' }
      );

      document.querySelectorAll('.fx-observe-anim, video.fx-auto-vid').forEach(function (el) {
        ioAnim.observe(el);
      });
    }

    // Idle-stopping single rAF loop for desktop fine-pointer parallax, tilt & spotlight
    function setupPointerEffects() {
      if (!finePointer) return;
      var pending = null;

      function clearIdle() {
        clearTimeout(pointerIdleTimer);
        pointerIdleTimer = setTimeout(function () {
          root.classList.remove('fx-active');
        }, 160);
      }

      function commitFrame() {
        pointerRaf = 0;
        if (!pending || root.getAttribute('data-fx') !== 'full') return;
        var data = pending;
        pending = null;
        root.classList.add('fx-active');

        var hero = data.hero;
        if (hero) {
          var rect = hero.getBoundingClientRect();
          var nx = (data.x - rect.left) / Math.max(1, rect.width) - 0.5;
          var ny = (data.y - rect.top) / Math.max(1, rect.height) - 0.5;
          hero.style.setProperty('--fx-px', (nx * 20).toFixed(1) + 'px');
          hero.style.setProperty('--fx-py', (ny * 16).toFixed(1) + 'px');
          hero.style.setProperty('--fx-x', (data.x - rect.left).toFixed(0) + 'px');
          hero.style.setProperty('--fx-y', (data.y - rect.top).toFixed(0) + 'px');
        }

        var card = data.card;
        if (card) {
          var cr = card.getBoundingClientRect();
          var rx = (((data.y - cr.top) / Math.max(1, cr.height) - 0.5) * -14).toFixed(2);
          var ry = (((data.x - cr.left) / Math.max(1, cr.width) - 0.5) * 14).toFixed(2);
          card.style.setProperty('--fx-rx', rx + 'deg');
          card.style.setProperty('--fx-ry', ry + 'deg');
          card.style.setProperty('--fx-x', (data.x - cr.left).toFixed(0) + 'px');
          card.style.setProperty('--fx-y', (data.y - cr.top).toFixed(0) + 'px');
        }
        clearIdle();
      }

      document.addEventListener(
        'pointermove',
        function (ev) {
          if (ev.pointerType !== 'mouse' || root.getAttribute('data-fx') !== 'full') return;
          var target = ev.target instanceof Element ? ev.target : null;
          if (!target) return;
          var hero = target.closest('.fx-hero-wrap');
          var card = target.closest('.fx-card-3d');
          if (!hero && !card) return;
          pending = { x: ev.clientX, y: ev.clientY, hero: hero, card: card };
          if (!pointerRaf) {
            pointerRaf = requestAnimationFrame(commitFrame);
          }
        },
        { passive: true }
      );

      document.addEventListener(
        'pointerout',
        function (ev) {
          var target = ev.target instanceof Element ? ev.target : null;
          if (!target) return;
          var card = target.closest('.fx-card-3d');
          if (card && !card.contains(ev.relatedTarget)) {
            card.style.removeProperty('--fx-rx');
            card.style.removeProperty('--fx-ry');
          }
        },
        { passive: true }
      );
    }

    // Touch ripple + haptic feedback (full tier, once per primary tap)
    function setupTapFeedback() {
      document.addEventListener(
        'pointerdown',
        function (ev) {
          var target = ev.target instanceof Element ? ev.target : null;
          if (!target) return;

          var tier = root.getAttribute('data-fx');
          var primaryBtn = target.closest('.km-btn-primary');
          if (primaryBtn && !primaryBtn.hasAttribute('disabled') && tier === 'full') {
            if (typeof navigator.vibrate === 'function') {
              try { navigator.vibrate(10); } catch (e) {}
            }
          }

          var card = target.closest('.fx-card-3d');
          if (card && tier !== 'off') {
            var rect = card.getBoundingClientRect();
            var dot = document.createElement('span');
            dot.className = 'fx-ripple-dot';
            dot.setAttribute('aria-hidden', 'true');
            dot.style.left = ev.clientX - rect.left + 'px';
            dot.style.top = ev.clientY - rect.top + 'px';
            card.appendChild(dot);
            setTimeout(function () { dot.remove(); }, 460);
          }
        },
        { passive: true }
      );
    }

    // E7: Single confetti burst (max 24 pieces, removed after 2.5s, once per bookingId)
    function maybeTriggerConfetti() {
      if (root.getAttribute('data-fx') !== 'full') return;
      var ticket = document.querySelector('[data-fx-booking-id]');
      if (!ticket) return;
      var id = ticket.getAttribute('data-fx-booking-id');
      if (!id) return;
      var key = 'km_fx_confetti_' + id;
      try {
        if (sessionStorage.getItem(key) === '1') return;
        sessionStorage.setItem(key, '1');
      } catch (e) {}

      var layer = document.createElement('div');
      layer.className = 'fx-confetti-layer';
      layer.setAttribute('aria-hidden', 'true');
      var colors = ['#D8A575', '#EDC497', '#B2794C', '#613420'];
      for (var i = 0; i < 24; i++) {
        var piece = document.createElement('span');
        piece.className = 'fx-confetti-piece';
        var angle = (Math.PI * 2 * i) / 24 + (i % 3) * 0.14;
        var dist = 80 + ((i * 37) % 140);
        var cx = Math.round(Math.cos(angle) * dist);
        var cy = Math.round(Math.sin(angle) * dist + 140);
        piece.style.backgroundColor = colors[i % colors.length];
        piece.style.setProperty('--fx-cx', cx + 'px');
        piece.style.setProperty('--fx-cy', cy + 'px');
        piece.style.setProperty('--fx-cr', (i * 55) + 'deg');
        layer.appendChild(piece);
      }
      document.body.appendChild(layer);
      setTimeout(function () {
        layer.remove();
      }, 2500);
    }

    // V1 Hero background loop (idle + visible + full tier + FX_VIDEO_ENABLED)
    function initVideoLoaders() {
      var cfg = readConfig();
      if (!cfg.videoEnabled || root.getAttribute('data-fx') !== 'full') return;
      var heroVid = document.querySelector('video.fx-hero-video');
      if (!heroVid || heroVid.getAttribute('data-loaded') === '1') return;

      var loadVid = function () {
        if (root.getAttribute('data-fx') !== 'full' || heroVid.getAttribute('data-loaded') === '1') return;
        var portrait = window.innerWidth < 640;
        var webm = portrait ? heroVid.getAttribute('data-src-portrait-webm') : heroVid.getAttribute('data-src-landscape-webm');
        var mp4 = portrait ? heroVid.getAttribute('data-src-portrait-mp4') : heroVid.getAttribute('data-src-landscape-mp4');
        if (!webm && !mp4) return;
        if (webm) {
          var s1 = document.createElement('source');
          s1.src = webm;
          s1.type = 'video/webm';
          heroVid.appendChild(s1);
        }
        if (mp4) {
          var s2 = document.createElement('source');
          s2.src = mp4;
          s2.type = 'video/mp4';
          heroVid.appendChild(s2);
        }
        heroVid.setAttribute('data-loaded', '1');
        heroVid.load();
        tryPlay(heroVid);
      };

      if (typeof window.requestIdleCallback === 'function') {
        window.requestIdleCallback(loadVid, { timeout: 2000 });
      } else {
        setTimeout(loadVid, 500);
      }
    }

    // Footer toggle synchronization
    function handleToggle(ev) {
      var btn = ev.target instanceof Element ? ev.target.closest('[data-fx-toggle]') : null;
      if (!btn) return;
      var current = root.getAttribute('data-fx');
      var nextPref = current === 'off' ? 'on' : 'reduced';
      try {
        localStorage.setItem(FX_KEY, nextPref);
      } catch (e) {}
      setTier(computeTier());
      setupObservers();
      window.dispatchEvent(new CustomEvent('km:fx-changed', { detail: { tier: root.getAttribute('data-fx') } }));
    }

    document.addEventListener('click', handleToggle);

    function onRendered() {
      setTier(computeTier());
      setupObservers();
      maybeTriggerConfetti();
      initVideoLoaders();
    }

    window.addEventListener('km:rendered', onRendered);
    window.addEventListener('load', scheduleFrameProbe, { once: true });

    setupPointerEffects();
    setupTapFeedback();
    onRendered();
  } catch (err) {
    // Graceful no-op fallback if anything fails
    try {
      document.documentElement.setAttribute('data-fx', 'off');
    } catch (e) {}
  }
})();
