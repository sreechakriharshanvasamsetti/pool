export const RARITY = { Common: ['#9aa4ad', 300], Rare: ['#4aa3ff', 900], Epic: ['#b46bff', 2200], Legendary: ['#ffb637', 5000] };

// name, rarity, base, accent, pattern, extras
const B = (name, rarity, c1, c2, pat, o = {}) => ({ id: name.toLowerCase().replace(/ /g, '-'), name, rarity, c1, c2, pat, ...o });
export const CUEBALLS = [
  B('Classic White', 'Common', '#f6f1e2', '#c9252d', 'dots'),
  B('Fireball', 'Epic', '#3a0b02', '#ff7a12', 'flame', { glow: 0.7, fx: 'fire' }),
  B('Iceball', 'Epic', '#bfe9ff', '#ffffff', 'cracks', { rough: 0.12, fx: 'frost' }),
  B('Lightning', 'Epic', '#10153a', '#9fd8ff', 'bolts', { glow: 0.8, fx: 'spark' }),
  B('Galaxy', 'Legendary', '#0b0524', '#b77bff', 'galaxy', { glow: 0.55, anim: 'scroll' }),
  B('Golden', 'Rare', '#d9a520', '#fff0a8', 'swirl', { metal: 1, rough: 0.16 }),
  B('Diamond', 'Legendary', '#e8fbff', '#9fdcff', 'facets', { metal: 0.7, rough: 0.03 }),
  B('Neon', 'Rare', '#0a0a12', '#2bffd0', 'rings', { glow: 1.2 }),
  B('Toxic', 'Rare', '#123008', '#9dff1f', 'blobs', { glow: 0.45 }),
  B('Rainbow', 'Epic', '#ff4040', '#ffffff', 'swirl', { anim: 'hue', glow: 0.25 }),
  B('Carbon', 'Common', '#17181b', '#4b4f57', 'weave', { metal: 0.4, rough: 0.3 }),
  B('Lava', 'Epic', '#150807', '#ff4a0a', 'cracks', { glow: 1, rough: 0.55 }),
  B('Cyber', 'Rare', '#05111c', '#00c8ff', 'circuit', { glow: 0.9 }),
  B('Shadow', 'Common', '#0c0c10', '#34304a', 'blobs', { rough: 0.2 }),
  B('Plasma', 'Legendary', '#1a0430', '#ff4df0', 'bolts', { glow: 1, fx: 'plasma', anim: 'scroll' }),
  B('Marble', 'Common', '#e9e6e0', '#5f6068', 'marble'),
  B('Crystal', 'Epic', '#d8f4ff', '#ffffff', 'facets', { alpha: 0.72, rough: 0.02 }),
  B('Chrome', 'Rare', '#e9edf2', '#e9edf2', 'plain', { metal: 1, rough: 0.02 }),
  B('Wooden', 'Common', '#a8692f', '#5b3112', 'wood', { rough: 0.35 }),
  B('Candy', 'Common', '#ffffff', '#ff4f9a', 'stripes'),
  B('Solar', 'Epic', '#ff9d00', '#fff3a0', 'blobs', { glow: 0.9, anim: 'scroll' }),
  B('Lunar', 'Common', '#a9a9ad', '#5d5d63', 'craters', { rough: 0.6 }),
  B('Emerald', 'Rare', '#046b3f', '#5affb0', 'facets', { metal: 0.45, rough: 0.05 }),
  B('Ruby', 'Rare', '#8a0520', '#ff5a74', 'facets', { metal: 0.45, rough: 0.05 }),
  B('Sapphire', 'Rare', '#0a2a8c', '#5f9bff', 'facets', { metal: 0.45, rough: 0.05 }),
  B('Holographic', 'Legendary', '#9ff', '#f9f', 'swirl', { metal: 0.85, rough: 0.08, anim: 'hue', iridescent: true }),
  B('Ghost', 'Epic', '#cfe8ff', '#8fb8d8', 'blobs', { alpha: 0.45, glow: 0.25 }),
  B('Meteor', 'Epic', '#3b2d27', '#ff8a3d', 'craters', { rough: 0.75, glow: 0.25, fx: 'fire' }),
  B('Obsidian', 'Rare', '#050507', '#3a2a55', 'marble', { rough: 0.02, metal: 0.3 }),
  B('Royal Gold', 'Legendary', '#c8961a', '#5a0f1c', 'crown', { metal: 1, rough: 0.12 }),
];

