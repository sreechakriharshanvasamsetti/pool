import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { BokehPass } from 'three/addons/postprocessing/BokehPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { R, HX, HZ, POCKETS } from './physics.js';
import { ENVS } from './data.js';
import * as TX from './textures.js';

const V = THREE.Vector3;
const std = o => new THREE.MeshStandardMaterial(o);
const phys = o => new THREE.MeshPhysicalMaterial(o);

function mesh(parent, geo, mat, x = 0, y = 0, z = 0, cast = false, receive = true) {
  const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = cast; m.receiveShadow = receive; parent.add(m); return m;
}
const box = (p, w, h, d, mat, x, y, z, round = 0, cast = false) =>
  mesh(p, round ? new RoundedBoxGeometry(w, h, d, 3, round) : new THREE.BoxGeometry(w, h, d), mat, x, y, z, cast);
const cyl = (p, r1, r2, h, mat, x, y, z, seg = 32) => mesh(p, new THREE.CylinderGeometry(r1, r2, h, seg), mat, x, y, z, true);

function dispose(root) {
  root.traverse(o => {
    o.geometry?.dispose();
    for (const m of [].concat(o.material || [])) { for (const v of Object.values(m)) if (v?.isTexture) v.dispose(); m.dispose(); }
    o.getRenderTarget?.().dispose();
  });
  root.removeFromParent();
}

// ---------- prisms in the table plane ----------
function prism(shape, y0, y1, bevel = 0) {
  const g = new THREE.ExtrudeGeometry(shape, { depth: y1 - y0 - bevel * 2, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 3, curveSegments: 40 });
  g.rotateX(-Math.PI / 2); g.translate(0, y0 + bevel, 0);
  return g;
}
const poly = pts => new THREE.Shape(pts.map(([x, z]) => new THREE.Vector2(x, -z)));

function frameShape() {
  const ox = HX + 0.19, oz = HZ + 0.19, r = 0.09, s = new THREE.Shape();
  s.moveTo(-ox + r, -oz); s.lineTo(ox - r, -oz); s.quadraticCurveTo(ox, -oz, ox, -oz + r); s.lineTo(ox, oz - r);
  s.quadraticCurveTo(ox, oz, ox - r, oz); s.lineTo(-ox + r, oz); s.quadraticCurveTo(-ox, oz, -ox, oz - r);
  s.lineTo(-ox, -oz + r); s.quadraticCurveTo(-ox, -oz, -ox + r, -oz);
  // inner opening: cushion backs, bulging round each pocket
  const ix = HX + 0.047, iz = HZ + 0.047, pts = [];
  const corners = [[-ix, -iz], [ix, -iz], [ix, iz], [-ix, iz]];
  for (let e = 0; e < 4; e++) {
    const [ax, az] = corners[e], [bx, bz] = corners[(e + 1) % 4], n = Math.ceil(Math.hypot(bx - ax, bz - az) / 0.008);
    for (let i = 0; i < n; i++) {
      let x = ax + (bx - ax) * i / n, z = az + (bz - az) * i / n;
      for (const p of POCKETS) {
        const rp = p.side ? 0.064 : 0.07, d = Math.hypot(x - p.x, z - p.z);
        if (d < rp) { x = p.x + (x - p.x) / d * rp; z = p.z + (z - p.z) / d * rp; }
      }
      pts.push(new THREE.Vector2(x, -z));
    }
  }
  s.holes.push(new THREE.Path(pts));
  return s;
}

