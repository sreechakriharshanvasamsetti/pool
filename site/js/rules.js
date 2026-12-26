import { R, HX, HZ, makeBall } from './physics.js';

export const HEAD_X = -HX / 2, FOOT_X = HX / 2;
const shuffle = (a, rnd) => { for (let i = a.length - 1; i > 0; i--) { const j = rnd() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };

function triangle(nums) {          // 5 rows, apex on the foot spot
  const out = [], d = 2 * R + 0.0002;
  let k = 0;
  for (let row = 0; row < 5; row++)
    for (let i = 0; i <= row; i++, k++)
      if (nums[k] != null) out.push(makeBall(nums[k], FOOT_X + row * d * 0.8661, (i - row / 2) * d));
  return out;
}

export function rack(mode, rnd = Math.random) {
  const cue = makeBall(0, HEAD_X, 0), d = 2 * R + 0.0002;
  if (mode === '10ball') {
    const rest = shuffle([2, 3, 4, 5, 6, 7, 8, 9], rnd);
    return [cue, ...triangle([1, rest[0], rest[1], rest[2], 10, rest[3], rest[4], rest[5], rest[6], rest[7]])];
  }
  if (mode === 'rotation') return [cue, ...triangle([1, ...shuffle([2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15], rnd)])];
  if (mode === '9ball') {
    const rest = shuffle([2, 3, 4, 5, 6, 7, 8], rnd);
    const rows = [[1], [rest[0], rest[1]], [rest[2], 9, rest[3]], [rest[4], rest[5]], [rest[6]]];
    const out = [cue];
    rows.forEach((row, r) => row.forEach((n, i) => out.push(makeBall(n, FOOT_X + r * d * 0.8661, (i - (row.length - 1) / 2) * d))));
    return out;
  }
  if (mode === '8ball') {
    const pool = shuffle([1, 2, 3, 4, 5, 6, 7, 9, 10, 11, 12, 13, 14, 15], rnd);
    const solid = pool.findIndex(n => n < 8); const a = pool.splice(solid, 1)[0];
    const stripe = pool.findIndex(n => n > 8); const b = pool.splice(stripe, 1)[0];
    const order = new Array(15);
    order[4] = 8; order[10] = a; order[14] = b;
    for (let i = 0; i < 15; i++) if (order[i] == null) order[i] = pool.pop();
    return [cue, ...triangle(order)];
  }
  return [cue, ...triangle(shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15], rnd))];
}

export function newMatch(mode, target = 25) {
  return { mode, turn: 0, isBreak: true, groups: [null, null], scores: [0, 0], fouls: [0, 0], target: POINTS_TO[mode] || target, winner: null, ballInHand: true, kitchen: true };
}

/** Modes where both players take turns under these rules. */
export const RULED = ['8ball', '9ball', '10ball', 'straight', 'rotation', 'onepocket', 'bank'];
export const LOWEST_FIRST = ['9ball', '10ball', 'rotation'];
export const POINTS_TO = { straight: null, rotation: 61, onepocket: 8, bank: 5 };
export const SCORED = Object.keys(POINTS_TO);
/** One Pocket: each player owns one foot-rail corner. */
export const OWN_POCKET = [1, 4];
export const wasBank = (ev, p) => ev.rails.some(r => r.n === p.n && r.t < p.t && Math.hypot(r.x - p.x, r.z - p.z) > 0.2);

export const groupOf = n => n === 0 ? 'cue' : n === 8 ? 'eight' : n < 8 ? 'solids' : 'stripes';

/** Balls the player at the table may legally contact first. */
export function legalTargets(m, balls) {
  const on = balls.filter(b => !b.potted && b.n !== 0);
  if (LOWEST_FIRST.includes(m.mode)) return on.length ? [on.reduce((a, b) => a.n < b.n ? a : b)] : [];
  if (m.mode === '8ball') {
    const g = m.groups[m.turn];
    if (!g) return on.filter(b => b.n !== 8);
    const own = on.filter(b => groupOf(b.n) === g);
    return own.length ? own : on.filter(b => b.n === 8);
  }
  return on;
}

function spot(balls, n, x = FOOT_X) {
  const b = balls.find(q => q.n === n);
  let px = x;
  const free = px => balls.every(o => o === b || o.potted || Math.hypot(o.x - px, o.z) >= 2 * R);
  while (!free(px) && px < HX - R) px += 0.002;
  if (!free(px)) { px = x; while (!free(px)) px -= 0.002; }
  Object.assign(b, { x: px, z: 0, potted: false, pocket: -1, vx: 0, vz: 0, wx: 0, wy: 0, wz: 0 });
}