const C = (name, rarity, shaft, butt, accent, pat, o = {}) => ({ id: name.toLowerCase().replace(/ /g, '-'), name, rarity, shaft, butt, accent, pat, ...o });
export const CUES = [
  C('Classic Wooden', 'Common', '#d9b177', '#5a3418', '#e8e0cc', 'wood'),
  C('Premium Maple', 'Common', '#eacb93', '#8a4f22', '#111111', 'wood'),
  C('Carbon Fiber', 'Common', '#2a2c31', '#17181b', '#b9bec8', 'weave'),
  C('Black Carbon', 'Common', '#111215', '#08080a', '#c0252d', 'weave'),
  C('Golden Royal', 'Epic', '#e6c17a', '#c8961a', '#4a0c18', 'crown', { metal: 1 }),
  C('Diamond', 'Legendary', '#e8d8b8', '#dff6ff', '#8fd4ff', 'facets', { metal: 0.8, gem: '#dff8ff' }),
  C('Fire', 'Rare', '#e0b070', '#2a0802', '#ff6a00', 'flame', { glow: 0.6 }),
  C('Ice', 'Rare', '#dfeefa', '#7fc8f0', '#ffffff', 'cracks', { glow: 0.2 }),
  C('Galaxy', 'Epic', '#d9b177', '#12063a', '#c08bff', 'galaxy', { glow: 0.5 }),
  C('Neon Cyber', 'Epic', '#1b1d24', '#05111c', '#00ffd0', 'circuit', { glow: 1.1 }),
  C('Dragon', 'Legendary', '#d9b177', '#4a0705', '#ffb020', 'scales', { gem: '#ff3020' }),
  C('Crystal', 'Epic', '#e9d9b9', '#bfeaff', '#ffffff', 'facets', { metal: 0.6 }),
  C('Emerald', 'Rare', '#e3c088', '#04603a', '#d9b35a', 'facets', { gem: '#20e58a' }),
  C('Ruby', 'Rare', '#e3c088', '#7a0418', '#d9b35a', 'facets', { gem: '#ff2d55' }),
  C('Sapphire', 'Rare', '#e3c088', '#092478', '#cfd6e0', 'facets', { gem: '#3f7bff' }),
  C('Obsidian', 'Rare', '#8a6a4a', '#060608', '#5b3f8a', 'marble', { metal: 0.3 }),
  C('Chrome', 'Rare', '#e3c088', '#e9edf2', '#222222', 'plain', { metal: 1 }),
  C('Lightning', 'Epic', '#d9b177', '#0d1238', '#a8dcff', 'bolts', { glow: 0.9 }),
  C('Plasma', 'Epic', '#2a1b35', '#210536', '#ff4df0', 'bolts', { glow: 1.1 }),
  C('Legendary Royal', 'Legendary', '#efd9a8', '#1a0a3c', '#ffcb45', 'crown', { metal: 0.7, gem: '#ff2d55' }),
];