function buildTable(look, texSize) {
  const g = new THREE.Group();
  const felt = TX.tex(TX.feltCanvases(Math.min(1024, texSize)), { repeat: [9, 9] });
  const weave = TX.normalMap(TX.feltCanvases(512), 1.4, [14, 14]);
  const feltMat = phys({ color: look.felt, map: felt, normalMap: weave, normalScale: new THREE.Vector2(0.35, 0.35), roughness: 0.93, sheen: 0.5, sheenRoughness: 0.55, sheenColor: new THREE.Color(look.felt).offsetHSL(0, 0, 0.18) });

  const slate = poly([[-HX - 0.05, -HZ - 0.05], [HX + 0.05, -HZ - 0.05], [HX + 0.05, HZ + 0.05], [-HX - 0.05, HZ + 0.05]]);
  for (const p of POCKETS) { const h = new THREE.Path(); h.absarc(p.x, -p.z, p.r * 0.86, 0, Math.PI * 2, true); slate.holes.push(h); }
  mesh(g, prism(slate, -0.04, 0), feltMat);

  // cushions: same nose lines and jaws as the collision segments
  const cush = feltMat.clone(); cush.color = new THREE.Color(look.cushion); cush.map = felt.clone(); cush.normalMap = null;
  const SC = 0.068, CC = 0.082;
  for (const s of [-1, 1]) for (const t of [-1, 1])
    mesh(g, prism(poly([[t * SC, s * HZ], [t * (HX - CC), s * HZ], [t * (HX - CC + 0.034), s * (HZ + 0.047)], [t * (SC - 0.014), s * (HZ + 0.05)]]), 0.001, 0.042, 0.007), cush).receiveShadow = false;
  for (const s of [-1, 1])
    mesh(g, prism(poly([[s * HX, -(HZ - CC)], [s * HX, HZ - CC], [s * (HX + 0.047), HZ - CC + 0.034], [s * (HX + 0.047), -(HZ - CC + 0.034)]]), 0.001, 0.042, 0.007), cush).receiveShadow = false;

  const [kind, a, b, metal, rough] = look.frame;
  const frameMap = kind === 'plain' ? null : TX.tex(TX.surface([kind, a, b], texSize), { repeat: [0.9, 0.9] });
  const frameMat = phys({ color: kind === 'plain' ? a : '#ffffff', map: frameMap, metalness: metal, roughness: Math.max(0.24, rough), clearcoat: 0.8, clearcoatRoughness: 0.22 });
  mesh(g, prism(frameShape(), -0.03, 0.052, 0.01), frameMat, 0, 0, 0, true);

  const trim = std({ color: look.trim, metalness: 1, roughness: 0.22 });
  const dia = new THREE.CircleGeometry(0.009, 4); dia.rotateX(-Math.PI / 2);
  for (const s of [-1, 1]) {
    for (const i of [-3, -2, -1, 1, 2, 3]) mesh(g, dia, trim, i * HX / 4, 0.0525, s * (HZ + 0.12));
    for (const i of [-1, 0, 1]) mesh(g, dia, trim, s * (HX + 0.12), 0.0525, i * HZ / 2);
    box(g, 0.9, 0.012, 0.004, trim, 0, -0.07, s * (HZ + 0.17));
  }

  const liner = std({ color: look.pocket, roughness: 0.65, side: THREE.DoubleSide });
  const dark = new THREE.MeshBasicMaterial({ color: '#020101' });
  for (const p of POCKETS) {
    const rp = p.side ? 0.062 : 0.068, mid = Math.atan2(p.x, p.z); // back of the pocket faces outward
    const arc = new THREE.CylinderGeometry(rp, rp * 0.75, 0.16, 32, 1, true, (p.side ? (p.z > 0 ? 0 : Math.PI) : mid) - Math.PI * 0.65, Math.PI * 1.3);
    mesh(g, arc, liner, p.x, -0.03, p.z);
    const rim = new THREE.TorusGeometry(rp, 0.007, 8, 32, Math.PI * 1.15); rim.rotateX(Math.PI / 2);
    const m = mesh(g, rim, trim, p.x, 0.05, p.z);
    const ang = p.side ? (p.z > 0 ? Math.PI / 2 : -Math.PI / 2) : Math.atan2(p.z, p.x);
    m.rotation.y = -(ang - Math.PI * 0.575);
    const cup = mesh(g, new THREE.CircleGeometry(rp * 0.85, 24), dark, p.x, -0.11, p.z); cup.rotation.x = -Math.PI / 2;
  }

  // brass corner castings, leather pocket nets, inlay line and chalk
  const brass = phys({ color: look.trim, metalness: 1, roughness: 0.18, clearcoat: 0.5 });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const ox = HX + 0.194, oz = HZ + 0.194, arm = 0.17, band = 0.055, rr = 0.09;
    const s = new THREE.Shape(), P2 = (x, z) => [sx * x, -sz * z];
    s.moveTo(...P2(ox - arm, oz)); s.lineTo(...P2(ox - rr, oz)); s.quadraticCurveTo(...P2(ox, oz), ...P2(ox, oz - rr));
    s.lineTo(...P2(ox, oz - arm)); s.lineTo(...P2(ox - band, oz - arm)); s.quadraticCurveTo(...P2(ox - band, oz - band), ...P2(ox - arm, oz - band));
    mesh(g, prism(s, 0.03, 0.057, 0.005), brass);
  }
  const net = std({ color: look.pocket, roughness: 0.8, wireframe: true });
  for (const p of POCKETS) mesh(g, new THREE.SphereGeometry(0.052, 14, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), net, p.x, -0.11, p.z).scale.y = 1.4;
  for (const s of [-1, 1]) {
    box(g, HX * 2 - 0.3, 0.001, 0.003, brass, 0, 0.0525, s * (HZ + 0.158));
    box(g, 0.003, 0.001, HZ * 2 - 0.3, brass, s * (HX + 0.158), 0.0525, 0);
  }
  const chalk = std({ color: '#2f6fb0', roughness: 1 });
  for (const [x, z] of [[-0.55, HZ + 0.12], [0.75, -HZ - 0.12]]) box(g, 0.024, 0.024, 0.024, chalk, x, 0.064, z, 0.003, true);

  const head = mesh(g, new THREE.PlaneGeometry(0.004, HZ * 2), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.16, depthWrite: false }), -HX / 2, 0.0006, 0);
  head.rotation.x = -Math.PI / 2;

  // apron (hollow, so pockets stay open) and legs
  for (const s of [-1, 1]) {
    box(g, HX * 2 - 0.1, 0.17, 0.05, frameMat, 0, -0.125, s * (HZ + 0.14), 0.012, true);
    box(g, 0.05, 0.17, HZ * 2 - 0.1, frameMat, s * (HX + 0.14), -0.125, 0, 0.012, true);
  }
  box(g, HX * 2, 0.03, HZ * 2 - 0.1, std({ color: '#0a0705' }), 0, -0.21, 0);
  const legMat = phys({ color: look.leg, roughness: 0.25, metalness: look.leg === '#ff2a8a' ? 0.6 : 0.15, clearcoat: 1 });
  for (const x of [-HX + 0.08, HX - 0.08]) for (const z of [-HZ + 0.02, HZ - 0.02]) {
    const top = -0.2, floor = -0.8, hh = top - floor, mid = (top + floor) / 2;
    if (look.legStyle === 'block') box(g, 0.19, hh, 0.19, legMat, x, mid, z, 0.02, true);
    else if (look.legStyle === 'blade') { const m = box(g, 0.26, hh, 0.06, legMat, x, mid, z, 0.02, true); m.rotation.y = Math.sign(x * z) * 0.75; }
    else {
      const prof = look.legStyle === 'claw'
        ? [[0.11, 0], [0.06, 0.06], [0.045, 0.2], [0.085, 0.42], [0.12, 0.5], [0.11, 0.6]]
        : [[0.06, 0], [0.085, 0.04], [0.05, 0.09], [0.07, 0.25], [0.11, 0.4], [0.065, 0.5], [0.1, 0.53], [0.1, 0.6]];
      mesh(g, new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(r, y)), 40), legMat, x, floor, z, true);
    }
    cyl(g, 0.075, 0.085, 0.025, trim, x, floor + 0.012, z);
  }
  return g;
}

