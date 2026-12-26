import { CUEBALLS, CUES, TABLES, ENVS, RARITY } from './data.js';

// Storage adapter: swap these two functions for a backend to get accounts / cloud saves.
export const store = {
  read() { try { return JSON.parse(localStorage.getItem('ub-save-v1')); } catch { return null; } },
  write(d) { try { localStorage.setItem('ub-save-v1', JSON.stringify(d)); } catch { /* private mode */ } },
};

export const CATALOG = { balls: CUEBALLS, cues: CUES, tables: TABLES, envs: ENVS };
export const LEVEL_REQ = { Common: 1, Rare: 2, Epic: 4, Legendary: 8 };
export const price = item => RARITY[item.rarity][1];

const fresh = () => ({
  name: 'Player', avatar: '🎱', xp: 0, coins: 500,
  owned: { balls: ['classic-white'], cues: ['classic-wooden'], tables: ['classic-green'], envs: ['club'] },
  active: { balls: 'classic-white', cues: 'classic-wooden', tables: 'classic-green', envs: 'club' },
  parts: {},
  stats: { games: 0, wins: 0, shots: 0, pots: 0, potShots: 0, fouls: 0, banks: 0, breakPots: 0, streak: 0, bestStreak: 0, tricks: 0 },
  high: { time: 0, straight: 0, speed: 0 }, trick: {}, history: [], achieved: [], collected: [],
  login: { last: '', streak: 0 }, daily: { key: '', p: {}, done: [] }, weekly: { key: '', p: {}, done: [] },
  settings: { preset: 'high', gfx: null, adaptive: true, sfx: 0.8, music: 0.3, guide: 'short' },
});

const merge = (base, got) => {
  if (!got || typeof got !== 'object') return base;
  for (const k of Object.keys(got)) base[k] = base[k] && typeof base[k] === 'object' && !Array.isArray(base[k]) ? merge(base[k], got[k]) : got[k];
  return base;
};
export const save = merge(fresh(), store.read());
export const hooks = { onPersist: null };
export const persist = () => { store.write(save); hooks.onPersist?.(); };
/** Cloud save wins if it is further along, or if the local one belongs to another account. */
export function adoptCloud(uid, cloud) {
  const other = save.owner && save.owner !== uid;
  if (other || cloud && cloud.xp >= save.xp) Object.assign(save, merge(fresh(), cloud));
  save.owner = uid; persist();
}
export const reset = () => { Object.assign(save, fresh()); persist(); };

export const level = (xp = save.xp) => { let l = 1; while (xp >= need(l + 1)) l++; return l; };
export const need = l => 150 * (l - 1) * l / 2 + 100 * (l - 1);

