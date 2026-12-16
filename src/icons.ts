/**
 * Inline SVG UI icons and lightweight 3D illustrations (`src/icons.ts`).
 *
 * Purpose:
 *   Creates crisp DOM SVG nodes (`createElementNS`) without `innerHTML` for
 *   buttons, status alerts, hero 3D diorama, service illustration fallbacks,
 *   and the lightweight clay tool sprite.
 *
 * Public exports:
 *   - iconSun, iconMoon, iconWhatsApp, iconPhone, iconCheckCircle
 *   - iconAlertTriangle, iconArrowRight, iconCamera, iconCopy, iconClose
 *   - iconMenu, iconHome, iconInfo, iconDownload, iconHeadset, iconMail, iconDocumentSeal
 *   - iconTarget, iconKmMonogram, iconArrowLeft, iconChevronRight
 *   - iconMapPin, iconLocate, iconExternalLink, iconRefresh, iconValidCheck
 *   - hero3dSceneSvg, serviceIllustrationSvg, serviceSimpleIconSvg, vaniyambadiStaticMapSvg, claySpriteSvg, clayIconUse
 */

const SVG_NS = 'http://www.w3.org/2000/svg';

function createSvg(width: number, height: number, viewBox = '0 0 24 24', ariaHidden = true): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('width', String(width));
  svg.setAttribute('height', String(height));
  svg.setAttribute('viewBox', viewBox);
  svg.setAttribute('fill', 'none');
  if (ariaHidden) svg.setAttribute('aria-hidden', 'true');
  return svg;
}

function addEl(
  parent: SVGElement,
  tag: string,
  attrs: Record<string, string>
): SVGElement {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    el.setAttribute(k, v);
  }
  parent.appendChild(el);
  return el;
}

export function iconSun(size = 20): SVGSVGElement {
  const svg = createSvg(size, size);
  addEl(svg, 'circle', { cx: '12', cy: '12', r: '4', stroke: 'currentColor', 'stroke-width': '2' });
  const rays = [
    ['12', '2', '12', '4'],
    ['12', '20', '12', '22'],
    ['4.93', '4.93', '6.34', '6.34'],
    ['17.66', '17.66', '19.07', '19.07'],
    ['2', '12', '4', '12'],
    ['20', '12', '22', '12'],
    ['4.93', '19.07', '6.34', '17.66'],
    ['17.66', '6.34', '19.07', '4.93'],
  ];
  for (const [x1, y1, x2, y2] of rays) {
    addEl(svg, 'line', { x1, y1, x2, y2, stroke: 'currentColor', 'stroke-width': '2', 'stroke-linecap': 'round' });
  }
  return svg;
}

export function iconMoon(size = 20): SVGSVGElement {
  const svg = createSvg(size, size);
  addEl(svg, 'path', {
    d: 'M21 12.79A9 9 0 1 1 11.21 3a7 7 0 0 0 9.79 9.79Z',
    stroke: 'currentColor',
    'stroke-width': '2',
    'stroke-linecap': 'round',
    'stroke-linejoin': 'round',
  });
  return svg;
}

export function iconWhatsApp(size = 20): SVGSVGElement {
  const svg = createSvg(size, size);
  addEl(svg, 'path', {
    d: 'M12 2.5a9.5 9.5 0 0 0-8.18 14.32L2.7 21.3l4.6-1.08A9.5 9.5 0 1 0 12 2.5Z',
    stroke: 'currentColor',
    'stroke-width': '1.9',
    'stroke-linecap': 'round',
    'stroke-linejoin': 'round',
  });
  addEl(svg, 'path', {
    d: 'M9.15 7.9c-.22 0-.52.08-.79.38-.27.3-.95.92-.95 2.24s.97 2.6 1.11 2.78c.14.18 1.88 2.98 4.62 4.06 2.28.9 2.74.72 3.24.67.5-.05 1.59-.65 1.81-1.27.22-.62.22-1.15.16-1.27-.07-.11-.25-.18-.52-.32-.27-.14-1.59-.78-1.84-.87-.25-.09-.43-.14-.61.14-.18.27-.7.87-.86 1.05-.16.18-.32.2-.59.07-.27-.14-1.14-.42-2.18-1.35-.81-.72-1.35-1.61-1.51-1.88-.16-.27-.02-.42.12-.55.12-.12.27-.32.41-.48.14-.16.18-.27.27-.45.09-.18.05-.34-.02-.48-.07-.14-.59-1.46-.83-1.99-.21-.48-.44-.44-.61-.45Z',
    fill: 'currentColor',
  });
  return svg;
}

export function iconPhone(size = 20, filled = false): SVGSVGElement {
  const svg = createSvg(size, size);
  addEl(svg, 'path', {
    d: 'M22 16.92v3a2 2 0 0 1-2.18 2 19.8 19.8 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.12 4.18 2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.13.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.34 1.85.57 2.81.7A2 2 0 0 1 22 16.92Z',
    stroke: 'currentColor',
    fill: filled ? 'currentColor' : 'none',
    'stroke-width': '2',
    'stroke-linecap': 'round',
    'stroke-linejoin': 'round',
  });
  return svg;
}

export function iconCheckCircle(size = 20): SVGSVGElement {
  const svg = createSvg(size, size);
  addEl(svg, 'circle', { cx: '12', cy: '12', r: '9', stroke: 'currentColor', 'stroke-width': '2' });
  addEl(svg, 'path', {
    d: 'm9 12 2 2 4-4',
    stroke: 'currentColor',
    'stroke-width': '2',
    'stroke-linecap': 'round',
    'stroke-linejoin': 'round',
  });
  return svg;
}

export function iconAlertTriangle(size = 18): SVGSVGElement {
  const svg = createSvg(size, size);
  addEl(svg, 'path', {
    d: 'M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0Z',
    stroke: 'currentColor',
    'stroke-width': '2',
    'stroke-linejoin': 'round',
  });
  addEl(svg, 'line', { x1: '12', y1: '9', x2: '12', y2: '13', stroke: 'currentColor', 'stroke-width': '2', 'stroke-linecap': 'round' });
  addEl(svg, 'circle', { cx: '12', cy: '17', r: '1', fill: 'currentColor' });
  return svg;
}