// ---------- environments ----------
function buildEnv(env, texSize, reflections) {
  const g = new THREE.Group(), anim = [];
  const floorY = -0.8, W = 9, D = 7, H = 3.4;
  const [fk, fa, fb, fr] = env.floor;
  const floorMat = std({ map: TX.tex(TX.surface([fk, fa, fb], texSize, true), { repeat: [5, 4] }), roughness: fr, metalness: fk === 'grid' ? 0.4 : 0.05 });
  const mirror = reflections && fr < 0.2;
  if (mirror) {
    const rf = new Reflector(new THREE.PlaneGeometry(W * 2, D * 2), { textureWidth: 1024, textureHeight: 1024, color: 0x777777 });
    rf.rotation.x = -Math.PI / 2; rf.position.y = floorY - 0.002; g.add(rf);
    floorMat.transparent = true; floorMat.opacity = 0.82;
  }
  mesh(g, new THREE.PlaneGeometry(W * 2, D * 2), floorMat, 0, floorY, 0).rotation.x = -Math.PI / 2;

  const [wk, wa, wb] = env.wall;
  const wallMat = std({ color: wk === 'plain' ? wa : '#ffffff', map: wk === 'plain' ? null : TX.tex(TX.surface([wk, wa, wb], texSize), { repeat: [6, 1.6] }), roughness: wk === 'marble' ? 0.15 : 0.7 });
  const wall = (w, x, z, ry) => { const m = mesh(g, new THREE.PlaneGeometry(w, H), wallMat, x, floorY + H / 2, z); m.rotation.y = ry; return m; };
  if (env.id !== 'penthouse') wall(W * 2, 0, -D, 0);
  wall(W * 2, 0, D, Math.PI); wall(D * 2, -W, 0, Math.PI / 2); wall(D * 2, W, 0, -Math.PI / 2);

  const accent = std({ color: env.accent, metalness: 1, roughness: 0.25 });
  const glow = (c, i = 2.5) => std({ color: '#000', emissive: c, emissiveIntensity: i });
  const grain = TX.normalMap(TX.pattern('craters', '#808080', '#a0a0a0', 256, 256, 'hide'), 1.6, [3, 3]);
  const leather = phys({ normalMap: grain, color: env.id === 'penthouse' ? '#c9c4ba' : env.id === 'neon' ? '#15152a' : '#3a150c', roughness: 0.42, clearcoat: 0.4 });
  const wood = std({ color: '#2a150a', roughness: 0.3 });
  const chair = (x, z, ry) => {
    const c = new THREE.Group(); c.position.set(x, floorY, z); c.rotation.y = ry; g.add(c);
    box(c, 0.8, 0.22, 0.72, leather, 0, 0.34, 0, 0.08, true);
    box(c, 0.8, 0.6, 0.2, leather, 0, 0.7, -0.3, 0.09, true);
    for (const s of [-1, 1]) box(c, 0.18, 0.4, 0.74, leather, s * 0.46, 0.5, 0, 0.08, true);
    for (const sx of [-0.4, 0.4]) for (const sz of [-0.3, 0.3]) cyl(c, 0.025, 0.018, 0.22, wood, sx, 0.11, sz, 10);
  };
  const picture = (x, y, col) => { box(g, 1.1, 0.75, 0.04, accent, x, y, -D + 0.03); box(g, 1.0, 0.65, 0.02, std({ map: TX.tex(TX.pattern('galaxy', col, env.accent, 256, 160, col + x)), roughness: 0.6 }), x, y, -D + 0.055); };
  const chairs = () => { chair(-2.6, -2.1, 0.7); chair(2.6, -2.1, -0.7); chair(-3.4, 1.0, 1.9); chair(3.4, 1.0, -1.9); };

  if (env.id === 'club') {
    for (let x = -8; x <= 8; x += 2) box(g, 0.14, H, 0.08, wood, x, floorY + H / 2, -D + 0.05);
    box(g, W * 2, 0.08, 0.1, accent, 0, 0.35, -D + 0.06);
    picture(-3, 1.3, '#14301f'); picture(3, 1.3, '#301814'); picture(0, 1.4, '#141c30'); chairs();
    box(g, 2.2, 1.05, 0.5, wood, -5.5, floorY + 0.52, -D + 0.5, 0.04, true);
    for (let i = 0; i < 14; i++) cyl(g, 0.035, 0.05, 0.3, phys({ color: ['#3a6b2a', '#8a4a12', '#7a1420'][i % 3], roughness: 0.05, clearcoat: 1 }), -6.4 + i * 0.13, floorY + 1.2, -D + 0.45, 12);
    for (let i = 0; i < 6; i++) cyl(g, 0.012, 0.022, 1.45, wood, 5 + i * 0.16, floorY + 0.9, -D + 0.15, 8); // cue rack
    box(g, 1.2, 0.1, 0.16, accent, 5.4, floorY + 1.45, -D + 0.12);
  } else if (env.id === 'penthouse') {
    const sky = mesh(g, new THREE.PlaneGeometry(W * 2.4, H * 1.5), new THREE.MeshBasicMaterial({ map: TX.tex(TX.skylineCanvas()), fog: false }), 0, floorY + H / 2, -D - 0.6, false, false);
    sky.material.toneMapped = false;
    for (let x = -9; x <= 9; x += 1.8) box(g, 0.05, H, 0.08, std({ color: '#0b0d10', metalness: 0.8, roughness: 0.3 }), x, floorY + H / 2, -D);
    box(g, W * 2, 0.06, 0.1, accent, 0, floorY + 0.03, -D); chairs();
    box(g, 1.3, 0.06, 0.7, phys({ color: '#dde', roughness: 0.02, transparent: true, opacity: 0.35 }), -3.6, floorY + 0.42, -1.2, 0.02);
    for (const x of [-7.5, 7.5]) box(g, 0.08, H, 0.08, glow(env.accent, 1.6), x, floorY + H / 2, -D + 0.3);
  } else if (env.id === 'royal') {
    for (const x of [-6, -2.4, 2.4, 6]) {
      cyl(g, 0.17, 0.19, H, phys({ color: '#0c0b0a', roughness: 0.08, clearcoat: 1 }), x, floorY + H / 2, -D + 0.45);
      for (const y of [0.08, 0.2, H - 0.2, H - 0.08]) cyl(g, 0.23, 0.23, 0.07, accent, x, floorY + y, -D + 0.45);
    }
    box(g, W * 2, 0.05, 0.08, accent, 0, 0.3, -D + 0.05); box(g, W * 2, 0.05, 0.08, accent, 0, 1.8, -D + 0.05); chairs();
    const crystal = phys({ color: '#fff3d0', metalness: 0.9, roughness: 0.02, emissive: '#ffb84a', emissiveIntensity: 0.35 });
    const gem = new THREE.OctahedronGeometry(0.04);
    for (const cx of [-3.6, 0, 3.6]) for (let ring = 0; ring < 3; ring++) for (let i = 0; i < 18 - ring * 4; i++) {
      const a = i / (18 - ring * 4) * 6.283, r = 0.5 - ring * 0.14;
      mesh(g, gem, crystal, cx + Math.cos(a) * r, 2.2 - ring * 0.14, -3.2 + Math.sin(a) * r).scale.y = 2.2;
    }
  } else if (env.id === 'neon') {
    const bars = [];
    for (let i = -8; i <= 8; i++) bars.push(box(g, 0.05, 1.2 + (i & 1) * 1.2, 0.05, glow(i & 2 ? env.accent : env.accent2, 2), i, floorY + 1.4, -D + 0.1));
    for (const s of [-1, 1]) {
      box(g, W * 2, 0.04, 0.04, glow(env.accent), 0, floorY + 0.05, s * (D - 0.1));
      box(g, 0.04, 0.04, D * 2, glow(env.accent2), s * (W - 0.1), floorY + 0.05, 0);
    }
    const rings = [0, 1, 2].map(i => mesh(g, new THREE.TorusGeometry(1.1 + i * 0.35, 0.02, 8, 80), glow(i % 2 ? env.accent2 : env.accent, 2), 0, 1.4, -D + 0.3));
    anim.push(t => { bars.forEach((b, i) => b.material.emissiveIntensity = 1.2 + Math.sin(t * 2 + i * 0.7)); rings.forEach((r, i) => { r.scale.setScalar(1 + 0.05 * Math.sin(t + i)); r.rotation.z = t * 0.1 * (i - 1); }); });
    chairs();
  } else {
    const steel = std({ color: '#23252a', metalness: 0.9, roughness: 0.45 });
    for (const x of [-6, -2, 2, 6]) { box(g, 0.14, H, 0.14, steel, x, floorY + H / 2, -D + 0.25); box(g, 0.12, 0.16, D * 2, steel, x, floorY + H - 0.1, 0); }
    const pipe = std({ color: '#8a5a32', metalness: 1, roughness: 0.35 });
    for (const y of [1.9, 2.1]) cyl(g, 0.05, 0.05, W * 2, pipe, 0, y, -D + 0.2, 12).rotation.z = Math.PI / 2;
    for (let i = 0; i < 6; i++) cyl(g, 0.3, 0.3, 0.8, std({ color: '#3b2414', roughness: 0.6 }), -5 + (i % 3) * 0.65, floorY + 0.4 + (i > 2 ? 0.8 : 0), -D + 0.8, 20);
    picture(3.5, 1.1, '#1a0d08'); chairs();
  }

  // rug, ceiling beams, wainscot, sconces and a drinks table
  const rugColor = { club: '#4a0f14', penthouse: '#2b2f3a', royal: '#171008', neon: '#0b0b18', underground: '#33221a' }[env.id];
  const pile = TX.tex(TX.feltCanvases(512), { repeat: [6, 4] });
  const rug = (w, d, color, y) => { mesh(g, new THREE.PlaneGeometry(w, d), std({ color, map: pile, roughness: 1 }), 0, floorY + y, 0).rotation.x = -Math.PI / 2; };
  rug(4.6, 3.1, env.accent, 0.003); rug(4.5, 3.0, rugColor, 0.004); rug(3.7, 2.2, env.accent, 0.005); rug(3.64, 2.14, rugColor, 0.006);
  mesh(g, new THREE.PlaneGeometry(W * 2, D * 2), std({ color: env.wall[1], roughness: 0.9 }), 0, floorY + H, 0, false, false).rotation.x = Math.PI / 2;
  if (env.id === 'club' || env.id === 'royal') {
    const panel = phys({ color: env.id === 'club' ? '#2a1208' : '#100d0a', roughness: 0.25, clearcoat: 0.8 });
    for (let x = -8; x <= 8; x += 1.14) { box(g, 0.98, 0.72, 0.04, panel, x, floorY + 0.5, -D + 0.07, 0.015); box(g, 0.8, 0.54, 0.04, panel, x, floorY + 0.5, -D + 0.1, 0.015); }
    box(g, W * 2, 0.06, 0.12, accent, 0, floorY + 0.95, -D + 0.08);
  }
  const sconce = glow(env.accent2 || '#ffc27a', 3);
  for (const x of [-5.6, -1.7, 1.7, 5.6]) {
    mesh(g, new THREE.SphereGeometry(0.07, 16, 10), sconce, x, 1.55, -D + 0.22);
    box(g, 0.05, 0.22, 0.14, accent, x, 1.42, -D + 0.1);
  }
  const glass = phys({ color: '#ffffff', roughness: 0.02, transparent: true, opacity: 0.3, clearcoat: 1 });
  cyl(g, 0.28, 0.28, 0.035, wood, 2.75, floorY + 0.62, 1.15); cyl(g, 0.025, 0.04, 0.6, accent, 2.75, floorY + 0.31, 1.15); cyl(g, 0.18, 0.2, 0.03, accent, 2.75, floorY + 0.015, 1.15);
  for (const [dx, dz] of [[-0.09, 0.04], [0.08, -0.07]]) { cyl(g, 0.04, 0.032, 0.1, glass, 2.75 + dx, floorY + 0.69, 1.15 + dz, 20); cyl(g, 0.034, 0.03, 0.045, std({ color: '#b86a1c', roughness: 0.1 }), 2.75 + dx, floorY + 0.665, 1.15 + dz, 20); }

  // overhead billiard lamp with soft light shaft
  const shade = phys({ color: env.id === 'club' || env.id === 'underground' ? '#0f3a26' : '#0c0c10', metalness: 0.6, roughness: 0.2, side: THREE.DoubleSide, clearcoat: 1 });
  const lamp = new THREE.Group(); g.add(lamp);
  const lampGlow = glow('#ffe2b8', 3);
  const cone = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { c: { value: new THREE.Color('#ffd9a0') } },
    vertexShader: 'varying float h; varying vec3 n; varying vec3 v; void main(){h=uv.y; n=normalize(normalMatrix*normal); vec4 p=modelViewMatrix*vec4(position,1.); v=-p.xyz; gl_Position=projectionMatrix*p;}',
    fragmentShader: 'uniform vec3 c; varying float h; varying vec3 n; varying vec3 v; void main(){float f=pow(abs(dot(normalize(n),normalize(v))),2.); gl_FragColor=vec4(c, 0.045*h*h*f);}'
  });
  for (const x of [-0.75, 0, 0.75]) {
    mesh(lamp, new THREE.CylinderGeometry(0.06, 0.2, 0.14, 32, 1, true), shade, x, 1.32, 0, false, false);
    mesh(lamp, new THREE.CircleGeometry(0.15, 32), lampGlow, x, 1.27, 0, false, false).rotation.x = Math.PI / 2;
    mesh(lamp, new THREE.CylinderGeometry(0.004, 0.004, 0.55, 6), accent, x, 1.66, 0, false, false);
    mesh(lamp, new THREE.CylinderGeometry(0.15, 0.55, 1.2, 32, 1, true), cone, x, 0.67, 0, false, false);
  }
  box(lamp, 1.9, 0.03, 0.04, accent, 0, 1.93, 0);
  return { group: g, anim, lamp, lampGlow, cone };
}