const T = (name, rarity, felt, frame, cushion, leg, legStyle, lamp, trim) => ({ id: name.toLowerCase().replace(/[ &]+/g, '-'), name, rarity, felt, frame, cushion, leg, legStyle, lamp, trim, pocket: POCKET[rarity] });
const POCKET = { Common: '#140c08', Rare: '#3a2012', Epic: '#1c1c22', Legendary: '#5a4416' }; // liner leather
// frame = [pattern, colour A, colour B, metalness, roughness]
export const TABLES = [
  T('Classic Green', 'Common', '#0e7a46', ['wood', '#5a2a12', '#2a1106', 0, .28], '#0c6b3d', '#2a170c', 'turned', '#ffdcae', '#d5b36a'),
  T('Royal Blue', 'Common', '#1548a8', ['wood', '#3a1c10', '#160a05', 0, .25], '#123f94', '#1a1a1e', 'turned', '#ffe4c0', '#cfd6e0'),
  T('Crimson Red', 'Common', '#9c1322', ['wood', '#241008', '#0d0503', 0, .22], '#870f1d', '#15100e', 'block', '#ffdcae', '#d5b36a'),
  T('Black and Gold', 'Epic', '#15151a', ['marble', '#08080a', '#b48a2c', .4, .1], '#101014', '#3a2c0a', 'claw', '#ffd28a', '#f2c14e'),
  T('Purple Neon', 'Rare', '#3b1470', ['plain', '#101018', '#101018', .7, .2], '#33105f', '#08080c', 'blade', '#c99bff', '#c43cff'),
  T('Galaxy Space', 'Legendary', '#1c1650', ['galaxy', '#07041a', '#7b4dd8', .5, .18], '#171244', '#05030f', 'blade', '#cdd6ff', '#8f7bff'),
  T('Vintage Wooden', 'Common', '#4c6b2c', ['wood', '#8a5526', '#432208', 0, .45], '#425e26', '#5a3216', 'turned', '#ffc680', '#9a7a3a'),
  T('Ice Crystal', 'Epic', '#6fb6d8', ['marble', '#dff4ff', '#7fbfe0', .3, .06], '#5ea4c8', '#cfe9f5', 'block', '#e0f4ff', '#ffffff'),
  T('Cyberpunk', 'Epic', '#0b5560', ['weave', '#14151c', '#2d2f3a', .8, .25], '#0a4a54', '#ff2a8a', 'blade', '#8ff6ff', '#00f0ff'),
  T('Marble Luxury', 'Rare', '#1d6b5a', ['marble', '#e8e4da', '#6a6a72', .1, .08], '#195d4e', '#3a3a40', 'block', '#fff0d8', '#d5b36a'),
  T('Emerald Palace', 'Rare', '#02643c', ['marble', '#043524', '#1fb57a', .3, .12], '#025532', '#3a2c0a', 'claw', '#ffe0a8', '#e8c160'),
  T('Sunset Lounge', 'Rare', '#b4532a', ['wood', '#4a2414', '#1e0c06', 0, .25], '#9c4622', '#2a120a', 'turned', '#ffb070', '#e8a05a'),
  T('Dark Carbon', 'Rare', '#3a3f46', ['weave', '#0e0f12', '#24262c', .6, .22], '#30343a', '#08080a', 'blade', '#f0f4ff', '#c0252d'),
  T('Royal Burgundy', 'Epic', '#66102c', ['wood', '#3c0d14', '#180408', .1, .18], '#580d26', '#2a080e', 'claw', '#ffd9a8', '#d5a94a'),
  T('Platinum Elite', 'Legendary', '#4c5a66', ['plain', '#d8dce2', '#d8dce2', 1, .18], '#414d58', '#22262c', 'block', '#ffffff', '#e9edf2'),
];

const E = (id, name, rarity, o) => ({ id, name, rarity, ...o });
export const ENVS = [
  E('club', 'Classic Luxury Club', 'Common', { desc: 'Panelled walnut, leather chairs, warm pendant lamps.', floor: ['wood', '#3b1f10', '#1d0d05', .35], wall: ['wood', '#2c140a', '#120703'], accent: '#c9a45c', fog: '#0d0704', sky: '#ffcf94', amb: .55, chords: [[57, 60, 64], [53, 57, 60], [55, 59, 62], [52, 55, 59]] }),
  E('penthouse', 'Modern Penthouse', 'Rare', { desc: 'Floor-to-ceiling glass, night skyline, marble floor.', floor: ['marble', '#cfccc6', '#77767a', .08], wall: ['plain', '#23262d', '#23262d'], accent: '#8fb8ff', fog: '#070a12', sky: '#a8c4ff', amb: .6, chords: [[60, 64, 67, 71], [57, 60, 64, 67], [62, 65, 69, 72], [55, 59, 62, 65]] }),
  E('royal', 'Royal Black and Gold Lounge', 'Epic', { desc: 'Black marble, gilded columns, crystal chandeliers.', floor: ['marble', '#0b0b0d', '#8a6a24', .08], wall: ['marble', '#0a0a0c', '#5c4618'], accent: '#f2c14e', fog: '#080603', sky: '#ffd27a', amb: .5, chords: [[50, 57, 62, 65], [46, 53, 58, 62], [48, 55, 60, 64], [45, 52, 57, 61]] }),
  E('neon', 'Futuristic Neon Arena', 'Epic', { desc: 'Animated LED architecture over a mirror-dark floor.', floor: ['grid', '#07070f', '#172a55', .12], wall: ['plain', '#090914', '#090914'], accent: '#00e5ff', accent2: '#ff2bd0', fog: '#04040c', sky: '#7aa8ff', amb: .55, chords: [[45, 52, 57, 60], [41, 48, 53, 57], [43, 50, 55, 59], [40, 47, 52, 55]] }),
  E('underground', 'Underground Billiards Room', 'Rare', { desc: 'Exposed brick, steel beams, moody warm light.', floor: ['wood', '#2a241e', '#100d0a', .5], wall: ['brick', '#6b2f1f', '#2a1c17'], accent: '#ff9a3c', fog: '#0a0605', sky: '#ffb56a', amb: .45, chords: [[52, 55, 59, 62], [48, 52, 55, 59], [50, 53, 57, 60], [47, 50, 54, 57]] }),
];

