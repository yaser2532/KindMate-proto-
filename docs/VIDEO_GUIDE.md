# KindMate — Video Asset Production & Optimization Guide

This guide explains how to produce, compress, caption, and enable optional motion video loops for KindMate without slowing down budget Android phones on 4G.

---

## 1. Current Configuration Flags (`src/config.ts`)
By default, all video components are **off** so first paint stays instant with inline SVG posters (`./assets/hero-poster.svg` and `./assets/explainer-poster.svg`):

- `FX_ENABLED`: `true` — Enables progressive pseudo-3D depth and motion (`public/fx.css`, `public/fx.js`).
- `FX_VIDEO_ENABLED`: `false` — Set to `true` only after placing compressed hero loop files in `public/assets/`.
- `FX_EXPLAINER_SRC`: `''` — Set to `'./assets/explainer.mp4'` (or `.webm`) to display the 9:16 "Book in 30 seconds" portrait video card on Home.

> **Important:** Never commit unverified stock clips or copyrighted footage. Always use footage filmed by KindMate in Vaniyambadi or commercially licensed assets with proof of license stored outside `public/`.

---

## 2. Target Specifications
| Asset Slot | Aspect Ratio | Target Size | Duration | Audio | Placement (`public/assets/`) |
|---|---|---|---|---|---|
| Hero Loop (Mobile Portrait) | 9:16 (720×1280) | ≤ 650 KB | 4–6 s loop | **Muted (stripped `-an`)** | `hero-portrait.webm` & `hero-portrait.mp4` |
| Hero Loop (Desktop Landscape) | 16:9 (1280×720) | ≤ 900 KB | 4–6 s loop | **Muted (stripped `-an`)** | `hero-landscape.webm` & `hero-landscape.mp4` |
| Service Card Hover Loop *(optional)* | 16:10 (640×400) | ≤ 350 KB | 3–4 s loop | **Muted (stripped `-an`)** | `plumbing-loop.webm` / `electrical-loop.webm` |
| Portrait Explainer (`FX_EXPLAINER_SRC`) | 9:16 (720×1280) | ≤ 2.2 MB | 20–30 s | Clear voice + EN/TA `.vtt` captions | `explainer.webm` / `explainer.mp4` + `explainer-en.vtt`, `explainer-ta.vtt` |

---

## 3. Vaniyambadi Filming Shot List (For Real Brand Trust)
1. **Morning daylight arrival (2s):** Technician in clean KindMate-coloured attire holding a neat tool bag at a residential gate in Vaniyambadi (avoid identifiable house numbers or faces without written release).
2. **Plumbing close-up (2s):** Clean hands tightening a brass kitchen tap or fitting with an adjustable spanner—steady tripod shot.
3. **Electrical close-up (2s):** Testing a residential MCB switchboard / wall switch safely with an insulated tester (no bare live wires or unsafe practice).
4. **Booking screen walkthrough (for Explainer):** Screen recording of tapping **Plumbing** → typing problem → tapping **BOOK SERVICE** → seeing the `KM-YYYY-00001` ticket.

---

## 4. `ffmpeg` Compression Recipes (Copy & Run)

### Hero Loop — WebM (VP9, Best Compression)
```bash
# Portrait (Mobile < 640px)
ffmpeg -i raw-hero-vertical.mp4 -t 6 -vf "scale=720:1280:force_original_aspect_ratio=increase,crop=720:1280,fps=24" -c:v libvpx-vp9 -b:v 0 -crf 34 -row-mt 1 -an public/assets/hero-portrait.webm

# Landscape (Desktop >= 640px)
ffmpeg -i raw-hero-wide.mp4 -t 6 -vf "scale=1280:720:force_original_aspect_ratio=increase,crop=1280:720,fps=24" -c:v libvpx-vp9 -b:v 0 -crf 34 -row-mt 1 -an public/assets/hero-landscape.webm
```

### Hero Loop — MP4 Fallback (H.264, Safari / Older Android WebView)
```bash
# Portrait (Mobile)
ffmpeg -i raw-hero-vertical.mp4 -t 6 -vf "scale=720:1280:force_original_aspect_ratio=increase,crop=720:1280,fps=24" -c:v libx264 -profile:v main -level 3.1 -pix_fmt yuv420p -crf 28 -movflags +faststart -an public/assets/hero-portrait.mp4

# Landscape (Desktop)
ffmpeg -i raw-hero-wide.mp4 -t 6 -vf "scale=1280:720:force_original_aspect_ratio=increase,crop=1280:720,fps=24" -c:v libx264 -profile:v main -level 3.1 -pix_fmt yuv420p -crf 28 -movflags +faststart -an public/assets/hero-landscape.mp4
```

### Portrait 9:16 Explainer Video (With Audio + Faststart)
```bash
ffmpeg -i raw-explainer.mp4 -vf "scale=720:1280:force_original_aspect_ratio=increase,crop=720:1280,fps=24" -c:v libx264 -profile:v main -pix_fmt yuv420p -crf 27 -c:a aac -b:a 96k -movflags +faststart public/assets/explainer.mp4
```

### Extract Lightweight WebP Poster Frame
```bash
ffmpeg -i raw-hero-wide.mp4 -ss 00:00:01 -vframes 1 -vf "scale=1280:-1" -c:v libwebp -quality 75 public/assets/hero-poster.webp
```

---

## 5. Offline & Save-Data Behaviour
- Video assets are **never precached** in `public/sw.js` (`kindmate-v2`) so the offline app shell stays under a few hundred kilobytes.
- `public/fx.js` automatically skips hero `<video>` loading on `reduced-motion`, `Save-Data`, `2G/3G`, low-memory devices (`<= 2 GB` / `<= 4 cores`), or iPhone Low Power Mode—displaying the crisp SVG poster instead.