/** HDR environment for reflections: bright panels well above 1.0 in a dim room. */
function envScene(env) {
  const s = new THREE.Scene(); s.background = new THREE.Color(env.fog);
  const panel = (w, h, color, i, x, y, z) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(i), side: THREE.DoubleSide }));
    m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m);
  };
  for (const x of [-1.6, 0, 1.6]) panel(0.9, 0.9, '#ffe6c4', 9, x, 3, 0);
  panel(10, 2.2, env.sky, 0.7, 0, 1.2, -5); panel(8, 1.4, env.sky, 0.3, 0, 0.8, 5);
  panel(3, 2.5, env.accent, 0.8, -5, 1, 1); panel(3, 2.5, env.accent2 || env.accent, 0.8, 5, 1, -1);
  panel(12, 12, env.floor[1], 0.6, 0, -3, 0);
  return s;
}

// ---------- cue ----------
export function buildCue(cue, size = 1024) {
  const g = new THREE.Group(), L = 1.45;
  const piece = (r0, r1, a, b, mat) => {
    const geo = new THREE.CylinderGeometry(r1, r0, b - a, 28, 1); geo.rotateZ(Math.PI / 2);
    return mesh(g, geo, mat, -(a + b) / 2, 0, 0, true);
  };
  const rad = d => 0.0063 + (0.0155 - 0.0063) * d / L;
  const seg = (a, b, mat) => piece(rad(b), rad(a), a, b, mat);
  const shaftKind = ['Carbon Fiber', 'Black Carbon', 'Neon Cyber', 'Plasma'].includes(cue.name) ? 'weave' : 'wood';
  const shaft = phys({ map: TX.tex(TX.pattern(shaftKind, cue.shaft, shaftKind === 'wood' ? '#6b3f1c' : '#55585f', size, 128, cue.id + 's')), roughness: 0.28, clearcoat: 0.8 });
  const bm = TX.tex(TX.pattern(cue.pat, cue.butt, cue.accent, size, 256, cue.id));
  const butt = phys({ map: bm, roughness: 0.18, metalness: cue.metal || 0, clearcoat: 1 });
  if (cue.glow) { butt.emissive = new THREE.Color('#fff'); butt.emissiveMap = TX.tex(TX.pattern(cue.pat, '#000000', cue.accent, size, 256, cue.id)); butt.emissiveIntensity = cue.glow; }
  const ring = std({ color: cue.accent, metalness: 0.95, roughness: 0.2 });
  seg(0, 0.008, std({ color: '#2f6fb0', roughness: 1 }));       // chalked leather tip
  seg(0.008, 0.03, std({ color: '#f1ead8', roughness: 0.3 }));  // ferrule
  seg(0.03, 0.8, shaft); seg(0.8, 0.815, ring); seg(0.815, 1.02, butt); seg(1.02, 1.03, ring);
  seg(1.03, 1.2, phys({ color: '#0d0b0a', roughness: 0.75 })); seg(1.2, 1.21, ring); seg(1.21, 1.42, butt); seg(1.42, L, ring);
  if (cue.gem) for (const d of [0.91, 1.31]) for (let i = 0; i < 6; i++) {
    const a = i * Math.PI / 3, m = mesh(g, new THREE.OctahedronGeometry(0.0045), phys({ color: cue.gem, roughness: 0, metalness: 0.6, emissive: cue.gem, emissiveIntensity: 0.3 }), -d, Math.sin(a) * rad(d), Math.cos(a) * rad(d));
    m.scale.x = 2;
  }
  return g;
}

