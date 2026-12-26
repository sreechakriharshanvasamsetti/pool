import * as THREE from 'three';

let seed = 1;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const reseed = s => { seed = [...s].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 2147483646, 7) + 1; };
const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };

export function tex(c, { srgb = true, repeat } = {}) {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (repeat) t.repeat.set(...repeat);
  t.anisotropy = 8;
  return t;
}

/** Draws one of the procedural patterns: background `a`, detail `b`. */
export function pattern(kind, a, b, w = 1024, h = 512, key = kind + a + b) {
  reseed(key);
  const c = canvas(w, h), g = c.getContext('2d');
  g.fillStyle = a; g.fillRect(0, 0, w, h);
  g.strokeStyle = g.fillStyle = b;
  const u = w / 1024;
  const dot = (x, y, r, al = 1) => { g.globalAlpha = al; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
  const wiggle = (x, y, n, s, lw, al) => {
    g.globalAlpha = al; g.lineWidth = lw; g.beginPath(); g.moveTo(x, y);
    let d = rnd() * 7;
    for (let i = 0; i < n; i++) { d += (rnd() - 0.5) * 1.6; x += Math.cos(d) * s; y += Math.sin(d) * s; g.lineTo(x, y); }
    g.stroke();
  };
  switch (kind) {
    case 'wood':
      for (let i = 0; i < 260; i++) {
        const y = rnd() * h, amp = 4 + rnd() * 14, f = 0.004 + rnd() * 0.01, ph = rnd() * 7;
        g.globalAlpha = 0.08 + rnd() * 0.3; g.lineWidth = 0.6 + rnd() * 3 * u; g.beginPath();
        for (let x = 0; x <= w; x += 8) g.lineTo(x, y + Math.sin(x * f / u + ph) * amp * u);
        g.stroke();
      }
      break;
    case 'marble': for (let i = 0; i < 70; i++) wiggle(rnd() * w, rnd() * h, 60, 14 * u, (i % 9 ? 1 : 4) * u, 0.15 + rnd() * 0.45); break;
    case 'cracks': for (let i = 0; i < 90; i++) wiggle(rnd() * w, rnd() * h, 14, 18 * u, (1 + rnd() * 3) * u, 0.85); break;
    case 'bolts': for (let i = 0; i < 26; i++) { const x = rnd() * w, y = rnd() * h; g.shadowColor = b; g.shadowBlur = 14 * u; wiggle(x, y, 22, 16 * u, (1 + rnd() * 4) * u, 1); } break;
    case 'blobs': case 'craters':
      for (let i = 0; i < (kind === 'craters' ? 260 : 120); i++) {
        const x = rnd() * w, y = rnd() * h, r = (4 + rnd() ** 3 * 70) * u;
        const gr = g.createRadialGradient(x, y, 0, x, y, r);
        gr.addColorStop(0, kind === 'craters' ? '#0006' : b); gr.addColorStop(0.75, kind === 'craters' ? b : b + '55'); gr.addColorStop(1, b + '00');
        g.fillStyle = gr; dot(x, y, r, 0.75);
      }
      break;
    case 'galaxy':
      for (let i = 0; i < 40; i++) {
        const x = rnd() * w, y = rnd() * h, r = (50 + rnd() * 170) * u, col = [b, '#3b6bff', '#ff4fa8'][i % 3];
        const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, col + '66'); gr.addColorStop(1, col + '00');
        g.fillStyle = gr; dot(x, y, r);
      }
      g.fillStyle = '#fff'; for (let i = 0; i < 900; i++) dot(rnd() * w, rnd() * h, rnd() ** 4 * 3 * u + 0.4, rnd());
      break;
    case 'flame':
      for (let i = 0; i < 90; i++) {
        const x = rnd() * w, hh = (0.2 + rnd() * 0.6) * h, ww = (10 + rnd() * 40) * u;
        g.globalAlpha = 0.5; g.fillStyle = i % 3 ? b : '#ffd23a'; g.beginPath(); g.moveTo(x - ww, h);
        g.quadraticCurveTo(x - ww / 3, h - hh * 0.6, x + (rnd() - 0.5) * 60 * u, h - hh); g.quadraticCurveTo(x + ww, h - hh * 0.4, x + ww, h); g.fill();
      }
      break;
    case 'facets': case 'scales': {
      const s = (kind === 'scales' ? 36 : 80) * u;
      for (let y = -s, r = 0; y < h + s; y += s * 0.7, r++) for (let x = -s; x < w + s; x += s) {
        const ox = x + (r % 2) * s / 2; g.globalAlpha = rnd() * 0.55; g.beginPath();
        if (kind === 'scales') { g.arc(ox, y, s * 0.55, 0, Math.PI); g.lineWidth = 3 * u; g.globalAlpha = 0.8; g.stroke(); }
        else { g.moveTo(ox, y - s * 0.6); g.lineTo(ox + s * 0.55, y); g.lineTo(ox, y + s * 0.6); g.lineTo(ox - (rnd() * s), y); g.fill(); }
      }
      break;
    }
    case 'circuit':
      g.lineWidth = 3 * u;
      for (let i = 0; i < 130; i++) {
        let x = (rnd() * 40 | 0) * w / 40, y = (rnd() * 20 | 0) * h / 20; g.beginPath(); g.moveTo(x, y);
        for (let k = 0; k < 3; k++) { if (k % 2) y += (rnd() * 6 - 3 | 0) * h / 20; else x += (rnd() * 8 - 4 | 0) * w / 40; g.lineTo(x, y); }
        g.stroke(); dot(x, y, 5 * u);
      }
      break;
    case 'weave': {
      const s = 14 * u;
      for (let y = 0, r = 0; y < h; y += s, r++) for (let x = 0, k = 0; x < w; x += s, k++) { g.globalAlpha = (r + k) % 2 ? 0.55 : 0.15; g.fillRect(x, y, s - 1, s - 1); }
      break;
    }
    case 'swirl': for (let i = 0; i < 16; i++) { g.strokeStyle = `hsl(${i * 47},90%,70%)`; if (b === '#fff0a8') g.strokeStyle = b; g.globalAlpha = 0.45; g.lineWidth = (8 + rnd() * 30) * u; g.beginPath(); for (let x = 0; x <= w; x += 16) g.lineTo(x, (i / 16) * h + Math.sin(x / w * 12.566 + i) * 50 * u); g.stroke(); } break;
    case 'rings': g.lineWidth = 12 * u; g.shadowColor = b; g.shadowBlur = 24 * u; for (const y of [0.22, 0.5, 0.78]) g.strokeRect(-20, h * y, w + 40, 1); for (let x = 0; x < w; x += w / 4) g.strokeRect(x, 0, 1, h); break;
    case 'stripes': for (let x = -h; x < w; x += 128 * u) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x + 60 * u, 0); g.lineTo(x + 60 * u + h, h); g.lineTo(x + h, h); g.fill(); } break;
    case 'dots': for (const [x, y] of [[0, .5], [.25, .5], [.5, .5], [.75, .5], [.12, .02], [.62, .98]]) dot(x * w, y * h, 13 * u); break;
    case 'crown': for (let x = 0; x < w; x += w / 4) { const y = h / 2; g.globalAlpha = 1; g.beginPath(); [[-50, 30], [-60, -30], [-25, 0], [0, -45], [25, 0], [60, -30], [50, 30]].forEach(([i, j]) => g.lineTo(x + w / 8 + i * u, y + j * u)); g.fill(); g.fillRect(0, h * 0.28, w, 8 * u); g.fillRect(0, h * 0.71, w, 8 * u); } break;
  }
  g.globalAlpha = 1;
  return c;
}