export function iconArrowRight(size = 18): SVGSVGElement {
  const svg = createSvg(size, size);
  addEl(svg, 'line', { x1: '5', y1: '12', x2: '19', y2: '12', stroke: 'currentColor', 'stroke-width': '2', 'stroke-linecap': 'round' });
  addEl(svg, 'path', { d: 'm12 5 7 7-7 7', stroke: 'currentColor', 'stroke-width': '2', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' });
  return svg;
}

export function iconCamera(size = 20): SVGSVGElement {
  const svg = createSvg(size, size);
  addEl(svg, 'path', {
    d: 'M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z',
    stroke: 'currentColor',
    'stroke-width': '2',
    'stroke-linejoin': 'round',
  });
  addEl(svg, 'circle', { cx: '12', cy: '13', r: '4', stroke: 'currentColor', 'stroke-width': '2' });
  return svg;
}

export function iconCopy(size = 18): SVGSVGElement {
  const svg = createSvg(size, size);
  addEl(svg, 'rect', { x: '9', y: '9', width: '13', height: '13', rx: '2', stroke: 'currentColor', 'stroke-width': '2' });
  addEl(svg, 'path', {
    d: 'M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1',
    stroke: 'currentColor',
    'stroke-width': '2',
    'stroke-linecap': 'round',
  });
  return svg;
}

export function iconClose(size = 18): SVGSVGElement {
  const svg = createSvg(size, size);
  addEl(svg, 'line', { x1: '18', y1: '6', x2: '6', y2: '18', stroke: 'currentColor', 'stroke-width': '2', 'stroke-linecap': 'round' });
  addEl(svg, 'line', { x1: '6', y1: '6', x2: '18', y2: '18', stroke: 'currentColor', 'stroke-width': '2', 'stroke-linecap': 'round' });
  return svg;
}

export function iconMenu(size = 20): SVGSVGElement {
  const svg = createSvg(size, size);
  addEl(svg, 'line', { x1: '4', y1: '6', x2: '20', y2: '6', stroke: 'currentColor', 'stroke-width': '2.2', 'stroke-linecap': 'round' });
  addEl(svg, 'line', { x1: '4', y1: '12', x2: '20', y2: '12', stroke: 'currentColor', 'stroke-width': '2.2', 'stroke-linecap': 'round' });
  addEl(svg, 'line', { x1: '4', y1: '18', x2: '20', y2: '18', stroke: 'currentColor', 'stroke-width': '2.2', 'stroke-linecap': 'round' });
  return svg;
}

export function iconHome(size = 18, filled = false): SVGSVGElement {
  const svg = createSvg(size, size);
  if (filled) {
    addEl(svg, 'path', {
      d: 'M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5.5v-6h-5v6H4a1 1 0 0 1-1-1v-9.5Z',
      fill: 'currentColor',
      stroke: 'currentColor',
      'stroke-width': '1.6',
      'stroke-linejoin': 'round',
    });
  } else {
    addEl(svg, 'path', {
      d: 'M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1v-9.5Z',
      stroke: 'currentColor',
      'stroke-width': '2',
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
    });
  }
  return svg;
}

export function iconInfo(size = 18, filled = false): SVGSVGElement {
  const svg = createSvg(size, size);
  if (filled) {
    addEl(svg, 'circle', { cx: '12', cy: '12', r: '9.5', fill: 'currentColor' });
    addEl(svg, 'line', {
      x1: '12',
      y1: '11',
      x2: '12',
      y2: '16.5',
      stroke: 'var(--btn-primary-bg, #4A1E0B)',
      'stroke-width': '2.2',
      'stroke-linecap': 'round',
    });
    addEl(svg, 'circle', { cx: '12', cy: '7.8', r: '1.2', fill: 'var(--btn-primary-bg, #4A1E0B)' });
  } else {
    addEl(svg, 'circle', { cx: '12', cy: '12', r: '9', stroke: 'currentColor', 'stroke-width': '2' });
    addEl(svg, 'line', { x1: '12', y1: '11', x2: '12', y2: '16', stroke: 'currentColor', 'stroke-width': '2', 'stroke-linecap': 'round' });
    addEl(svg, 'circle', { cx: '12', cy: '8', r: '1.1', fill: 'currentColor' });
  }
  return svg;
}

export function iconArrowLeft(size = 18): SVGSVGElement {
  const svg = createSvg(size, size);
  addEl(svg, 'line', { x1: '19', y1: '12', x2: '5', y2: '12', stroke: 'currentColor', 'stroke-width': '2', 'stroke-linecap': 'round' });
  addEl(svg, 'path', { d: 'm12 19-7-7 7-7', stroke: 'currentColor', 'stroke-width': '2', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' });
  return svg;
}

export function iconChevronRight(size = 18): SVGSVGElement {
  const svg = createSvg(size, size);
  addEl(svg, 'path', { d: 'm9 6 6 6-6 6', stroke: 'currentColor', 'stroke-width': '2.2', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' });
  return svg;
}

export function iconTarget(size = 42): SVGSVGElement {
  const svg = createSvg(size, size, '0 0 48 48');
  addEl(svg, 'circle', { cx: '24', cy: '24', r: '18', stroke: 'currentColor', 'stroke-width': '2.8' });
  addEl(svg, 'circle', { cx: '24', cy: '24', r: '11.5', stroke: 'var(--gold-copper, #C98A4B)', 'stroke-width': '2.8' });
  addEl(svg, 'circle', { cx: '24', cy: '24', r: '5', fill: 'currentColor' });
  addEl(svg, 'path', {
    d: 'm26 22 13-13M34 9h5v5',
    stroke: 'currentColor',
    'stroke-width': '2.4',
    'stroke-linecap': 'round',
    'stroke-linejoin': 'round',
  });
  return svg;
}

export function iconKmMonogram(size = 44): SVGSVGElement {
  const svg = createSvg(size, size, '0 0 48 48');
  addEl(svg, 'rect', {
    x: '4',
    y: '4',
    width: '40',
    height: '40',
    rx: '14',
    fill: 'currentColor',
    opacity: '0.10',
    stroke: 'var(--gold-copper, #C98A4B)',
    'stroke-width': '2',
  });
  const txt = addEl(svg, 'text', {
    x: '24',
    y: '30',
    'text-anchor': 'middle',
    fill: 'currentColor',
    'font-family': "'Outfit', 'Plus Jakarta Sans', system-ui, sans-serif",
    'font-size': '17',
    'font-weight': '800',
    'letter-spacing': '-0.5',
  });
  txt.textContent = 'KM';
  return svg;
}

export function iconDownload(size = 18): SVGSVGElement {
  const svg = createSvg(size, size);
  addEl(svg, 'path', {
    d: 'M12 3v12m0 0-4.5-4.5M12 15l4.5-4.5M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2',
    stroke: 'currentColor',
    'stroke-width': '2',
    'stroke-linecap': 'round',
    'stroke-linejoin': 'round',
  });
  return svg;
}

export function iconHeadset(size = 44): SVGSVGElement {
  const svg = createSvg(size, size, '0 0 48 48');
  addEl(svg, 'path', {
    d: 'M12 24a12 12 0 0 1 24 0',
    stroke: 'currentColor',
    'stroke-width': '3',
    'stroke-linecap': 'round',
  });
  addEl(svg, 'circle', { cx: '24', cy: '23', r: '6', fill: 'currentColor', opacity: '0.9' });
  addEl(svg, 'path', {
    d: 'M13 40c0-5.5 4.9-9 11-9s11 3.5 11 9',
    fill: 'currentColor',
    opacity: '0.9',
  });
  addEl(svg, 'rect', { x: '9', y: '21', width: '4.5', height: '9', rx: '2.2', fill: 'currentColor' });
  addEl(svg, 'rect', { x: '34.5', y: '21', width: '4.5', height: '9', rx: '2.2', fill: 'currentColor' });
  addEl(svg, 'path', {
    d: 'M36 28.5c0 3.2-2.5 5-6.5 5H27',
    stroke: 'currentColor',
    'stroke-width': '2.4',
    'stroke-linecap': 'round',
  });
  return svg;
}

export function iconMail(size = 44): SVGSVGElement {
  const svg = createSvg(size, size, '0 0 48 48');
  addEl(svg, 'rect', {
    x: '7',
    y: '12',
    width: '34',
    height: '24',
    rx: '4',
    fill: 'currentColor',
    opacity: '0.92',
  });
  addEl(svg, 'path', {
    d: 'm9 15 15 11 15-11',
    stroke: 'var(--bg-surface-solid)',
    'stroke-width': '3',
    'stroke-linecap': 'round',
    'stroke-linejoin': 'round',
  });
  return svg;
}

export function iconDocumentSeal(size = 44): SVGSVGElement {
  const svg = createSvg(size, size, '0 0 48 48');
  addEl(svg, 'path', {
    d: 'M12 8h16l8 8v22a2 2 0 0 1-2 2H12a2 2 0 0 1-2-2V10a2 2 0 0 1 2-2Z',
    stroke: 'currentColor',
    'stroke-width': '2.6',
    'stroke-linejoin': 'round',
  });
  addEl(svg, 'path', { d: 'M28 8v8h8', stroke: 'currentColor', 'stroke-width': '2.4', 'stroke-linejoin': 'round' });
  addEl(svg, 'line', { x1: '16', y1: '21', x2: '28', y2: '21', stroke: 'currentColor', 'stroke-width': '2.4', 'stroke-linecap': 'round' });
  addEl(svg, 'line', { x1: '16', y1: '27', x2: '25', y2: '27', stroke: 'currentColor', 'stroke-width': '2.4', 'stroke-linecap': 'round' });
  addEl(svg, 'circle', { cx: '32', cy: '33', r: '5.5', fill: 'currentColor' });
  addEl(svg, 'path', { d: 'm29.5 38 1 5 2-1.5 2 1.5 1-5', fill: 'currentColor' });
  return svg;
}

function addLinearGradient(
  defs: SVGElement,
  id: string,
  x1: string,
  y1: string,
  x2: string,
  y2: string,
  stops: Array<[string, string, string?]>
): void {
  const grad = addEl(defs, 'linearGradient', { id, x1, y1, x2, y2 });
  for (const [offset, color, opacity] of stops) {
    const attrs: Record<string, string> = { offset, 'stop-color': color };
    if (opacity) attrs['stop-opacity'] = opacity;
    addEl(grad, 'stop', attrs);
  }
}

function addRadialGradient(
  defs: SVGElement,
  id: string,
  cx: string,
  cy: string,
  r: string,
  stops: Array<[string, string, string?]>
): void {
  const grad = addEl(defs, 'radialGradient', { id, cx, cy, r });
  for (const [offset, color, opacity] of stops) {
    const attrs: Record<string, string> = { offset, 'stop-color': color };
    if (opacity) attrs['stop-opacity'] = opacity;
    addEl(grad, 'stop', attrs);
  }
}

/**
 * 3D isometric home + clay/metallic tools scene for the hero showcase.
 */
export function hero3dSceneSvg(): SVGSVGElement {
  const svg = createSvg(320, 240, '0 0 320 240', true);
  svg.setAttribute('class', 'w-full h-auto block km-float-3d');
  const defs = addEl(svg, 'defs', {});

  addLinearGradient(defs, 'km-gold-3d', '0%', '0%', '100%', '100%', [
    ['0%', '#FBEAD0'],
    ['45%', '#EDC497'],
    ['100%', '#B2794C'],
  ]);
  addLinearGradient(defs, 'km-choco-3d', '0%', '0%', '100%', '100%', [
    ['0%', '#613420'],
    ['100%', '#220E06'],
  ]);
  addRadialGradient(defs, 'km-orb-glow', '35%', '30%', '70%', [
    ['0%', '#FBEAD0'],
    ['55%', '#D8A575'],
    ['100%', '#613420'],
  ]);

  // Ambient soft shadow ellipse under isometric home
  addEl(svg, 'ellipse', { cx: '160', cy: '205', rx: '96', ry: '18', fill: '#220E06', opacity: '0.28' });

  // 3D Isometric House Base (left wall + right wall + roof)
  addEl(svg, 'polygon', {
    points: '90,126 160,162 160,196 90,160',
    fill: '#613420',
  });
  addEl(svg, 'polygon', {
    points: '160,162 230,126 230,160 160,196',
    fill: '#3C1D11',
  });
  // Warm window glow on right wall
  addEl(svg, 'polygon', {
    points: '182,154 210,140 210,162 182,176',
    fill: 'url(#km-gold-3d)',
  });
  // 3D Isometric Roof
  addEl(svg, 'polygon', {
    points: '160,64 76,118 160,156 244,118',
    fill: 'url(#km-gold-3d)',
  });
  addEl(svg, 'polygon', {
    points: '160,64 244,118 244,126 160,164',
    fill: '#B2794C',
    opacity: '0.75',
  });

  // Floating 3D Glossy Wrench Sphere (Left)
  addEl(svg, 'circle', { cx: '66', cy: '86', r: '30', fill: 'url(#km-choco-3d)' });
  addEl(svg, 'circle', { cx: '66', cy: '86', r: '29', stroke: '#EDC497', 'stroke-width': '1.5', opacity: '0.55' });
  addEl(svg, 'path', {
    d: 'M58 72 a10 10 0 0 1 13 13 l12 12 -6 6 -12 -12 a10 10 0 0 1 -13 -13 l6 6 5 -5 -5 -7 z',
    fill: 'url(#km-gold-3d)',
  });

  // Floating 3D Glossy Electric Bolt Sphere (Right)
  addEl(svg, 'circle', { cx: '254', cy: '76', r: '28', fill: 'url(#km-orb-glow)' });
  addEl(svg, 'path', {
    d: 'M258 58 L242 79 H254 L249 95 L267 73 H255 L258 58 Z',
    fill: '#220E06',
  });

  // Small 3D floating spheres for Gen Z spatial depth
  addEl(svg, 'circle', { cx: '266', cy: '174', r: '12', fill: 'url(#km-orb-glow)', opacity: '0.9' });
  addEl(svg, 'circle', { cx: '52', cy: '168', r: '9', fill: 'url(#km-gold-3d)', opacity: '0.85' });

  return svg;
}

/**
 * Rich 3D clay/metallic inline-SVG service card illustrations (fallback until licensed .webp photos are added).
 */
export function serviceIllustrationSvg(serviceId: 'plumbing' | 'electrical'): SVGSVGElement {
  const svg = createSvg(480, 300, '0 0 480 300', true);
  svg.setAttribute('class', 'w-full h-full block');
  const defs = addEl(svg, 'defs', {});

  addLinearGradient(defs, `bg-${serviceId}`, '0%', '0%', '100%', '100%', [
    ['0%', '#3C1D11'],
    ['100%', '#220E06'],
  ]);
  addLinearGradient(defs, `gold-${serviceId}`, '0%', '0%', '100%', '100%', [
    ['0%', '#FBEAD0'],
    ['50%', '#EDC497'],
    ['100%', '#B2794C'],
  ]);
  addRadialGradient(defs, `orb-${serviceId}`, '30%', '25%', '75%', [
    ['0%', '#FBEAD0'],
    ['50%', '#D8A575'],
    ['100%', '#613420'],
  ]);

  addEl(svg, 'rect', { width: '480', height: '300', fill: `url(#bg-${serviceId})` });
  addEl(svg, 'circle', { cx: '400', cy: '56', r: '90', fill: '#613420', opacity: '0.45' });
  addEl(svg, 'circle', { cx: '72', cy: '250', r: '80', fill: '#B2794C', opacity: '0.2' });

  if (serviceId === 'plumbing') {
    // Soft shadow under 3D pipe assembly
    addEl(svg, 'ellipse', { cx: '240', cy: '240', rx: '140', ry: '16', fill: '#000000', opacity: '0.3' });
    // 3D metallic pipe
    addEl(svg, 'path', {
      d: 'M86 184 H210 V120 H304',
      stroke: `url(#gold-${serviceId})`,
      'stroke-width': '26',
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
    });
    addEl(svg, 'path', {
      d: 'M86 178 H204 V114 H304',
      stroke: '#FBEAD0',
      'stroke-width': '5',
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
      opacity: '0.6',
    });
    // Valve collar
    addEl(svg, 'rect', { x: '188', y: '94', width: '44', height: '22', rx: '8', fill: `url(#orb-${serviceId})` });
    // 3D glossy water droplet
    addEl(svg, 'path', {
      d: 'M356 124 C356 124 394 168 394 192 A38 38 0 1 1 318 192 C318 168 356 124 356 124 Z',
      fill: `url(#orb-${serviceId})`,
    });
    addEl(svg, 'ellipse', { cx: '342', cy: '182', rx: '7', ry: '14', transform: 'rotate(-20 342 182)', fill: '#FFFFFF', opacity: '0.65' });
    // Floating 3D wrench badge
    addEl(svg, 'circle', { cx: '138', cy: '96', r: '36', fill: '#613420', stroke: '#EDC497', 'stroke-width': '2', opacity: '0.95' });
    addEl(svg, 'path', {
      d: 'M128 79 a12 12 0 0 1 15 15 l16 16 -7 7 -16 -16 a12 12 0 0 1 -15 -15 l7 7 6 -6 -6 -8 z',
      fill: `url(#gold-${serviceId})`,
    });
  } else {
    // Shadow
    addEl(svg, 'ellipse', { cx: '240', cy: '242', rx: '130', ry: '16', fill: '#000000', opacity: '0.3' });
    // Outer glass orbit ring
    addEl(svg, 'circle', { cx: '240', cy: '146', r: '92', stroke: '#D8A575', 'stroke-width': '3', 'stroke-dasharray': '10 8', opacity: '0.75' });
    // 3D central medallion sphere
    addEl(svg, 'circle', { cx: '240', cy: '146', r: '68', fill: '#613420', stroke: '#EDC497', 'stroke-width': '2.5' });
    // 3D gold lightning bolt
    addEl(svg, 'path', {
      d: 'M252 92 L206 154 H240 L226 202 L276 138 H241 L252 92 Z',
      fill: `url(#gold-${serviceId})`,
    });
    // Orbiting 3D nodes
    addEl(svg, 'circle', { cx: '148', cy: '146', r: '16', fill: `url(#orb-${serviceId})` });
    addEl(svg, 'circle', { cx: '332', cy: '146', r: '16', fill: `url(#orb-${serviceId})` });
    addEl(svg, 'circle', { cx: '240', cy: '54', r: '10', fill: '#EDC497', opacity: '0.9' });
  }
  return svg;
}

/**
 * Clean, immediately recognizable circular emblem icons for Plumbing & Electrical
 * matching the simplified silhouette style requested by the client.
 */
export function serviceSimpleIconSvg(serviceId: 'plumbing' | 'electrical'): SVGSVGElement {
  const svg = createSvg(120, 120, '0 0 120 120', true);
  svg.setAttribute('class', 'km-service-simple-svg');
  const defs = addEl(svg, 'defs', {});

  addLinearGradient(defs, `km-svc-fill-${serviceId}`, '0%', '0%', '100%', '100%', [
    ['0%', 'var(--svc-icon-top)'],
    ['100%', 'var(--svc-icon-bottom)'],
  ]);

  // Soft warm circular badge backdrop
  addEl(svg, 'circle', {
    cx: '60',
    cy: '60',
    r: '54',
    fill: 'var(--svc-badge-bg)',
    stroke: 'var(--svc-badge-ring)',
    'stroke-width': '1.5',
  });

  if (serviceId === 'plumbing') {
    // Simple bold tap + single water droplet
    // Top T-handle
    addEl(svg, 'rect', {
      x: '44',
      y: '24',
      width: '28',
      height: '7',
      rx: '3.5',
      fill: `url(#km-svc-fill-${serviceId})`,
    });
    // Valve stem
    addEl(svg, 'rect', {
      x: '54.5',
      y: '30',
      width: '7',
      height: '12',
      rx: '2',
      fill: `url(#km-svc-fill-${serviceId})`,
    });
    // Tap body + curved spout
    addEl(svg, 'path', {
      d: 'M78 42H50C38 42 30 49 30 60V65H42V60C42 55 45 53 51 53H78V62H90V47C90 44.2 87.8 42 85 42Z',
      fill: `url(#km-svc-fill-${serviceId})`,
    });
    // Nozzle flange
    addEl(svg, 'rect', {
      x: '27',
      y: '64',
      width: '18',
      height: '6',
      rx: '3',
      fill: `url(#km-svc-fill-${serviceId})`,
    });
    // Clean water droplet below nozzle
    addEl(svg, 'path', {
      d: 'M36 74C36 74 45 83.8 45 89.2A9 9 0 1 1 27 89.2C27 83.8 36 74 36 74Z',
      fill: `url(#km-svc-fill-${serviceId})`,
    });
  } else {
    // Simple bold 2-pin electric plug + lightning bolt
    // Left & right prongs
    addEl(svg, 'rect', {
      x: '45',
      y: '22',
      width: '7',
      height: '16',
      rx: '3.5',
      fill: `url(#km-svc-fill-${serviceId})`,
    });
    addEl(svg, 'rect', {
      x: '68',
      y: '22',
      width: '7',
      height: '16',
      rx: '3.5',
      fill: `url(#km-svc-fill-${serviceId})`,
    });
    // Plug collar rim
    addEl(svg, 'rect', {
      x: '34',
      y: '36',
      width: '52',
      height: '9',
      rx: '4.5',
      fill: `url(#km-svc-fill-${serviceId})`,
    });
    // Plug body
    addEl(svg, 'path', {
      d: 'M38 44H82V58C82 70.5 72.5 80 60 80C47.5 80 38 70.5 38 58V44Z',
      fill: `url(#km-svc-fill-${serviceId})`,
    });
    // Cord stem at bottom
    addEl(svg, 'rect', {
      x: '56',
      y: '78',
      width: '8',
      height: '18',
      rx: '4',
      fill: `url(#km-svc-fill-${serviceId})`,
    });
    // Cutout lightning bolt inside plug body
    addEl(svg, 'path', {
      d: 'M62.5 49L51 63H59.5L56.5 75L69.5 60H61L62.5 49Z',
      fill: 'var(--svc-badge-bg)',
    });
  }

  return svg;
}

export function iconMapPin(size = 20): SVGSVGElement {
  const svg = createSvg(size, size);
  addEl(svg, 'path', {
    d: 'M12 21s-7-5.6-7-11a7 7 0 1 1 14 0c0 5.4-7 11-7 11Z',
    stroke: 'currentColor',
    'stroke-width': '2',
    'stroke-linejoin': 'round',
  });
  addEl(svg, 'circle', { cx: '12', cy: '10', r: '2.5', fill: 'currentColor' });
  return svg;
}

export function iconLocate(size = 18): SVGSVGElement {
  const svg = createSvg(size, size);
  addEl(svg, 'circle', { cx: '12', cy: '12', r: '4', stroke: 'currentColor', 'stroke-width': '2' });
  addEl(svg, 'line', { x1: '12', y1: '2', x2: '12', y2: '5', stroke: 'currentColor', 'stroke-width': '2', 'stroke-linecap': 'round' });
  addEl(svg, 'line', { x1: '12', y1: '19', x2: '12', y2: '22', stroke: 'currentColor', 'stroke-width': '2', 'stroke-linecap': 'round' });
  addEl(svg, 'line', { x1: '2', y1: '12', x2: '5', y2: '12', stroke: 'currentColor', 'stroke-width': '2', 'stroke-linecap': 'round' });
  addEl(svg, 'line', { x1: '19', y1: '12', x2: '22', y2: '12', stroke: 'currentColor', 'stroke-width': '2', 'stroke-linecap': 'round' });
  return svg;
}

export function iconExternalLink(size = 16): SVGSVGElement {
  const svg = createSvg(size, size);
  addEl(svg, 'path', {
    d: 'M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6',
    stroke: 'currentColor',
    'stroke-width': '2',
    'stroke-linecap': 'round',
    'stroke-linejoin': 'round',
  });
  addEl(svg, 'polyline', {
    points: '15 3 21 3 21 9',
    stroke: 'currentColor',
    'stroke-width': '2',
    'stroke-linecap': 'round',
    'stroke-linejoin': 'round',
  });
  addEl(svg, 'line', {
    x1: '10',
    y1: '14',
    x2: '21',
    y2: '3',
    stroke: 'currentColor',
    'stroke-width': '2',
    'stroke-linecap': 'round',
  });
  return svg;
}

export function iconRefresh(size = 18): SVGSVGElement {
  const svg = createSvg(size, size);
  addEl(svg, 'path', {
    d: 'M21 12a9 9 0 1 1-3-6.7L21 8',
    stroke: 'currentColor',
    'stroke-width': '2',
    'stroke-linecap': 'round',
    'stroke-linejoin': 'round',
  });
  addEl(svg, 'polyline', {
    points: '21 3 21 8 16 8',
    stroke: 'currentColor',
    'stroke-width': '2',
    'stroke-linecap': 'round',
    'stroke-linejoin': 'round',
  });
  return svg;
}

export function iconValidCheck(size = 16): SVGSVGElement {
  const svg = createSvg(size, size);
  addEl(svg, 'path', {
    d: 'M5 12.5 9.5 17 19 7',
    stroke: 'currentColor',
    'stroke-width': '2.4',
    'stroke-linecap': 'round',
    'stroke-linejoin': 'round',
  });
  return svg;
}

export type ClaySymbolId =
  | 'fx-clay-wrench'
  | 'fx-clay-tap'
  | 'fx-clay-bulb'
  | 'fx-clay-plug'
  | 'fx-clay-bolt';

/**
 * Lightweight inline SVG symbol sprite for 3D clay tool stickers (< 2.5 KB total).
 */
export function claySpriteSvg(): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('style', 'position:absolute;width:0;height:0;overflow:hidden');
  const defs = addEl(svg, 'defs', {});
  addLinearGradient(defs, 'fx-clay-g1', '0%', '0%', '100%', '100%', [
    ['0%', '#FBEAD0'],
    ['50%', '#EDC497'],
    ['100%', '#B2794C'],
  ]);
  addRadialGradient(defs, 'fx-clay-g2', '30%', '25%', '75%', [
    ['0%', '#FBEAD0'],
    ['55%', '#D8A575'],
    ['100%', '#613420'],
  ]);

  const makeSym = (id: ClaySymbolId) => {
    const sym = addEl(svg, 'symbol', { id, viewBox: '0 0 48 48' });
    addEl(sym, 'circle', { cx: '24', cy: '24', r: '21', fill: '#3C1D11', stroke: '#EDC497', 'stroke-width': '1.6' });
    addEl(sym, 'ellipse', { cx: '18', cy: '14', rx: '7', ry: '3.5', fill: '#FFFFFF', opacity: '0.2' });
    return sym;
  };

  // Wrench
  const sWrench = makeSym('fx-clay-wrench');
  addEl(sWrench, 'path', {
    d: 'M18 14a7 7 0 0 1 9 9l8 8-4 4-8-8a7 7 0 0 1-9-9l4 4 3-3-3-5Z',
    fill: 'url(#fx-clay-g1)',
  });

  // Tap + Water Drop
  const sTap = makeSym('fx-clay-tap');
  addEl(sTap, 'path', { d: 'M13 21h14v5H13zM24 14h6v3h-6zM20 17h3v4h-3z', fill: 'url(#fx-clay-g1)' });
  addEl(sTap, 'path', { d: 'M31 28c0 0 4 4.4 4 6.6a4 4 0 1 1-8 0c0-2.2 4-6.6 4-6.6Z', fill: 'url(#fx-clay-g2)' });

  // Light Bulb
  const sBulb = makeSym('fx-clay-bulb');
  addEl(sBulb, 'path', {
    d: 'M24 11a8 8 0 0 1 5 14.2V28h-10v-2.8A8 8 0 0 1 24 11Z',
    fill: 'url(#fx-clay-g1)',
  });
  addEl(sBulb, 'rect', { x: '20', y: '30', width: '8', height: '4', rx: '2', fill: '#B2794C' });

  // Power Plug
  const sPlug = makeSym('fx-clay-plug');
  addEl(sPlug, 'rect', { x: '17', y: '12', width: '3', height: '7', rx: '1.5', fill: '#FBEAD0' });
  addEl(sPlug, 'rect', { x: '28', y: '12', width: '3', height: '7', rx: '1.5', fill: '#FBEAD0' });
  addEl(sPlug, 'path', { d: 'M14 19h20v5a8 8 0 0 1-8 8h-4a8 8 0 0 1-8-8v-5Z', fill: 'url(#fx-clay-g1)' });

  // Electric Bolt
  const sBolt = makeSym('fx-clay-bolt');
  addEl(sBolt, 'path', { d: 'M26 11 16 25h7l-2 12 11-15h-7l1-11Z', fill: 'url(#fx-clay-g1)' });

  return svg;
}

export function clayIconUse(id: ClaySymbolId): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('class', 'fx-clay-svg');
  svg.setAttribute('width', '36');
  svg.setAttribute('height', '36');
  svg.setAttribute('viewBox', '0 0 48 48');
  svg.setAttribute('aria-hidden', 'true');
  const use = document.createElementNS(SVG_NS, 'use');
  use.setAttribute('href', `#${id}`);
  svg.appendChild(use);
  return svg;
}

/**
 * Hardcoded, non-interactive cartographic SVG overview of Vaniyambadi
 * (12.6819° N, 78.6203° E) with ~15 km service coverage ring, Palar River,
 * NH-48 highway, and local neighbourhoods. Works offline and on GitHub Pages
 * with zero API key or external map tile dependencies.
 */
export function vaniyambadiStaticMapSvg(lang: 'en' | 'ta' = 'en'): SVGSVGElement {
  const isTa = lang === 'ta';
  const svg = createSvg(800, 440, '0 0 800 440', false);
  svg.setAttribute('class', 'km-static-map-svg');
  svg.setAttribute('role', 'img');
  svg.setAttribute(
    'aria-label',
    isTa
      ? 'வாணியம்பாடி மற்றும் சுற்றியுள்ள 15 கி.மீ சேவைப் பகுதி வரைபடம்'
      : 'Map showing KindMate service coverage across Vaniyambadi and surrounding ~15 km radius'
  );

  const defs = addEl(svg, 'defs', {});
  addRadialGradient(defs, 'km-map-radius-grad', '50%', '50%', '50%', [
    ['0%', 'var(--caramel)', '0.22'],
    ['70%', 'var(--champagne)', '0.12'],
    ['100%', 'var(--caramel)', '0.03'],
  ]);
  addLinearGradient(defs, 'km-map-pin-grad', '0%', '0%', '0%', '100%', [
    ['0%', 'var(--svc-icon-top)'],
    ['100%', 'var(--svc-icon-bottom)'],
  ]);

  // Land base
  addEl(svg, 'rect', { width: '800', height: '440', fill: 'var(--map-land)' });

  // Subtle green/parchment patches & town blocks
  addEl(svg, 'path', {
    d: 'M40,40 Q180,25 250,120 T340,260 L120,340 L20,220 Z',
    fill: 'var(--map-land-alt)',
    opacity: '0.65',
  });
  addEl(svg, 'path', {
    d: 'M470,50 Q620,40 740,140 L780,360 Q600,400 450,330 Z',
    fill: 'var(--map-land-alt)',
    opacity: '0.55',
  });
  addEl(svg, 'ellipse', { cx: '285', cy: '185', rx: '46', ry: '28', fill: 'var(--map-park)' });
  addEl(svg, 'ellipse', { cx: '535', cy: '255', rx: '54', ry: '32', fill: 'var(--map-park)' });

  // Subtle cartographic grid lines
  for (let x = 100; x < 800; x += 100) {
    addEl(svg, 'line', {
      x1: String(x),
      y1: '0',
      x2: String(x),
      y2: '440',
      stroke: 'var(--map-grid)',
      'stroke-width': '1',
    });
  }
  for (let y = 88; y < 440; y += 88) {
    addEl(svg, 'line', {
      x1: '0',
      y1: String(y),
      x2: '800',
      y2: String(y),
      stroke: 'var(--map-grid)',
      'stroke-width': '1',
    });
  }

  // Palar River (SW to NE along Vaniyambadi)
  addEl(svg, 'path', {
    d: 'M -20,378 C 120,332 230,295 340,268 C 455,240 570,214 695,144 C 748,114 785,88 820,62',
    stroke: 'var(--map-river-bank)',
    'stroke-width': '26',
    'stroke-linecap': 'round',
    fill: 'none',
    opacity: '0.6',
  });
  addEl(svg, 'path', {
    d: 'M -20,378 C 120,332 230,295 340,268 C 455,240 570,214 695,144 C 748,114 785,88 820,62',
    stroke: 'var(--map-river)',
    'stroke-width': '16',
    'stroke-linecap': 'round',
    fill: 'none',
  });

  // Minor town street network
  const minorRoads = [
    'M 210,120 L 395,215 L 545,165',
    'M 320,85 L 395,215 L 430,365',
    'M 250,245 L 395,215 L 620,285',
    'M 340,155 L 470,145 L 515,245',
    'M 310,210 L 355,310',
    'M 445,180 L 490,320',
  ];
  for (const d of minorRoads) {
    addEl(svg, 'path', {
      d,
      stroke: 'var(--map-road-minor)',
      'stroke-width': '4',
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
      fill: 'none',
    });
  }

  // Railway track (Chennai - Bengaluru broad gauge line)
  addEl(svg, 'path', {
    d: 'M -10,335 Q 210,272 402,216 T 815,96',
    stroke: 'var(--map-rail)',
    'stroke-width': '2.4',
    'stroke-dasharray': '7 5',
    fill: 'none',
    opacity: '0.78',
  });

  // Major Arterial Roads (Alangayam Rd, Tirupattur Rd, C.N.A. Road)
  const majorRoads = [
    'M 398,214 C 445,260 510,335 595,445', // Alangayam Rd (SE)
    'M 398,214 C 360,295 315,372 280,445', // Tirupattur Rd (S/SW)
    'M 398,214 C 385,150 375,92 365,-5',   // North town road
  ];
  for (const d of majorRoads) {
    addEl(svg, 'path', {
      d,
      stroke: 'var(--map-road-casing)',
      'stroke-width': '8',
      'stroke-linecap': 'round',
      fill: 'none',
    });
    addEl(svg, 'path', {
      d,
      stroke: 'var(--map-road-major)',
      'stroke-width': '4.5',
      'stroke-linecap': 'round',
      fill: 'none',
    });
  }

  // NH-48 (Chennai – Bengaluru Highway)
  const nh48Path = 'M -20,295 C 145,230 270,152 415,108 C 565,64 690,46 820,26';
  addEl(svg, 'path', {
    d: nh48Path,
    stroke: 'var(--map-hwy-casing)',
    'stroke-width': '12',
    'stroke-linecap': 'round',
    fill: 'none',
  });
  addEl(svg, 'path', {
    d: nh48Path,
    stroke: 'var(--map-hwy-fill)',
    'stroke-width': '7',
    'stroke-linecap': 'round',
    fill: 'none',
  });

  // ~15 km Service Coverage Radius Circle
  addEl(svg, 'circle', {
    cx: '400',
    cy: '216',
    r: '176',
    fill: 'url(#km-map-radius-grad)',
    stroke: 'var(--map-ring)',
    'stroke-width': '2.2',
    'stroke-dasharray': '8 6',
  });

  // Labels helper
  const addLabel = (
    x: number,
    y: number,
    text: string,
    opts?: { size?: string; weight?: string; muted?: boolean; anchor?: string }
  ) => {
    const label = addEl(svg, 'text', {
      x: String(x),
      y: String(y),
      'text-anchor': opts?.anchor || 'middle',
      fill: opts?.muted ? 'var(--map-text-muted)' : 'var(--map-text)',
      'font-family': "'Plus Jakarta Sans', system-ui, sans-serif",
      'font-size': opts?.size || '13',
      'font-weight': opts?.weight || '600',
      'paint-order': 'stroke',
      stroke: 'var(--map-land)',
      'stroke-width': '4',
      'stroke-linejoin': 'round',
    });
    label.textContent = text;
  };

  // Locality dots + labels
  const localities: Array<[number, number, string, number, number]> = [
    [296, 174, isTa ? 'ஆம்பூர்பேட்டை' : 'Amburpet', 296, 160],
    [486, 170, isTa ? 'நியூ டவுன்' : 'New Town', 486, 156],
    [328, 250, isTa ? 'காதர்பேட்டை' : 'Khaderpet', 328, 270],
    [515, 258, isTa ? 'பெருமாள்பேட்டை' : 'Perumalpet', 515, 277],
    [206, 212, isTa ? 'வளையாம்பட்டு' : 'Valayampattu', 206, 198],
    [118, 294, isTa ? 'உதயேந்திரம்' : 'Udayendiram', 118, 314],
    [438, 126, isTa ? 'ரயில் நிலையம்' : 'Railway Station', 438, 144],
  ];

  for (const [dx, dy, name, lx, ly] of localities) {
    addEl(svg, 'circle', {
      cx: String(dx),
      cy: String(dy),
      r: '4',
      fill: 'var(--map-text)',
      stroke: 'var(--map-land)',
      'stroke-width': '1.8',
    });
    addLabel(lx, ly, name, { size: '12.5', weight: '600' });
  }

  // Road & River Annotations
  addLabel(640, 198, isTa ? 'பாலாறு' : 'Palar River', { size: '12', weight: '600', muted: true });
  addLabel(528, 344, isTa ? 'ஆலங்காயம் சாலை' : 'Alangayam Rd', { size: '11.5', weight: '500', muted: true });
  addLabel(298, 366, isTa ? 'திருப்பத்தூர் சாலை' : 'Tirupattur Rd', { size: '11.5', weight: '500', muted: true });
  addLabel(698, 62, isTa ? 'ஆம்பூர் வழி →' : 'To Ambur →', { size: '11.5', weight: '600', muted: true });
  addLabel(82, 232, isTa ? '← கிருஷ்ணகிரி' : '← Krishnagiri', { size: '11.5', weight: '600', muted: true });

  // NH 48 Highway Shield
  addEl(svg, 'rect', {
    x: '248',
    y: '148',
    width: '50',
    height: '22',
    rx: '6',
    fill: 'var(--map-badge-bg)',
    stroke: 'var(--map-ring)',
    'stroke-width': '1.2',
  });
  const nhTxt = addEl(svg, 'text', {
    x: '273',
    y: '163',
    'text-anchor': 'middle',
    fill: 'var(--map-badge-text)',
    'font-family': "'Plus Jakarta Sans', system-ui, sans-serif",
    'font-size': '11',
    'font-weight': '700',
  });
  nhTxt.textContent = 'NH 48';

  // ~15 km Service Radius label near top of ring
  addLabel(400, 56, isTa ? '~15 கி.மீ சேவைப் பகுதி' : '~15 km Service Radius', {
    size: '12',
    weight: '700',
    muted: true,
  });

  // Central Vaniyambadi Hero Pin
  addEl(svg, 'circle', {
    cx: '400',
    cy: '216',
    r: '24',
    fill: 'var(--caramel)',
    opacity: '0.24',
  });
  addEl(svg, 'circle', {
    cx: '400',
    cy: '216',
    r: '13',
    fill: 'var(--champagne)',
    opacity: '0.45',
  });
  // Teardrop marker
  addEl(svg, 'path', {
    d: 'M400 174 C387.5 174 378 183.5 378 195.5 C378 211.5 400 229 400 229 C400 229 422 211.5 422 195.5 C422 183.5 412.5 174 400 174 Z',
    fill: 'url(#km-map-pin-grad)',
    stroke: 'var(--map-land)',
    'stroke-width': '2.5',
  });
  addEl(svg, 'circle', {
    cx: '400',
    cy: '195',
    r: '6.5',
    fill: 'var(--map-land)',
  });

  // Center Town Tag
  addEl(svg, 'rect', {
    x: '322',
    y: '234',
    width: '156',
    height: '26',
    rx: '8',
    fill: 'var(--map-badge-bg)',
    stroke: 'var(--map-ring)',
    'stroke-width': '1.2',
  });
  const centerLabel = addEl(svg, 'text', {
    x: '400',
    y: '251',
    'text-anchor': 'middle',
    fill: 'var(--map-badge-text)',
    'font-family': "'Outfit', 'Plus Jakarta Sans', system-ui, sans-serif",
    'font-size': '12.5',
    'font-weight': '700',
  });
  centerLabel.textContent = isTa ? 'KindMate · வாணியம்பாடி' : 'KindMate · Vaniyambadi';

  // Compass Rose (Top Right)
  addEl(svg, 'circle', {
    cx: '754',
    cy: '44',
    r: '20',
    fill: 'var(--map-land)',
    stroke: 'var(--map-ring)',
    'stroke-width': '1.2',
    opacity: '0.92',
  });
  addEl(svg, 'polygon', {
    points: '754,28 759,45 754,42 749,45',
    fill: 'var(--map-text)',
  });
  const compassTxt = addEl(svg, 'text', {
    x: '754',
    y: '58',
    'text-anchor': 'middle',
    fill: 'var(--map-text)',
    'font-family': "'Plus Jakarta Sans', system-ui, sans-serif",
    'font-size': '10',
    'font-weight': '800',
  });
  compassTxt.textContent = 'N';

  // Bottom-left Coordinate & Town Badge
  addEl(svg, 'rect', {
    x: '16',
    y: '396',
    width: '264',
    height: '28',
    rx: '8',
    fill: 'var(--map-land)',
    stroke: 'var(--map-ring)',
    'stroke-width': '1',
    opacity: '0.94',
  });
  const coordTxt = addEl(svg, 'text', {
    x: '28',
    y: '414',
    'text-anchor': 'start',
    fill: 'var(--map-text)',
    'font-family': "'Plus Jakarta Sans', system-ui, sans-serif",
    'font-size': '11.5',
    'font-weight': '600',
  });
  coordTxt.textContent = isTa
    ? '12.6819° N, 78.6203° E · வாணியம்பாடி, TN'
    : '12.6819° N, 78.6203° E · Vaniyambadi, TN';

  return svg;
}