// ---------- cue ball ----------
export function cueBallMaterial(s, size) {
  const map = TX.tex(TX.cueBallCanvas(s, size));
  const m = phys({ map, roughness: s.rough ?? 0.07, metalness: s.metal ?? 0, clearcoat: 1, clearcoatRoughness: 0.03 });
  if (s.glow) { m.emissive = new THREE.Color('#fff'); m.emissiveMap = TX.tex(TX.glowCanvas(s, size / 2)); m.emissiveIntensity = s.glow; }
  if (s.alpha) { m.transparent = true; m.opacity = s.alpha; }
  if (s.iridescent) { m.iridescence = 1; m.iridescenceIOR = 1.6; }
  return m;
}

const FX = { fire: ['#ff7a18', 0.35], frost: ['#cfefff', 0.02], spark: ['#8fd0ff', 0.0], plasma: ['#ff55ee', 0.1] };

export const PRESETS = {
  low:    { scale: 0.75, shadows: 512,  reflections: 'low',    textures: 512,  aa: false, ao: false, bloom: false, dof: false, post: false, fps: 60 },
  medium: { scale: 1,    shadows: 1024, reflections: 'medium', textures: 1024, aa: true,  ao: false, bloom: true,  dof: false, post: true,  fps: 60 },
  high:   { scale: 1,    shadows: 2048, reflections: 'high',   textures: 1024, aa: true,  ao: true,  bloom: true,  dof: false, post: true,  fps: 60 },
  ultra:  { scale: 1.5,  shadows: 4096, reflections: 'high',   textures: 2048, aa: true,  ao: true,  bloom: true,  dof: true,  post: true,  fps: 0 },
};

