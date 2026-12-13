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
 *   - iconMapPin, iconLocate, iconExternalLink, iconRefresh, iconValidCheck
 *   - hero3dSceneSvg, serviceIllustrationSvg, claySpriteSvg, clayIconUse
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
    d: 'M20 11.5a8.5 8.5 0 0 1-12.4 7.5L3 20l1.1-4.3A8.5 8.5 0 1 1 20 11.5Z',
    stroke: 'currentColor',
    'stroke-width': '2',
    'stroke-linecap': 'round',
    'stroke-linejoin': 'round',
  });
  addEl(svg, 'path', {
    d: 'M9.3 8.8c.2-.4.4-.4.6-.4h.5c.2 0 .4.1.5.4l.7 1.6c.1.2 0 .4-.1.6l-.4.5c-.1.1-.1.3 0 .4.5.9 1.2 1.6 2.1 2.1.1.1.3.1.4 0l.5-.4c.2-.1.4-.2.6-.1l1.6.7c.3.1.4.3.4.5v.5c0 .3-.2.6-.5.8-.5.3-1.2.4-2 .2-1.8-.5-3.9-2.2-4.8-4.2-.4-.8-.3-1.5.1-2.2Z',
    fill: 'currentColor',
  });
  return svg;
}

export function iconPhone(size = 20): SVGSVGElement {
  const svg = createSvg(size, size);
  addEl(svg, 'path', {
    d: 'M22 16.92v3a2 2 0 0 1-2.18 2 19.8 19.8 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.12 4.18 2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.13.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.34 1.85.57 2.81.7A2 2 0 0 1 22 16.92Z',
    stroke: 'currentColor',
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

