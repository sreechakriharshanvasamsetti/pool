import { R, HX, HZ, POCKETS, strike, simulate, cloneBalls } from './physics.js';
import { legalTargets, judge, canPlace, OWN_POCKET, SCORED } from './rules.js';

const pocketsFor = m => m.mode === 'onepocket' ? [OWN_POCKET[m.turn]] : [0, 1, 2, 3, 4, 5];

/** Bank candidates: aim the object ball at the pocket's mirror image in a cushion. */
export function bankShots(balls, targets) {
  const cue = balls[0], out = [];
  for (const t of targets) for (let i = 0; i < 6; i++) for (const [axis, line] of [['x', HX - R], ['x', R - HX], ['z', HZ - R], ['z', R - HZ]]) {
    const p = POCKETS[i];
    if (Math.abs(p[axis] - line) < 0.1) continue;
    const px = axis === 'x' ? 2 * line - p.x : p.x, pz = axis === 'z' ? 2 * line - p.z : p.z;
    const dx = px - t.x, dz = pz - t.z, d2 = Math.hypot(dx, dz);
    const gx = t.x - dx / d2 * 2 * R, gz = t.z - dz / d2 * 2 * R, cx = gx - cue.x, cz = gz - cue.z, d1 = Math.hypot(cx, cz);
    const cut = Math.acos(Math.max(-1, Math.min(1, (cx * dx + cz * dz) / (d1 * d2))));
    if (cut > 1.1 || Math.abs(gx) > HX - R || Math.abs(gz) > HZ - R || !clear(balls, cue.x, cue.z, gx, gz, [0, t.n])) continue;
    out.push({ angle: Math.atan2(cz, cx), speed: Math.min(6, 1 + d1 * 0.6 + d2 * 1.1), side: 0, top: 0, ease: Math.cos(cut) ** 2 / (0.6 + d1 * d2 + d2) });
  }
  return out.sort((a, b) => b.ease - a.ease);
}

export const LEVELS = {
  easy:   { label: 'Easy',   err: 0.020, perr: 0.18, sims: 4,   spins: false, position: false, safety: false },
  medium: { label: 'Medium', err: 0.008, perr: 0.09, sims: 24,  spins: false, position: true,  safety: false },
  hard:   { label: 'Hard',   err: 0.0028, perr: 0.05, sims: 90,  spins: true,  position: true,  safety: true },
  expert: { label: 'Expert', err: 0.0009, perr: 0.025, sims: 220, spins: true,  position: true,  safety: true },
};

function clear(balls, ax, az, bx, bz, skip) {
  const ex = bx - ax, ez = bz - az, l2 = ex * ex + ez * ez || 1;
  return balls.every(b => {
    if (b.potted || skip.includes(b.n)) return true;
    const k = Math.max(0, Math.min(1, ((b.x - ax) * ex + (b.z - az) * ez) / l2));
    return Math.hypot(b.x - ax - k * ex, b.z - az - k * ez) >= 2 * R - 0.001;
  });
}

/** Geometric pot candidates (ghost-ball method), best first. */
export function potShots(balls, targets, pockets = [0, 1, 2, 3, 4, 5]) {
  const cue = balls[0], out = [];
  for (const t of targets) {
    for (const i of pockets) {
      const p = POCKETS[i];
      // aim at a point just inside the jaws rather than the capture centre
      const px = p.side ? 0 : p.x - Math.sign(p.x) * 0.035, pz = p.side ? Math.sign(p.z) * (HZ + 0.015) : p.z - Math.sign(p.z) * 0.035;
      const dx = px - t.x, dz = pz - t.z, d2 = Math.hypot(dx, dz);
      const gx = t.x - dx / d2 * 2 * R, gz = t.z - dz / d2 * 2 * R;
      const cx = gx - cue.x, cz = gz - cue.z, d1 = Math.hypot(cx, cz);
      const cut = Math.acos(Math.max(-1, Math.min(1, (cx * dx + cz * dz) / (d1 * d2))));
      if (cut > 1.3) continue;
      if (p.side && Math.abs(dz) / d2 < 0.5) continue;
      if (!clear(balls, cue.x, cue.z, gx, gz, [0, t.n]) || !clear(balls, t.x, t.z, px, pz, [0, t.n])) continue;
      const speed = Math.min(6, 0.7 + (d1 * 0.55 + d2 * 0.9 / Math.max(0.3, Math.cos(cut))));
      out.push({ angle: Math.atan2(cz, cx), speed, side: 0, top: 0, target: t.n, pocket: i, ease: Math.cos(cut) ** 2 / (0.4 + d1 * d2 + d2 * 0.5) });
    }
  }
  return out.sort((a, b) => b.ease - a.ease);
}