export class Renderer3D {
  constructor(el, gfx) {
    this.gl = new THREE.WebGLRenderer({ canvas: el, antialias: true, powerPreference: 'high-performance' });
    this.gl.shadowMap.enabled = true; this.gl.shadowMap.type = THREE.PCFSoftShadowMap;
    this.gl.toneMapping = THREE.ACESFilmicToneMapping; this.gl.toneMappingExposure = 1.3;
    RectAreaLightUniformsLib.init();
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(36, 1, 0.05, 60);
    this.look = new V(); this.camera.position.set(0, 2.4, 3);
    this.gfx = gfx; this.adapt = 1; this.balls = new Map(); this.drops = [];
    this.camMode = 'play'; this.orbit = { az: 0, el: 0.75, dist: 3.4 };
    this.scene.add(this.hemi = new THREE.HemisphereLight('#fff1e0', '#1a100a', 0.55));
    this.spots = [-0.62, 0.62].map(x => {
      const l = new THREE.SpotLight('#ffe2bd', 6, 6, 1.02, 0.85, 1.3);
      l.position.set(x, 1.5, 0.05); l.target.position.set(x, 0, 0); l.castShadow = true;
      l.shadow.bias = -0.0002; l.shadow.normalBias = 0.004; l.shadow.radius = 4; l.shadow.camera.near = 0.6; l.shadow.camera.far = 3;
      this.scene.add(l, l.target); return l;
    });
    this.area = new THREE.RectAreaLight('#ffe8cc', 1.6, 2.0, 0.35); this.area.position.set(0, 1.26, 0); this.area.rotation.x = -Math.PI / 2; this.scene.add(this.area);
    this.fill = new THREE.DirectionalLight('#c8d4ea', 0.9); this.fill.position.set(2, 2, 3); this.scene.add(this.fill);
    this.shadowDot = TX.tex(TX.softDot());
    this.initGuides(); this.initParticles();
  }

  setSettings(gfx) {
    this.gfx = gfx;
    for (const s of this.spots) {
      s.castShadow = gfx.shadows > 0;
      s.shadow.mapSize.setScalar(Math.min(gfx.shadows || 512, this.gl.capabilities.maxTextureSize));
      s.shadow.map?.dispose(); s.shadow.map = null;
    }
    this.scene.environmentIntensity = { low: 1.1, medium: 1.4, high: 1.6 }[gfx.reflections];
    this.buildComposer(); this.resize();
  }

  buildComposer() {
    this.composer?.dispose(); this.composer = null; this.bokeh = null;
    const g = this.gfx;
    if (!g.post) return;
    const c = this.composer = new EffectComposer(this.gl);
    c.addPass(new RenderPass(this.scene, this.camera));
    if (g.ao) { const ao = new GTAOPass(this.scene, this.camera, 2, 2); ao.updateGtaoMaterial({ radius: 0.12, distanceExponent: 1.5, thickness: 0.2 }); ao.blendIntensity = 0.85;
      // see-through things (light shafts, soft shadows, guides) must not count as solid geometry
      const hide = ao.overrideVisibility.bind(ao);
      ao.overrideVisibility = () => { hide(); this.scene.traverse(o => { if (o.material?.transparent && !o.material.map?.isRenderTargetTexture && o.visible) { ao._visibilityCache.set(o, true); o.visible = false; } }); };
      c.addPass(ao); }
    if (g.dof) c.addPass(this.bokeh = new BokehPass(this.scene, this.camera, { focus: 3, aperture: 0.0018, maxblur: 0.005 }));
    if (g.bloom) c.addPass(new UnrealBloomPass(new THREE.Vector2(256, 256), 0.16, 0.35, 1.0));
    c.addPass(new OutputPass());
    c.addPass(new ShaderPass({           // gentle grade and vignette
      uniforms: { tDiffuse: { value: null } },
      vertexShader: 'varying vec2 u; void main(){u=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: 'uniform sampler2D tDiffuse; varying vec2 u; void main(){vec3 c=texture2D(tDiffuse,u).rgb; c=(c-.5)*1.04+.5; float d=distance(u,vec2(.5)); c*=1.-.28*smoothstep(.35,.85,d); gl_FragColor=vec4(c*vec3(1.015,1.,.985),1.);}'
    }));
    if (g.aa) c.addPass(new SMAAPass());
  }

  resize() {
    const w = innerWidth, h = innerHeight;
    const pr = Math.min(2, devicePixelRatio) * this.gfx.scale * this.adapt;
    this.gl.setPixelRatio(pr); this.gl.setSize(w, h);
    this.composer?.setPixelRatio(pr); this.composer?.setSize(w, h);
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
  }

  setEnvironment(id) {
    const env = ENVS.find(e => e.id === id) || ENVS[0];
    if (this.env) dispose(this.env.group);
    this.env = buildEnv(env, Math.min(1024, this.gfx.textures), this.gfx.reflections === 'high');
    for (const x of [-4.5, 4.5]) { const l = new THREE.PointLight(env.sky, 9, 9, 1.6); l.position.set(x, 1.9, -4.6); this.env.group.add(l); }
    this.scene.add(this.env.group);
    this.envDef = env;
    this.scene.background = new THREE.Color(env.fog); this.scene.fog = new THREE.Fog(env.fog, 7, 18);
    this.hemi.intensity = env.amb * 1.7; this.hemi.color.set(env.sky);
    if (this.lampColor) this.setLamp(this.lampColor);
    this.captureReflections();
  }

  /** Renders the room itself, plus lamp softboxes, into the HDR map that every glossy surface reflects. */
  captureReflections() {
    const hidden = [this.table, this.cue, this.points, this.ghost, this.pocketMark, ...(this.lines || []), ...(this.balls?.values() || [])].filter(o => o?.visible);
    this.env.group.traverse(o => { if (o.isReflector && o.visible) hidden.push(o); });
    hidden.forEach(o => o.visible = false);
    const lamps = envScene(this.envDef);
    lamps.background = null;
    // keep the bright overhead panels; the room itself now supplies walls and floor
    
    const boxes = lamps.children.filter(m => m.position.y > 2);
    this.scene.add(...boxes);
    this.scene.environment = null;
    const pm = new THREE.PMREMGenerator(this.gl);
    this.envRT?.dispose(); this.envRT = pm.fromScene(this.scene, 0.015, 0.1, 30); this.scene.environment = this.envRT.texture;
    pm.dispose(); this.scene.remove(...boxes);
    for (const m of [...boxes, ...lamps.children]) { m.geometry.dispose(); m.material.dispose(); }
    hidden.forEach(o => o.visible = true);
  }

  setLamp(c) {
    this.lampColor = c;
    for (const s of this.spots) s.color.set(c);
    this.area.color.set(c); this.env?.lampGlow.emissive.set(c); this.env?.cone.uniforms.c.value.set(c);
  }

  setTable(look) { if (this.table) dispose(this.table); this.table = buildTable(look, this.gfx.textures); this.scene.add(this.table); this.setLamp(look.lamp); }

  setCue(cue) { const vis = this.cue?.visible ?? false; if (this.cue) dispose(this.cue); this.cue = buildCue(cue, Math.min(1024, this.gfx.textures)); this.cue.visible = vis; this.scene.add(this.cue); }