export const DAILY_POOL = [
  ['pots', 'Pot 15 balls', 15, 150], ['wins', 'Win 2 matches', 2, 250], ['banks', 'Make 2 bank pots', 2, 200],
  ['shots', 'Take 30 shots', 30, 100], ['games', 'Finish 3 games', 3, 150], ['breakPots', 'Pot a ball on the break', 1, 150],
];
export const WEEKLY_POOL = [
  ['pots', 'Pot 100 balls', 100, 800], ['wins', 'Win 10 matches', 10, 1200], ['banks', 'Make 12 bank pots', 12, 900], ['tricks', 'Clear 3 trick shots', 3, 700],
];
export const dayKey = (d = new Date()) => `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
const weekNo = () => Math.floor((Date.now() / 864e5 + 3) / 7);
const pick = (pool, seed, n) => Array.from({ length: n }, (_, i) => pool[(seed + i * (1 + seed % 2)) % pool.length]).filter((v, i, a) => a.indexOf(v) === i);
export function missions() {
  const d = new Date(), dk = dayKey(d), wk = 'w' + weekNo();
  if (save.daily.key !== dk) save.daily = { key: dk, p: {}, done: [] };
  if (save.weekly.key !== wk) save.weekly = { key: wk, p: {}, done: [] };
  return { daily: pick(DAILY_POOL, d.getDate() + d.getMonth() * 3, 3), weekly: pick(WEEKLY_POOL, weekNo(), 2) };
}

const A = (id, name, desc, coins, test) => ({ id, name, desc, coins, test });
const owned = () => Object.values(save.owned).reduce((s, a) => s + a.length, 0);
export const ACHIEVEMENTS = [
  A('pot1', 'First Blood', 'Pot your first ball', 50, s => s.pots >= 1),
  A('pot100', 'Century', 'Pot 100 balls', 400, s => s.pots >= 100),
  A('pot500', 'Ball Hoarder', 'Pot 500 balls', 1500, s => s.pots >= 500),
  A('win1', 'Winner', 'Win a match', 150, s => s.wins >= 1),
  A('win25', 'Club Champion', 'Win 25 matches', 1200, s => s.wins >= 25),
  A('streak3', 'On a Roll', 'Win 3 matches in a row', 400, s => s.bestStreak >= 3),
  A('streak10', 'Unstoppable', 'Win 10 matches in a row', 2000, s => s.bestStreak >= 10),
  A('break', 'Breaker', 'Pot on the break 5 times', 300, s => s.breakPots >= 5),
  A('bank10', 'Banker', 'Make 10 bank pots', 500, s => s.banks >= 10),
  A('trick3', 'Showman', 'Clear 3 trick shots', 300, s => s.tricks >= 3),
  A('trick10', 'Magician', 'Clear all 10 trick shots', 2000, s => s.tricks >= 10),
  A('time', 'Speed Demon', 'Score 1,500 in Time Attack', 600, () => save.high.time >= 1500),
  A('lvl5', 'Regular', 'Reach level 5', 300, () => level() >= 5),
  A('lvl15', 'Veteran', 'Reach level 15', 1500, () => level() >= 15),
  A('own10', 'Collector', 'Own 10 items', 300, () => owned() >= 10),
  A('own40', 'Curator', 'Own 40 items', 2000, () => owned() >= 40),
];

/** Adds to stats and missions, pays out whatever that completes. Returns toast messages. */
export function track(events = {}, xp = 0, coins = 0) {
  const notes = [], before = level(), m = missions();
  for (const [k, v] of Object.entries(events)) if (k in save.stats) save.stats[k] += v;
  save.xp += xp; save.coins += coins;
  for (const [slot, list] of [['daily', m.daily], ['weekly', m.weekly]]) {
    const s = save[slot];
    for (const [key, label, goal, reward] of list) {
      s.p[key] = Math.min(goal, (s.p[key] || 0) + (events[key] || 0));
      if (s.p[key] >= goal && !s.done.includes(key)) { s.done.push(key); save.coins += reward; save.xp += reward / 2; notes.push(`${slot === 'daily' ? 'Daily' : 'Weekly'} mission: ${label} (+${reward} coins)`); }
    }
  }
  for (const a of ACHIEVEMENTS) if (!save.achieved.includes(a.id) && a.test(save.stats)) { save.achieved.push(a.id); save.coins += a.coins; notes.push(`Achievement: ${a.name} (+${a.coins} coins)`); }
  for (const [cat, list] of Object.entries(CATALOG)) for (const [frac, reward] of [[0.5, 750], [1, 3000]]) {
    const id = cat + frac;
    if (!save.collected.includes(id) && save.owned[cat].length >= list.length * frac) { save.collected.push(id); save.coins += reward; notes.push(`Collection ${frac * 100}% complete (+${reward} coins)`); }
  }
  if (level() > before) notes.push(`Level up: you are now level ${level()}`);
  persist();
  return notes;
}

export function buy(cat, item) {
  if (save.owned[cat].includes(item.id) || save.coins < price(item) || level() < LEVEL_REQ[item.rarity]) return null;
  save.coins -= price(item); save.owned[cat].push(item.id);
  return track();
}

export function loginReward() {
  const today = dayKey();
  if (save.login.last === today) return null;
  const y = new Date(); y.setDate(y.getDate() - 1);
  save.login.streak = save.login.last === dayKey(y) ? save.login.streak + 1 : 1;
  save.login.last = today;
  const coins = 100 + 50 * Math.min(6, save.login.streak - 1);
  save.coins += coins; persist();
  return { coins, streak: save.login.streak };
}