function evaluate(m, balls, shot, cfg) {
  const after = cloneBalls(balls);
  const match = structuredClone(m);
  const targets = legalTargets(m, balls).map(b => b.n);
  strike(after[0], shot.angle, shot.speed, shot.side, shot.top);
  const ev = simulate(after, 14);
  const res = judge(match, after, ev, targets);
  if (match.winner != null) return match.winner === m.turn ? 1000 : -1000;
  let score = res.foul ? -100 : 0;
  if (SCORED.includes(m.mode)) score += (match.scores[m.turn] - m.scores[m.turn]) * 30 - (match.scores[1 - m.turn] - m.scores[1 - m.turn]) * 30;
  if (res.keep) {
    score += 50 + res.potted.length * 5;
    if (cfg.position) score += Math.min(1.5, potShots(after, legalTargets(match, after), pocketsFor(match))[0]?.ease ?? 0) * 20;
  } else if (cfg.safety && !res.foul) {
    // leave the opponent as little as possible
    score += 20 - Math.min(1.5, potShots(after, legalTargets(match, after), pocketsFor(match))[0]?.ease ?? 0) * 25;
  }
  return score;
}

function placeCue(m, balls) {
  const targets = legalTargets(m, balls);
  let best = null;
  const cue = balls[0];
  for (let i = 0; i < 260; i++) {
    const x = (Math.random() * 2 - 1) * (HX - R), z = (Math.random() * 2 - 1) * (HZ - R);
    if (!canPlace(balls, x, z, m.kitchen)) continue;
    cue.x = x; cue.z = z;
    const e = potShots(balls, targets, pocketsFor(m))[0]?.ease ?? 0;
    if (!best || e > best.e) best = { x, z, e };
  }
  if (best) { cue.x = best.x; cue.z = best.z; }
}

const gauss = () => (Math.random() + Math.random() + Math.random() - 1.5) * 1.15;

/** Picks a shot; yields to the browser so the frame rate holds. Same physics and rules as the player. */
export async function chooseShot(m, balls, level, pause = () => new Promise(r => setTimeout(r))) {
  const cfg = LEVELS[level];
  if (m.ballInHand && !m.isBreak && level !== 'easy') placeCue(m, balls);
  const targets = legalTargets(m, balls);
  let cands = [];
  if (m.isBreak) {
    const apex = targets.reduce((a, b) => a.x < b.x ? a : b);
    const full = balls.filter(b => b.n && !b.potted).reduce((a, b) => a.x < b.x ? a : b);
    const t = m.mode === 'straight' ? balls.filter(b => b.n).at(-1) : full || apex;
    return noisy({ angle: Math.atan2(t.z - balls[0].z, t.x - balls[0].x) + (m.mode === 'straight' ? 0.02 : 0), speed: m.mode === 'straight' ? 2.2 : 7.2, side: 0, top: 0.15 }, cfg);
  }
  const pots = m.mode === 'bank'
    ? bankShots(balls, targets).slice(0, 40).flatMap(s => [-0.015, 0, 0.015].map(d => ({ ...s, angle: s.angle + d, ease: s.ease })))
    : potShots(balls, targets, pocketsFor(m));
  for (const p of pots) {
    cands.push(p);
    for (const k of [0.8, 1.35]) cands.push({ ...p, speed: p.speed * k });
    if (cfg.spins) for (const top of [-0.7, 0.6]) cands.push({ ...p, top, speed: p.speed * 1.15 });
  }
  cands = cands.slice(0, cfg.sims);
  // fallbacks: direct hits and kicks, so there is always a legal option
  const extra = () => {
    const t = targets[Math.random() * targets.length | 0];
    const direct = Math.atan2(t.z - balls[0].z, t.x - balls[0].x);
    return { angle: Math.random() < 0.6 ? direct + gauss() * 0.03 : Math.random() * 6.283, speed: 1 + Math.random() * 3, side: 0, top: 0 };
  };
  let best = null, n = 0, last = Date.now();
  const consider = async shot => {
    const s = evaluate(m, balls, shot, cfg) + (shot.ease || 0) * 8;
    if (!best || s > best.s) best = { shot, s };
    n++;
    if (Date.now() - last > 12) { await pause(); last = Date.now(); }
  };
  for (const c of cands) await consider(c);
  const more = cfg.safety ? cfg.sims : Math.max(6, cfg.sims / 2);
  for (let i = 0; i < more && (!best || best.s < 40); i++) await consider(extra());
  return noisy(best.shot, cfg);
}

function noisy(s, cfg) {
  return { ...s, angle: s.angle + gauss() * cfg.err, speed: Math.min(8, s.speed * (1 + gauss() * cfg.perr)) };
}