const BALL_COLORS = ['', '#f4b400', '#1346b0', '#d21f1f', '#4b1d86', '#f26a10', '#0f7a45', '#7a1420', '#111111'];

export function objectBallCanvas(n, size) {
  const w = size, h = size / 2, c = canvas(w, h), g = c.getContext('2d'), col = BALL_COLORS[n > 8 ? n - 8 : n];
  g.fillStyle = n > 8 ? '#f3eedd' : col; g.fillRect(0, 0, w, h);
  if (n > 8) { g.fillStyle = col; g.fillRect(0, h * 0.24, w, h * 0.52); }
  for (const x of [0.25, 0.75]) {
    g.fillStyle = '#f5f1e3'; g.beginPath(); g.arc(x * w, h / 2, h * 0.17, 0, 7); g.fill();
    g.fillStyle = '#111'; g.font = `bold ${h * (n > 9 ? 0.19 : 0.23)}px Georgia`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(n, x * w, h * 0.51);
    if (n === 6 || n === 9) g.fillRect(x * w - h * 0.06, h * 0.61, h * 0.12, h * 0.018);
  }
  // faint scuffs so highlights break up like on a used ball
  reseed('ball' + n); g.fillStyle = '#fff';
  for (let i = 0; i < 500; i++) { g.globalAlpha = rnd() * 0.09; g.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 2, 1); }
  return c;
}

export const cueBallCanvas = (skin, size) => pattern(skin.pat, skin.c1, skin.c2, size, size / 2, skin.id);
/** Emissive map: the detail colour on black. */
export const glowCanvas = (skin, size) => pattern(skin.pat, '#000000', skin.c2, size, size / 2, skin.id);

export function feltCanvases(size) {
  reseed('felt');
  const c = canvas(size, size), g = c.getContext('2d'), img = g.createImageData(size, size);
  for (let i = 0; i < img.data.length; i += 4) {
    const x = (i / 4) % size, y = (i / 4) / size | 0;
    const v = 214 + (rnd() - 0.5) * 60 + ((x + y) % 4 < 2 ? 8 : -8);
    img.data[i] = img.data[i + 1] = img.data[i + 2] = v; img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  return c;
}

export function softDot(color = '#000000') {
  const c = canvas(64, 64), g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 2, 32, 32, 32);
  gr.addColorStop(0, color + 'ff'); gr.addColorStop(0.45, color + '99'); gr.addColorStop(1, color + '00');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  return c;
}