export const AVATARS = ['🎱', '🦊', '🐯', '🦉', '🐉', '👑', '🤖', '🎩'];

// Trick shots. balls: [number, x, z]; goal tested against the events of one shot.
export const CHALLENGES = [
  { name: 'Straight In', hint: 'Warm up. Pot the 1.', balls: [[0, 0.2, 0.05], [1, 0.75, 0.35]], goal: { pot: [1] } },
  { name: 'First Bank', hint: 'Pot the 2 off at least one cushion.', balls: [[0, -0.5, -0.1], [2, 0.1, 0.3]], goal: { pot: [2], bank: 1 } },
  { name: 'Combination', hint: 'Cue ball must hit the 1, and the 3 must drop.', balls: [[0, -0.3, 0], [1, 0.45, 0.22], [3, 0.8, 0.39]], goal: { pot: [3], first: 1 } },
  { name: 'Around the Wall', hint: 'The 8 blocks you. Pot the 4 without touching it.', balls: [[0, -0.6, 0.1], [8, 0, 0.1], [4, 0.6, 0.1]], goal: { pot: [4], avoid: 8 } },
  { name: 'Pinpoint', hint: 'Pot the 5 and leave the cue ball in the left half.', balls: [[0, 0, -0.1], [5, 0.7, 0.3]], goal: { pot: [5], leftHalf: true } },
  { name: 'Two for One', hint: 'Pot both balls in a single shot.', balls: [[0, 0.2, 0], [6, 0.55, 0], [7, 1.15, 0.5]], goal: { pot: [6, 7] } },
  { name: 'Double Bank', hint: 'The 2 must touch two cushions before it drops.', balls: [[0, -0.7, 0.2], [2, -0.2, 0]], goal: { pot: [2], bank: 2 } },
  { name: 'Rail First', hint: 'Hit a cushion before the cue ball reaches the 3.', balls: [[0, -0.2, -0.3], [3, 0.85, 0.3]], goal: { pot: [3], kick: true } },
  { name: 'Three-Ball Train', hint: 'Cue into 1, 1 into 2, 2 into the pocket.', balls: [[0, -0.2, -0.305], [1, 0.45, 0.0], [2, 0.8, 0.2], [8, 0.8, -0.2]], goal: { pot: [2], first: 1, avoid: 8 } },
  { name: 'Corridor', hint: 'Thread between the guards and pot the 9.', balls: [[0, -0.8, -0.35], [8, 0, -0.12], [10, 0, -0.3], [9, 0.6, 0.05]], goal: { pot: [9], avoid: 8 } },
];

export function goalMet(goal, ev) {
  const potted = ev.pots.map(p => p.n);
  if (potted.includes(0) || !goal.pot.every(n => potted.includes(n))) return false;
  const main = ev.pots.find(p => p.n === goal.pot[0]);
  if (goal.bank && ev.rails.filter(r => r.n === goal.pot[0] && r.t < main.t).length < goal.bank) return false;
  const first = ev.hits.find(h => h.a === 0 || h.b === 0);
  if (goal.first != null && (!first || (first.a !== goal.first && first.b !== goal.first))) return false;
  if (goal.avoid != null && ev.hits.some(h => h.a === goal.avoid || h.b === goal.avoid)) return false;
  if (goal.kick && (!first || !ev.rails.some(r => r.n === 0 && r.t < first.t))) return false;
  return true;
}