  setBalls(list, skin) {
    for (const m of this.balls.values()) { dispose(m.shadow); dispose(m); }
    this.balls.clear(); this.drops = []; this.skin = skin;
    const seg = this.gfx.textures > 512 ? 64 : 32, size = Math.min(1024, this.gfx.textures);
    for (const b of list) {
      const mat = b.n === 0 ? cueBallMaterial(skin, size)
        : phys({ map: TX.tex(TX.objectBallCanvas(b.n, size)), roughness: 0.09, clearcoat: 1, clearcoatRoughness: 0.025 });
      const m = mesh(this.scene, new THREE.SphereGeometry(R, seg, seg / 2), mat, b.x, R, b.z, true);
      m.quaternion.setFromEuler(new THREE.Euler(Math.random() * 0.6 - 0.3, Math.PI / 2 + Math.random() - 0.5, -0.9 + Math.random() * 0.4));
      m.shadow = mesh(this.scene, new THREE.PlaneGeometry(R * 3, R * 3), new THREE.MeshBasicMaterial({ map: this.shadowDot, transparent: true, opacity: 0.6, depthWrite: false }), b.x, 0.001, b.z, false, false);
      m.shadow.rotation.x = -Math.PI / 2;
      this.balls.set(b.n, m);
    }
  }

  /** Copy physics state into meshes; dtSim is the simulated time just elapsed. */
  sync(list, dtSim) {
    const axis = new V();
    for (const b of list) {
      const m = this.balls.get(b.n); if (!m) continue;
      if (b.potted) {
        m.shadow.visible = false;
        if (m.visible && !this.drops.some(d => d.m === m)) this.drops.push({ m, p: POCKETS[b.pocket], t: 0 });
        continue;
      }
      this.drops = this.drops.filter(d => d.m !== m);
      m.visible = m.shadow.visible = true;
      m.position.set(b.x, R, b.z); m.shadow.position.set(b.x, 0.001, b.z);
      const w = Math.hypot(b.wx, b.wy, b.wz);
      if (w && dtSim) m.rotateOnWorldAxis(axis.set(b.wx / w, b.wy / w, b.wz / w), w * dtSim);
    }
  }

  initGuides() {
    const mk = (color, opacity) => { const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new V(), new V()]), new THREE.LineBasicMaterial({ color, transparent: true, opacity, depthTest: false })); l.renderOrder = 5; l.frustumCulled = false; this.scene.add(l); return l; };
    this.lines = [mk('#ffffff', 0.85), mk('#ffe08a', 0.9), mk('#9fd8ff', 0.6), mk('#ffffff', 0.35)];
    const ring = (r, color) => { const m = new THREE.Mesh(new THREE.RingGeometry(r * 0.86, r, 40), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.85, depthTest: false, side: THREE.DoubleSide })); m.rotation.x = -Math.PI / 2; m.renderOrder = 5; this.scene.add(m); return m; };
    this.ghost = ring(R, '#ffffff'); this.pocketMark = ring(0.075, '#58ff9a');
    this.hideGuides();
  }
  line(i, a, b) { const l = this.lines[i]; l.geometry.setFromPoints([new V(a[0], R, a[1]), new V(b[0], R, b[1])]); l.visible = true; }
  hideGuides() { this.lines.forEach(l => l.visible = false); this.ghost.visible = this.pocketMark.visible = false; }

  placeCue(cueBall, angle, pull, side = 0, top = 0) {
    const c = this.cue; c.visible = true;
    const d = new V(Math.cos(angle), 0, Math.sin(angle)), right = new V(-d.z, 0, d.x);
    c.position.set(cueBall.x, R, cueBall.z).addScaledVector(d, -(R + 0.012 + pull * 0.28)).addScaledVector(right, side * R * 0.5);
    c.position.y += top * R * 0.5;
    c.rotation.set(0, -angle, 0); c.rotateZ(-0.085);
  }

  initParticles() {
    const n = 140;
    this.parts = Array.from({ length: n }, () => ({ life: 0, v: new V() }));
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3).fill(-9), 3));
    this.points = new THREE.Points(geo, new THREE.PointsMaterial({ size: 0.02, map: TX.tex(TX.softDot('#ffffff')), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    this.points.frustumCulled = false; this.scene.add(this.points); this.pi = 0;
  }

  effects(dt, time, cueState) {
    const m = this.balls.get(0), s = this.skin;
    if (m && s) {
      if (s.anim === 'hue') { m.material.color.setHSL((time * 0.12) % 1, 0.55, 0.72); if (s.glow) m.material.emissive.setHSL((time * 0.12) % 1, 0.8, 0.5); }
      if (s.anim === 'scroll') { m.material.map.offset.x = time * 0.05; if (m.material.emissiveMap) m.material.emissiveMap.offset.x = time * 0.05; }
    }
    const fx = s && FX[s.fx], speed = cueState ? Math.hypot(cueState.vx, cueState.vz) : 0;
    if (fx && m?.visible && Math.random() < Math.min(1, 0.12 + speed)) {
      const p = this.parts[this.pi = (this.pi + 1) % this.parts.length];
      p.life = 0.35 + Math.random() * 0.3; p.i = this.pi;
      p.pos = m.position.clone().add(new V(Math.random() - .5, Math.random() - .3, Math.random() - .5).multiplyScalar(R * 2));
      p.v.set((Math.random() - .5) * 0.08, fx[1] * Math.random(), (Math.random() - .5) * 0.08);
      this.points.material.color.set(fx[0]);
    }
    const a = this.points.geometry.attributes.position;
    this.parts.forEach((p, i) => {
      if (p.life > 0) { p.life -= dt; p.pos.addScaledVector(p.v, dt); a.setXYZ(i, p.pos.x, p.pos.y, p.pos.z); } else a.setXYZ(i, 0, -9, 0);
    });
    a.needsUpdate = true;
    for (const d of this.drops) {
      d.t += dt; const k = Math.min(1, d.t * 4);
      d.m.position.x += (d.p.x - d.m.position.x) * Math.min(1, dt * 14); d.m.position.z += (d.p.z - d.m.position.z) * Math.min(1, dt * 14);
      d.m.position.y = R - k * k * 0.12; if (d.t > 0.35) d.m.visible = false;
    }
    this.env?.anim.forEach(f => f(time));
  }

  // ---------- cameras ----------
  /** Distance along `dir` at which the whole table fits, leaving room for the HUD. */
  fitDistance(dir, up) {
    const probe = this.camera.clone(), pts = [];
    for (const x of [-1, 1]) for (const z of [-1, 1]) pts.push(new V(x * (HX + 0.2), 0.05, z * (HZ + 0.2)));
    let lo = 1, hi = 14;
    for (let i = 0; i < 18; i++) {
      const d = (lo + hi) / 2;
      probe.position.copy(dir).multiplyScalar(d); probe.up.copy(up); probe.lookAt(0, 0, 0); probe.updateMatrixWorld();
      const fits = pts.every(p => { const q = p.clone().project(probe); return Math.abs(q.x) < 0.9 && Math.abs(q.y) < 0.74; });
      if (fits) hi = d; else lo = d;
    }
    return hi;
  }

  updateCamera(dt, time, focus) {
    const cam = this.camera, pos = new V(), tgt = new V(), up = new V(0, 1, 0);
    const portrait = cam.aspect < 0.85;
    let ease = 4;
    let mode = this.camMode;
    if (mode === 'menu') {
      const a = time * 0.06; pos.set(Math.sin(a) * 2.9, 1.25, Math.cos(a) * 2.9); tgt.set(0, 0, 0); ease = 2;
    } else if (mode === 'intro') {
      const k = Math.min(1, this.introT / 4.5), e = k * k * (3 - 2 * k), a = -1.9 + e * 1.9;
      const dir = new V(0, 0.8, 0.6).normalize(), end = this.fitDistance(dir, up);
      pos.set(Math.sin(a) * (4.6 - e * (4.6 - end * 0.6)), 1.7 + e * (end * 0.8 - 1.7), Math.cos(a) * (4.6 - e * (4.6 - end * 0.6))); ease = 8;
      this.introT += dt;
    } else if (mode === 'top') {
      const dir = new V(0, 1, 0.001).normalize(); up.set(portrait ? 1 : 0, 0, portrait ? 0 : -1);
      pos.copy(dir).multiplyScalar(this.fitDistance(dir, up));
    } else if (mode === 'free') {
      const o = this.orbit;
      pos.set(Math.sin(o.az) * Math.cos(o.el), Math.sin(o.el), Math.cos(o.az) * Math.cos(o.el)).multiplyScalar(o.dist); ease = 9;
    } else if ((mode === 'close' || mode === 'replay') && focus) {
      tgt.set(focus.x, 0, focus.z);
      const vx = focus.vx || 0.01, vz = focus.vz || 0, l = Math.hypot(vx, vz) || 1;
      if (mode === 'replay' && l > 0.05) pos.set(focus.x - vx / l * 0.75, 0.48, focus.z - vz / l * 0.75);
      else pos.set(focus.x * 0.6, 0.75, focus.z + 0.85);
      ease = 2.6;
    } else {
      const dir = portrait ? new V(-0.66, 0.75, 0).normalize() : new V(0, 0.8, 0.6).normalize();
      pos.copy(dir).multiplyScalar(this.fitDistance(dir, up));
    }
    const k = 1 - Math.exp(-dt * ease);
    cam.position.lerp(pos, k); this.look.lerp(tgt, k); cam.up.lerp(up, k).normalize(); cam.lookAt(this.look);
    if (this.env) this.env.lamp.visible = cam.position.y < 1.2; // never let the lamp hide the table
    if (this.bokeh) this.bokeh.uniforms.focus.value = cam.position.distanceTo(this.look);
  }

  tablePoint(cx, cy) {
    const ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2(cx / innerWidth * 2 - 1, 1 - cy / innerHeight * 2), this.camera);
    const p = ray.ray.intersectPlane(new THREE.Plane(new V(0, 1, 0), -R), new V());
    return p && { x: p.x, z: p.z };
  }

  render() { this.composer ? this.composer.render() : this.gl.render(this.scene, this.camera); }
}

