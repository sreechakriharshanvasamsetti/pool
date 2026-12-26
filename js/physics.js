// Fixed-step billiards solver. Table plane is x (length) / z (width), metres, seconds.
export const R = 0.028575, HX = 1.27, HZ = 0.635, DT = 1 / 1000, G = 9.81;
const MU_SLIDE = 0.2, MU_ROLL = 0.011, SPIN_DECAY = 11, E_BALL = 0.95, MU_BALL = 0.05,
  E_RAIL = 0.82, MU_RAIL = 0.18;

export const POCKETS = [];
for (const z of [-1, 1]) {
  for (const x of [-1, 1]) POCKETS.push({ x: x * (HX + 0.022), z: z * (HZ + 0.022), r: 0.06, side: false });
  POCKETS.push({ x: 0, z: z * (HZ + 0.045), r: 0.058, side: true });
}
const CC = 0.082, SC = 0.068; // corner / side cut-back of the cushion nose
export const SEGMENTS = [];
function seg(x1, z1, x2, z2) { SEGMENTS.push({ x1, z1, x2, z2 }); }
for (const s of [-1, 1]) {
  for (const t of [-1, 1]) {
    seg(t * SC, s * HZ, t * (HX - CC), s * HZ);                          // long rail nose
    seg(t * SC, s * HZ, t * (SC - 0.014), s * (HZ + 0.05));              // side jaw
    seg(t * (HX - CC), s * HZ, t * (HX - CC + 0.034), s * (HZ + 0.045)); // corner jaw (long)
    seg(s * HX, t * (HZ - CC), s * (HX + 0.045), t * (HZ - CC + 0.034)); // corner jaw (short)
  }
  seg(s * HX, -(HZ - CC), s * HX, HZ - CC);                              // short rail nose
}

export const makeBall = (n, x, z) => ({ n, x, z, vx: 0, vz: 0, wx: 0, wy: 0, wz: 0, potted: false, pocket: -1 });
export const cloneBalls = balls => balls.map(b => ({ ...b }));
export const moving = balls => balls.some(b => !b.potted && (b.vx || b.vz || b.wx || b.wz || b.wy));

/** power in m/s, angle in the x/z plane, side/top tip offsets in [-1,1]. */
export function strike(ball, angle, speed, side = 0, top = 0) {
  const len = Math.hypot(side, top);
  if (len > 1) { side /= len; top /= len; }
  const dx = Math.cos(angle), dz = Math.sin(angle), k = 1.25 * speed / R;
  ball.vx = dx * speed; ball.vz = dz * speed;
  // topspin axis is up x d
  ball.wx = k * top * dz; ball.wz = -k * top * dx; ball.wy = k * side;
}

function integrate(b) {
  const ux = b.vx + b.wz * R, uz = b.vz - b.wx * R, u = Math.hypot(ux, uz);
  if (u > 3.5 * MU_SLIDE * G * DT) {                 // sliding
    const dv = MU_SLIDE * G * DT / u;
    b.vx -= ux * dv; b.vz -= uz * dv;
    b.wx += 2.5 * uz * dv / R; b.wz -= 2.5 * ux * dv / R;
  } else {                                           // rolling
    b.vx -= ux * 2 / 7; b.vz -= uz * 2 / 7;
    const v = Math.hypot(b.vx, b.vz), dec = MU_ROLL * G * DT;
    if (v <= dec) { b.vx = b.vz = 0; }
    else { const f = 1 - dec / v; b.vx *= f; b.vz *= f; }
    b.wx = b.vz / R; b.wz = -b.vx / R;
  }
  if (b.wy) b.wy = Math.abs(b.wy) <= SPIN_DECAY * DT ? 0 : b.wy - Math.sign(b.wy) * SPIN_DECAY * DT;
  b.x += b.vx * DT; b.z += b.vz * DT;
}