/** Applies one finished shot to the match. `targets` must be taken BEFORE the shot. */
export function judge(m, balls, ev, targets) {
  const me = m.turn, opp = 1 - me;
  const first = ev.hits.find(h => h.a === 0 || h.b === 0);
  const firstN = first ? (first.a === 0 ? first.b : first.a) : null;
  const potted = ev.pots.map(p => p.n).filter(n => n !== 0);
  const scratch = ev.pots.some(p => p.n === 0);
  const res = { foul: null, keep: false, potted, message: '', scratch };
  const railAfter = first && ev.rails.some(r => r.t >= first.t);

  if (scratch) res.foul = 'Scratch';
  else if (!first) res.foul = 'No ball contacted';
  else if (!targets.includes(firstN)) res.foul = 'Wrong ball contacted first';
  else if (!potted.length && !railAfter) res.foul = 'No rail after contact';
  else if (m.isBreak && !potted.length && new Set(ev.rails.filter(r => r.n).map(r => r.n)).size < 4) res.foul = 'Illegal break';

  if (m.mode === '8ball') {
    const g = m.groups[me];
    if (potted.includes(8)) {
      if (m.isBreak) { spot(balls, 8); res.message = '8-ball on the break, re-spotted'; }
      else {
        const cleared = g && targets.length === 1 && targets[0] === 8;
        m.winner = cleared && !res.foul ? me : opp;
        res.message = m.winner === me ? '8-ball potted' : 'Illegal 8-ball';
      }
    }
    if (m.winner == null) {
      if (!g && !m.isBreak && !res.foul) {
        const n = potted.find(n => n !== 8);
        if (n != null) { m.groups[me] = groupOf(n); m.groups[opp] = n < 8 ? 'stripes' : 'solids'; res.message = `${m.groups[me]} assigned`; }
      }
      const mine = m.groups[me];
      res.keep = !res.foul && potted.some(n => n !== 8 && (!mine || groupOf(n) === mine));
    }
  } else if (m.mode === '9ball' || m.mode === '10ball') {
    const money = m.mode === '9ball' ? 9 : 10;
    if (potted.includes(money)) {
      if (res.foul) spot(balls, money); else { m.winner = me; res.message = `${money}-ball potted`; }
    }
    m.fouls[me] = res.foul ? m.fouls[me] + 1 : 0;
    if (m.fouls[me] >= 3) { m.winner = opp; res.message = 'Three consecutive fouls'; }
    res.keep = !res.foul && potted.length > 0;
  } else if (m.mode === 'straight') {
    if (res.foul) { m.scores[me] -= 1; potted.forEach(n => spot(balls, n)); }
    else m.scores[me] += potted.length;
    res.keep = !res.foul && potted.length > 0;
    if (m.scores[me] >= m.target) m.winner = me;
    const left = balls.filter(b => b.n && !b.potted);
    if (m.winner == null && left.length <= 1) rerack(balls);
  } else if (m.mode === 'rotation') {
    if (res.foul) potted.forEach(n => spot(balls, n));
    else m.scores[me] += potted.reduce((s, n) => s + n, 0);
    res.keep = !res.foul && potted.length > 0;
  } else if (m.mode === 'bank') {
    const good = res.foul ? [] : ev.pots.filter(p => p.n && wasBank(ev, p)).map(p => p.n);
    potted.filter(n => !good.includes(n)).forEach(n => spot(balls, n));
    m.scores[me] += good.length;
    res.keep = good.length > 0;
    if (!res.foul && potted.length && !good.length) res.message = 'Not a bank, ball re-spotted';
  } else if (m.mode === 'onepocket') {
    let mine = 0;
    for (const p of ev.pots) {
      if (!p.n) continue;
      const who = OWN_POCKET.indexOf(p.pocket);
      if (who < 0 || res.foul) spot(balls, p.n);
      else { m.scores[who]++; if (who === me) mine++; }
    }
    if (res.foul) m.scores[me]--;
    res.keep = mine > 0;
  }
  if (SCORED.includes(m.mode) && m.mode !== 'straight' && m.winner == null) {
    const w = [me, opp].find(i => m.scores[i] >= m.target);
    if (w != null) m.winner = w;
  }

  m.isBreak = false; m.kitchen = false;
  const behindLine = ['straight', 'onepocket', 'bank'].includes(m.mode);
  m.ballInHand = !!res.foul && !behindLine || scratch;
  if (behindLine && scratch) m.kitchen = true;
  if (scratch) spot(balls, 0, HEAD_X);
  if (!res.keep && m.winner == null) m.turn = opp;
  return res;
}

/** 14.1 continuous: rack fourteen, leave the apex empty for the break ball. */
function rerack(balls) {
  const last = balls.find(b => b.n && !b.potted);
  const nums = balls.filter(b => b.n && b !== last).map(b => b.n);
  const fresh = triangle([null, ...nums]);
  for (const f of fresh) Object.assign(balls.find(b => b.n === f.n), f);
  const clash = b => fresh.some(f => Math.hypot(f.x - b.x, f.z - b.z) < 2 * R);
  if (last && clash(last)) spot(balls, last.n, HEAD_X);
  const cue = balls.find(b => b.n === 0);
  if (clash(cue)) spot(balls, 0, HEAD_X);
}

export function canPlace(balls, x, z, kitchen) {
  if (Math.abs(x) > HX - R || Math.abs(z) > HZ - R) return false;
  if (kitchen && x > HEAD_X) return false;
  return balls.every(b => b.n === 0 || b.potted || Math.hypot(b.x - x, b.z - z) >= 2 * R);
}