/** Small rotating 3D preview used by the collection screens. */
export class Preview {
  constructor() {
    this.canvas = document.createElement('canvas'); this.canvas.className = 'preview';
    const gl = this.gl = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, alpha: true });
    gl.setPixelRatio(Math.min(2, devicePixelRatio)); gl.toneMapping = THREE.ACESFilmicToneMapping;
    this.scene = new THREE.Scene(); this.camera = new THREE.PerspectiveCamera(30, 1.4, 0.01, 30);
    const pm = new THREE.PMREMGenerator(gl); this.scene.environment = pm.fromScene(envScene(ENVS[0]), 0.02).texture; pm.dispose();
    const l = new THREE.DirectionalLight('#fff', 1.6); l.position.set(1, 2, 2); this.scene.add(l, new THREE.AmbientLight('#fff', 0.35));
    this.rx = 0.35; this.ry = 0;
    let last = null;
    this.canvas.onpointerdown = e => { last = [e.clientX, e.clientY]; this.canvas.setPointerCapture(e.pointerId); };
    this.canvas.onpointermove = e => { if (!last) return; this.ry += (e.clientX - last[0]) * 0.012; this.rx += (e.clientY - last[1]) * 0.012; last = [e.clientX, e.clientY]; };
    this.canvas.onpointerup = () => last = null;
  }
  show(kind, item) {
    if (this.obj) dispose(this.obj);
    this.kind = kind;
    this.obj = new THREE.Group();
    if (kind === 'ball') { mesh(this.obj, new THREE.SphereGeometry(1, 64, 32), cueBallMaterial(item, 1024)); this.camera.position.set(0, 0, 4.6); }
    else if (kind === 'cue') { const c = buildCue(item); c.position.x = 0.72; this.obj.add(c); this.camera.position.set(0, 0, 2.0); this.rx = 0.2; }
    else { this.obj.add(buildTable(item, 512)); this.camera.position.set(0, 0, 6); this.rx = 0.7; }
    this.scene.add(this.obj);
  }
  tick(dt) {
    if (!this.canvas.isConnected || !this.obj) return;
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight;
    if (this.canvas.width !== Math.floor(w * this.gl.getPixelRatio())) { this.gl.setSize(w, h, false); this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); }
    this.ry += dt * 0.5;
    if (this.kind === 'cue') this.obj.rotation.set(this.ry, 0, 0.12);
    else this.obj.rotation.set(this.rx, this.ry, 0, 'XYZ');
    this.gl.render(this.scene, this.camera);
  }
}