function collideBalls(a, b, ev, t) {
  let nx = b.x - a.x, nz = b.z - a.z;
  const d2 = nx * nx + nz * nz;
  if (d2 >= 4 * R * R || d2 === 0) return;
  const d = Math.sqrt(d2); nx /= d; nz /= d;
  const push = (2 * R - d) / 2;
  a.x -= nx * push; a.z -= nz * push; b.x += nx * push; b.z += nz * push;
  const vn = (a.vx - b.vx) * nx + (a.vz - b.vz) * nz;
  if (vn <= 0) return;
  // surface slip at the contact point (includes spin, so english causes throw)
  const wx = a.wx + b.wx, wy = a.wy + b.wy, wz = a.wz + b.wz;
  let sx = a.vx - b.vx - vn * nx + (-wy * nz) * R;
  let sy = (wz * nx - wx * nz) * R;
  let sz = a.vz - b.vz - vn * nz + (wy * nx) * R;
  const s = Math.hypot(sx, sy, sz), jn = (1 + E_BALL) / 2 * vn;
  a.vx -= jn * nx; a.vz -= jn * nz; b.vx += jn * nx; b.vz += jn * nz;
  if (s > 1e-9) {
    const jt = Math.min(MU_BALL * jn, s / 7); sx /= s; sy /= s; sz /= s;
    a.vx -= jt * sx; a.vz -= jt * sz; b.vx += jt * sx; b.vz += jt * sz;
    const k = -2.5 * jt / R;                       // same spin change on both balls
    const dwx = k * (-nz * sy), dwy = k * (nz * sx - nx * sz), dwz = k * (nx * sy);
    a.wx += dwx; a.wy += dwy; a.wz += dwz; b.wx += dwx; b.wy += dwy; b.wz += dwz;
  }
  ev.hits.push({ a: a.n, b: b.n, speed: vn, t, x: a.x + nx * R, z: a.z + nz * R });
}

function collideRails(b, ev, t) {
  if (Math.abs(b.x) < HX - R - 0.02 && Math.abs(b.z) < HZ - R - 0.02) return;
  for (const s of SEGMENTS) {
    const ex = s.x2 - s.x1, ez = s.z2 - s.z1;
    let k = ((b.x - s.x1) * ex + (b.z - s.z1) * ez) / (ex * ex + ez * ez);
    k = k < 0 ? 0 : k > 1 ? 1 : k;
    let nx = b.x - s.x1 - k * ex, nz = b.z - s.z1 - k * ez;
    const d2 = nx * nx + nz * nz;
    if (d2 >= R * R || d2 === 0) continue;
    const d = Math.sqrt(d2); nx /= d; nz /= d;
    b.x += nx * (R - d); b.z += nz * (R - d);
    const vn = b.vx * nx + b.vz * nz;
    if (vn >= 0) continue;
    const jn = -(1 + E_RAIL) * vn, tx = -nz, tz = nx;
    const slip = b.vx * tx + b.vz * tz + b.wy * R;
    const jt = Math.max(-MU_RAIL * jn, Math.min(MU_RAIL * jn, -slip * 2 / 7));
    b.vx += jn * nx + jt * tx; b.vz += jn * nz + jt * tz;
    b.wy += 2.5 * jt / R;
    // the cushion nose sits above centre, so it kills most of the roll into the rail
    const wn = b.wx * tx + b.wz * tz;                 // spin about the rail tangent
    b.wx -= 0.6 * wn * tx; b.wz -= 0.6 * wn * tz;
    ev.rails.push({ n: b.n, speed: -vn, t, x: b.x, z: b.z });
  }
}

function pockets(b, ev, t) {
  if (Math.abs(b.x) < HX - 0.08 && Math.abs(b.z) < HZ - 0.08) return;
  let best = -1, bd = 1e9;
  for (let i = 0; i < 6; i++) {
    const p = POCKETS[i], d = Math.hypot(b.x - p.x, b.z - p.z);
    if (d < bd) { bd = d; best = i; }
  }
  if (bd < POCKETS[best].r || Math.abs(b.x) > HX + 0.05 || Math.abs(b.z) > HZ + 0.06) {
    ev.pots.push({ n: b.n, pocket: best, t, speed: Math.hypot(b.vx, b.vz), x: b.x, z: b.z });
    b.potted = true; b.pocket = best; b.vx = b.vz = b.wx = b.wy = b.wz = 0;
  }
}

export const newEvents = () => ({ hits: [], rails: [], pots: [] });

export function step(balls, ev, t) {
  const live = [];
  for (const b of balls) {
    if (b.potted) continue;
    if (b.vx || b.vz || b.wx || b.wz || b.wy) integrate(b);
    live.push(b);
  }
  for (let i = 0; i < live.length; i++) {
    const a = live[i];
    for (let j = i + 1; j < live.length; j++) {
      const b = live[j];
      if (Math.abs(a.x - b.x) < 2 * R && Math.abs(a.z - b.z) < 2 * R) collideBalls(a, b, ev, t);
    }
  }
  for (const b of live) { collideRails(b, ev, t); pockets(b, ev, t); }
}

/** Run a shot to rest (used by the AI, trick-shot checks and tests). */
export function simulate(balls, maxT = 20) {
  const ev = newEvents();
  let t = 0;
  for (let i = 0; t < maxT; i++, t += DT) {
    step(balls, ev, t);
    if (i % 50 === 0 && !moving(balls)) break;
  }
  return ev;
}