/** Tangent-space normal map from the brightness of a canvas. */
export function normalMap(src, strength = 2, repeat) {
  const w = src.width, h = src.height, from = src.getContext('2d').getImageData(0, 0, w, h).data;
  const c = canvas(w, h), g = c.getContext('2d'), img = g.createImageData(w, h);
  const at = (x, y) => from[(((y + h) % h) * w + ((x + w) % w)) * 4] / 255;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const dx = (at(x - 1, y) - at(x + 1, y)) * strength, dy = (at(x, y + 1) - at(x, y - 1)) * strength, l = Math.hypot(dx, dy, 1), i = (y * w + x) * 4;
    img.data[i] = (dx / l + 1) * 127.5; img.data[i + 1] = (dy / l + 1) * 127.5; img.data[i + 2] = (1 / l + 1) * 127.5; img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  return tex(c, { srgb: false, repeat });
}

/** Grain built per pixel: distorted growth rings plus fine pores, optionally cut into planks. */
function woodCanvas(a, b, size, planks) {
  reseed('grain' + a + b);
  const grid = Array.from({ length: 4096 }, rnd);
  const noise = (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, v = (i, j) => grid[((i & 63) << 6) | (j & 63)];
    const u = fx * fx * (3 - 2 * fx), t = fy * fy * (3 - 2 * fy);
    return (v(xi, yi) * (1 - u) + v(xi + 1, yi) * u) * (1 - t) + (v(xi, yi + 1) * (1 - u) + v(xi + 1, yi + 1) * u) * t;
  };
  const hex = s => [1, 3, 5].map(i => parseInt(s.slice(i, i + 2), 16)), ca = hex(a), cb = hex(b);
  const c = canvas(size, size), g = c.getContext('2d'), img = g.createImageData(size, size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const u = x / size, v = y / size, row = planks ? Math.floor(v * 8) : 0;
    const warp = noise(u * 4 + row * 7, v * 12) * 2.2 + noise(u * 16, v * 48) * 0.35;
    const ring = Math.pow(Math.abs(Math.sin((v * 26 + warp + row * 1.7) * Math.PI)), 3);
    const pore = noise(u * 64, v * 640) > 0.68 ? 0.22 : 0;
    let k = Math.min(1, ring * 0.55 + pore + noise(u * 2, v * 6 + row) * 0.35), shade = planks ? 0.85 + grid[row * 31] * 0.3 : 1;
    if (planks && (v * 8 % 1 < 0.012 || (u + grid[row * 57]) % 0.5 < 0.002)) shade = 0.35;
    const i = (y * size + x) * 4;
    for (let j = 0; j < 3; j++) img.data[i + j] = (ca[j] * (1 - k) + cb[j] * k) * shade;
    img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  return c;
}

export function surface(def, size, planks) {       // [pattern, a, b]
  const [kind, a, b] = def;
  if (kind === 'wood') return woodCanvas(a, b, size, planks);
  if (kind === 'brick') {
    reseed('brick');
    const c = canvas(size, size), g = c.getContext('2d'); g.fillStyle = b; g.fillRect(0, 0, size, size);
    const bh = size / 16, bw = size / 8;
    for (let r = 0; r < 16; r++) for (let i = -1; i < 9; i++) {
      g.fillStyle = a; g.fillRect(i * bw + (r % 2) * bw / 2 + 2, r * bh + 2, bw - 4, bh - 4);
      g.fillStyle = `rgba(0,0,0,${rnd() * 0.5})`; g.fillRect(i * bw + (r % 2) * bw / 2 + 2, r * bh + 2, bw - 4, bh - 4);
    }
    return c;
  }
  if (kind === 'grid') {
    const c = canvas(size, size), g = c.getContext('2d'); g.fillStyle = a; g.fillRect(0, 0, size, size);
    g.strokeStyle = b; g.lineWidth = 3; for (let i = 0; i <= size; i += size / 4) { g.strokeRect(i, -5, 0, size + 10); g.strokeRect(-5, i, size + 10, 0); }
    return c;
  }
  return pattern(kind, a, b, size, size);
}

export function skylineCanvas() {
  reseed('city');
  const c = canvas(2048, 512), g = c.getContext('2d'), gr = g.createLinearGradient(0, 0, 0, 512);
  gr.addColorStop(0, '#050817'); gr.addColorStop(0.7, '#1b2448'); gr.addColorStop(1, '#40304f');
  g.fillStyle = gr; g.fillRect(0, 0, 2048, 512);
  for (let layer = 0; layer < 3; layer++) for (let x = 0; x < 2048; ) {
    const w = 30 + rnd() * 90, h = 60 + rnd() * (120 + layer * 60);
    g.fillStyle = ['#141b36', '#0d1226', '#070a16'][layer]; g.fillRect(x, 512 - h, w, h);
    for (let yy = 512 - h + 8; yy < 505; yy += 11) for (let xx = x + 5; xx < x + w - 6; xx += 9)
      if (rnd() < 0.22) { g.fillStyle = rnd() < 0.7 ? '#ffd48a' : '#9fc8ff'; g.fillRect(xx, yy, 3, 5); }
    x += w + rnd() * 16;
  }
  return c;
}
