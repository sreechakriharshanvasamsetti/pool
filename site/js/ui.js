import { CUEBALLS, CUES, TABLES, ENVS, CHALLENGES, RARITY, AVATARS } from './data.js';
import * as S from './save.js';
import { save, persist } from './save.js';
import { Preview, PRESETS } from './render.js';
import { MODES } from './game.js';
import { RULED, SCORED } from './rules.js';
import { Online } from './online.js';
import { play, setVolume, setMood } from './audio.js';
import * as TX from './textures.js';

const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const CATS = { balls: ['Cue Balls', CUEBALLS, 'ball'], cues: ['Cue Sticks', CUES, 'cue'], tables: ['Tables', TABLES, 'table'], envs: ['Environments', ENVS, null] };
const DOT = ['', '#f4b400', '#2a62d8', '#e23030', '#7a3fc0', '#f26a10', '#18a05a', '#a81f30', '#222'];
const RULES = {
  '8ball': ['Pot your group (solids 1–7 or stripes 9–15), then the 8.', 'The table is open until a ball is legally potted after the break.', 'Fouls: scratch, hitting the wrong ball first, or no ball reaching a cushion after contact. Your opponent gets ball in hand.', 'Potting the 8 early, or while fouling, loses. An 8 on the break is re-spotted.', 'Shots are not called.'],
  '9ball': ['Always hit the lowest ball first.', 'Pot the 9 on any legal shot to win, including by combination.', 'Fouls give ball in hand. Three fouls in a row lose.', 'Push-out is not included.'],
  '10ball': ['Lowest ball first, in a ten-ball triangle.', 'Pot the 10 on a legal shot to win.', 'Fouls give ball in hand; three in a row lose.', 'Shots are not called.'],
  onepocket: ['You own one corner pocket at the foot end, ringed in green on your turn.', 'Each ball in your pocket scores you a point; in your opponent’s pocket it scores for them.', 'Balls in other pockets are re-spotted. A foul costs a point.', 'First to 8.'],
  bank: ['Only balls that come off a cushion before dropping count.', 'Other pots are re-spotted and end your turn.', 'First to 5.'],
  rotation: ['Hit the lowest ball first.', 'Each ball potted on a legal shot scores its number.', 'First to 61 points.'],
  speed: ['Clear all fifteen balls as fast as you can.', 'The clock starts with your first shot. A scratch adds 5 seconds.'],
  straight: ['Any ball counts: one point each on a legal shot.', 'A foul costs one point. A scratch puts the cue ball behind the line.', 'When one object ball is left, the other fourteen are re-racked.', 'First to the target score wins. Shots are not called.'],
  practice: ['No opponent and no fouls. Undo the last shot or re-rack at any time.', 'A green ring shows when the object ball is lined up with a pocket.'],
  trick: ['Meet the goal in one shot. Fewer attempts earn more stars.'],
  time: ['90 seconds, starting with your first shot.', 'Consecutive potting shots multiply the score. Banks and multi-pots add bonuses.', 'Scratch: −100. Clearing the rack adds 15 seconds. Accuracy adds up to 500 at the end.'],
};

export class UI {
  constructor(view, applyGfx) { this.view = view; this.applyGfx = applyGfx; this.preview = new Preview(); this.lastMessage = ''; this.thumbs = new Map(); this.online = new Online(this); }

  screen(html, bind = {}) {
    const el = $('#screen'); el.innerHTML = html;
    el.querySelectorAll('[data-a]').forEach(b => b.onclick = () => { play.ui(); bind[b.dataset.a]?.(b.dataset.v, b); });
    return el;
  }
  panel(title, body, bind = {}, back = () => this.menu()) {
    return this.screen(`<div class="panel glass"><header><button data-a="back">← Back</button><h2>${title}</h2><span class="coins">● ${save.coins} · Lv ${S.level()}</span></header>${body}</div>`, { back, ...bind });
  }
  message(t) { this.lastMessage = t; $('#msg').textContent = t; clearTimeout(this.mt); if (t) this.mt = setTimeout(() => $('#msg').textContent = '', 4200); }
  toast(t) { const d = document.createElement('div'); d.className = 'glass'; d.textContent = t; $('#toasts').append(d); play.unlock(); setTimeout(() => d.remove(), 4500); }

  applyLook() {
    const t = TABLES.find(x => x.id === save.active.tables) || TABLES[0], look = { ...t };
    for (const [part, id] of Object.entries(save.parts)) {
      const src = TABLES.find(x => x.id === id);
      if (src && save.owned.tables.includes(id)) look[part] = src[part];
      if (src && part === 'leg') look.legStyle = src.legStyle;
    }
    this.view.setTable(look);
  }
  applyEnv() { this.view.setEnvironment(save.active.envs); setMood((ENVS.find(e => e.id === save.active.envs) || ENVS[0]).chords); }

  menu() {
    const g = this.game;
    if (g.state !== 'menu') { g.start({ mode: '8ball', opponent: 'human' }, true); g.state = 'menu'; this.view.cue.visible = false; this.view.hideGuides(); }
    $('#hud').hidden = true; this.message(''); this.view.camMode = 'menu';
    const l = S.level(), pct = (save.xp - S.need(l)) / (S.need(l + 1) - S.need(l)) * 100;
    this.screen(`<div class="menu glass"><h1>Ultimate<br>Billiards</h1>
      <p>${save.avatar} ${esc(save.name)} · Level ${l} · <span class="coins">● ${save.coins}</span></p><div class="bar"><i style="width:${pct}%"></i></div><br>
      <button class="primary" data-a="quick">Play 8-Ball vs AI</button>
      <nav><button data-a="two">2 Players</button><button data-a="online">Play Online</button></nav>
      <nav><button data-a="modes">Game Modes</button><button data-a="coll">Collections</button>
      ${Object.entries(CATS).map(([k, [n]]) => `<button data-a="cat" data-v="${k}">${n}</button>`).join('')}
      <button data-a="shop">Shop</button><button data-a="daily">Daily Challenges</button><button data-a="ach">Achievements</button><button data-a="profile">Player Profile</button><button data-a="settings">Settings</button></nav></div>`, {
      quick: () => this.begin({ mode: '8ball', opponent: 'medium' }), two: () => this.twoPlayer(), online: () => this.online.open(),
      modes: () => this.modes(), coll: () => this.collections(), cat: k => this.collection(k), shop: () => this.shop(),
      daily: () => this.daily(), ach: () => this.achievements(), profile: () => this.profile(), settings: () => this.settings(),
    });
  }

  twoPlayer() {
    const el = this.panel('2 Players, one screen', `<div class="body"><div class="row" style="margin-bottom:14px"><label>Second player <input type="text" id="p2" maxlength="16" value="${esc(this.name2 || 'Player 2')}"></label></div>
      <div class="cards">${RULED.map(k => `<button class="card" data-a="go" data-v="${k}"><h3>${MODES[k]}</h3></button>`).join('')}</div></div>`,
      { go: k => { this.name2 = el.querySelector('#p2').value.trim() || 'Player 2'; this.begin({ mode: k, opponent: 'human', target: 25, name2: this.name2 }); } });
  }

  begin(opts) { this.screen(''); this.game.start(opts); }

  modes(opp = this.opp || 'medium', target = this.target || 25) {
    this.opp = opp; this.target = target;
    const d = { '10ball': 'Call-free ten-ball.', onepocket: 'Your pocket only. First to 8.', bank: 'Cushion first, or it does not count.', rotation: 'Points by ball number, to 61.', speed: save.high.speed ? `Best: ${save.high.speed} s` : 'Clear the table against the clock.', '8ball': 'Solids, stripes and the black.', '9ball': 'Lowest ball first. Sink the 9.', straight: '14.1 continuous to a target score.', practice: 'Free play with full guides.', trick: `${CHALLENGES.length} set-piece challenges.`, time: `Best: ${save.high.time}` };
    const el = this.panel('Game Modes', `<div class="body"><div class="row" style="margin-bottom:14px"><label>Opponent <select id="opp">${['easy', 'medium', 'hard', 'expert', 'human'].map(o => `<option value="${o}" ${o === opp ? 'selected' : ''}>${o === 'human' ? 'Two players, this screen' : o[0].toUpperCase() + o.slice(1) + ' AI'}</option>`).join('')}</select></label>
      <label>Straight pool target <select id="tgt">${[15, 25, 50, 100].map(t => `<option ${t === +target ? 'selected' : ''}>${t}</option>`).join('')}</select></label></div>
      <div class="cards">${Object.entries(MODES).map(([k, n]) => `<button class="card" data-a="mode" data-v="${k}"><h3>${n}</h3><small>${d[k]}</small></button>`).join('')}</div></div>`, {
      mode: k => k === 'trick' ? this.tricks() : this.begin({ mode: k, opponent: this.opp, target: +this.target, name2: this.name2 }),
    });
    el.querySelector('#opp').onchange = e => this.opp = e.target.value;
    el.querySelector('#tgt').onchange = e => this.target = e.target.value;
  }
  tricks() {
    this.panel('Trick Shots', `<div class="body"><div class="cards">${CHALLENGES.map((c, i) => `<button class="card" data-a="go" data-v="${i}" ${i && !save.trick[i - 1] ? 'disabled' : ''}><h3>${i + 1}. ${c.name}</h3><small>${c.hint}</small><span class="coins">${'★'.repeat(save.trick[i] || 0) || (i && !save.trick[i - 1] ? 'Locked' : '☆☆☆')}</span></button>`).join('')}</div></div>`,
      { go: i => this.begin({ mode: 'trick', level: +i }) }, () => this.modes());
  }

  thumb(cat, it) {
    const key = cat + it.id;
    if (!this.thumbs.has(key)) {
      let c;
      if (cat === 'balls') c = TX.cueBallCanvas(it, 256);
      else if (cat === 'cues') c = TX.pattern(it.pat, it.butt, it.accent, 256, 128, it.id);
      else if (cat === 'tables') { c = document.createElement('canvas'); c.width = 256; c.height = 128; const g = c.getContext('2d'); g.drawImage(TX.surface([it.frame[0], it.frame[1], it.frame[2]], 256), 0, 0, 256, 128); g.fillStyle = it.felt; g.fillRect(22, 20, 212, 88); g.fillStyle = '#000'; for (const x of [24, 128, 232]) for (const y of [22, 106]) { g.beginPath(); g.arc(x, y, 9, 0, 7); g.fill(); } }
      else { c = document.createElement('canvas'); c.width = 256; c.height = 128; const g = c.getContext('2d'); g.drawImage(TX.surface(it.wall, 256), 0, 0, 256, 80); g.drawImage(TX.surface(it.floor.slice(0, 3), 256), 0, 80, 256, 48); g.fillStyle = it.accent; g.fillRect(0, 78, 256, 4); }
      this.thumbs.set(key, c.toDataURL());
    }
    return `<img class="swatch" alt="" src="${this.thumbs.get(key)}">`;
  }

  cards(cat, list, extra = () => '') {
    return list.map(it => {
      const own = save.owned[cat].includes(it.id), on = save.active[cat] === it.id;
      return `<button class="card ${on ? 'on' : ''}" data-a="pick" data-v="${it.id}">${this.thumb(cat, it)}<b>${it.name}</b><span class="rarity" style="color:${RARITY[it.rarity][0]}">${it.rarity}</span><small>${on ? '✓ In use' : own ? 'Owned' : `● ${S.price(it)} · Lv ${S.LEVEL_REQ[it.rarity]}`}</small>${extra(it)}</button>`;
    }).join('');
  }

  collections() {
    this.panel('Collections', `<div class="body"><div class="cards">${Object.entries(CATS).map(([k, [n, list]]) => `<button class="card" data-a="cat" data-v="${k}"><h3>${n}</h3><div class="bar"><i style="width:${save.owned[k].length / list.length * 100}%"></i></div><small>${save.owned[k].length} of ${list.length} collected</small></button>`).join('')}</div><p class="muted" style="margin-top:12px">Completing half of a set pays 750 coins; the full set pays 3,000.</p></div>`,
      { cat: k => this.collection(k) });
  }

  collection(cat, sel = save.active[cat], back = () => this.menu()) {
    const [title, list, kind] = CATS[cat], it = list.find(x => x.id === sel) || list[0];
    const own = save.owned[cat].includes(it.id), locked = S.level() < S.LEVEL_REQ[it.rarity];
    const parts = cat === 'tables' ? `<details><summary>Mix parts from tables you own</summary>${[['felt', 'Felt'], ['frame', 'Frame'], ['cushion', 'Cushions'], ['pocket', 'Pockets'], ['leg', 'Legs'], ['lamp', 'Lighting'], ['trim', 'Decorations']].map(([p, n]) => `<div class="setting"><span>${n}</span><select data-part="${p}"><option value="">From active table</option>${TABLES.filter(t => save.owned.tables.includes(t.id)).map(t => `<option value="${t.id}" ${save.parts[p] === t.id ? 'selected' : ''}>${t.name}</option>`).join('')}</select></div>`).join('')}</details>` : '';
    const el = this.panel(`${title} · ${save.owned[cat].length}/${list.length}`, `<div class="collection"><div class="detail body">${kind ? '<div id="pv"></div><small class="muted">Drag to rotate</small>' : this.thumb(cat, it)}
      <h3>${it.name}</h3><span class="rarity" style="color:${RARITY[it.rarity][0]}">${it.rarity}</span>${it.desc ? `<p class="muted">${it.desc}</p>` : ''}${cat === 'balls' ? '<p class="muted">Cosmetic only: every cue ball plays the same.</p>' : ''}
      ${own ? `<button class="primary" data-a="use" ${save.active[cat] === it.id ? 'disabled' : ''}>${save.active[cat] === it.id ? 'In use' : 'Use this'}</button>` : `<button class="primary" data-a="buy" ${locked || save.coins < S.price(it) ? 'disabled' : ''}>${locked ? `Reach level ${S.LEVEL_REQ[it.rarity]}` : `Unlock for ● ${S.price(it)}`}</button>`}${parts}</div>
      <div class="body"><div class="cards">${this.cards(cat, list)}</div></div></div>`, {
      pick: id => { const y = el.querySelectorAll('.body')[1].scrollTop; this.collection(cat, id, back); $('#screen').querySelectorAll('.body')[1].scrollTop = y; },
      use: () => { save.active[cat] = it.id; if (cat === 'tables') save.parts = {}; persist(); this.refreshLook(cat); this.collection(cat, it.id, back); },
      buy: () => { const notes = S.buy(cat, it); if (notes) { play.unlock(); this.toast(`${it.name} unlocked`); notes.forEach(n => this.toast(n)); } this.collection(cat, it.id, back); },
    }, back);
    if (kind) { el.querySelector('#pv').append(this.preview.canvas); this.preview.show(kind, it); }
    el.querySelectorAll('[data-part]').forEach(s => s.onchange = () => { if (s.value) save.parts[s.dataset.part] = s.value; else delete save.parts[s.dataset.part]; persist(); this.applyLook(); });
  }
  refreshLook(cat) {
    if (cat === 'tables') this.applyLook();
    if (cat === 'envs') this.applyEnv();
    if (cat === 'balls' || cat === 'cues') { this.game.start({ mode: '8ball', opponent: 'human' }, true); this.view.cue.visible = false; }
  }

  shop() {
    const locked = Object.entries(CATS).flatMap(([cat, [n, list]]) => list.filter(i => !save.owned[cat].includes(i.id)).map(i => ({ cat, n, i }))).sort((a, b) => S.price(a.i) - S.price(b.i));
    this.panel('Shop', `<div class="body"><p class="muted" style="margin-bottom:10px">Coins are earned by playing. There is nothing to buy with real money, and nothing changes how the balls behave.</p><div class="cards">${locked.map(({ cat, n, i }) => `<button class="card" data-a="go" data-v="${cat}:${i.id}">${this.thumb(cat, i)}<b>${i.name}</b><small>${n}</small><span class="rarity" style="color:${RARITY[i.rarity][0]}">${i.rarity}</span><span class="coins">● ${S.price(i)} · Lv ${S.LEVEL_REQ[i.rarity]}</span></button>`).join('') || 'You own everything.'}</div></div>`,
      { go: v => { const [c, id] = v.split(':'); this.collection(c, id, () => this.shop()); } });
  }

  daily() {
    const m = S.missions();
    const block = (slot, list) => list.map(([k, label, goal, reward]) => `<div><b>${label}</b> <span class="coins">● ${reward}</span><div class="bar"><i style="width:${(save[slot].p[k] || 0) / goal * 100}%"></i></div><small class="muted">${save[slot].done.includes(k) ? 'Complete' : `${save[slot].p[k] || 0} / ${goal}`}</small></div>`).join('');
    this.panel('Daily Challenges', `<div class="body list"><p class="muted">Login streak: day ${save.login.streak}</p><h3>Today</h3>${block('daily', m.daily)}<h3 style="margin-top:14px">This week</h3>${block('weekly', m.weekly)}</div>`);
  }
  achievements() {
    this.panel(`Achievements · ${save.achieved.length}/${S.ACHIEVEMENTS.length}`, `<div class="body"><div class="cards">${S.ACHIEVEMENTS.map(a => `<div class="card glass" style="opacity:${save.achieved.includes(a.id) ? 1 : .5}"><b>${save.achieved.includes(a.id) ? '🏆 ' : ''}${a.name}</b><small>${a.desc}</small><span class="coins">● ${a.coins}</span></div>`).join('')}</div></div>`);
  }
  profile() {
    const s = save.stats;
    const rows = [['Matches won', `${s.wins}`], ['Games finished', s.games], ['Balls potted', s.pots], ['Shots that potted', s.shots ? Math.round(s.potShots / s.shots * 100) + '%' : '–'], ['Bank pots', s.banks], ['Fouls', s.fouls], ['Current / best win streak', `${s.streak} / ${s.bestStreak}`], ['Time Attack high score', save.high.time], ['Straight Pool best', save.high.straight]];
    const el = this.panel('Player Profile', `<div class="body"><div class="row"><input type="text" id="nm" maxlength="16" value="${esc(save.name)}" aria-label="Player name">${AVATARS.map(a => `<button data-a="av" data-v="${a}" class="${a === save.avatar ? 'on' : ''}">${a}</button>`).join('')}</div>
      ${rows.map(([k, v]) => `<div class="setting"><span>${k}</span><b>${v}</b></div>`).join('')}<h3 style="margin-top:14px">Match history</h3><div class="list">${save.history.map(h => `<div>${new Date(h.when).toLocaleDateString()} · ${esc(h.mode)} · <b>${esc(h.result)}</b> <span class="muted">${esc(h.detail)}</span></div>`).join('') || '<div class="muted">No games yet.</div>'}</div></div>`,
      { av: a => { save.avatar = a; persist(); this.profile(); } });
    el.querySelector('#nm').onchange = e => { save.name = e.target.value.trim() || 'Player'; persist(); };
  }

  settings(back = () => this.menu()) {
    const st = save.settings, g = st.gfx || PRESETS[st.preset];
    const sel = (k, label, opts) => `<div class="setting"><span>${label}</span><select data-g="${k}">${opts.map(([v, n]) => `<option value="${v}" ${String(g[k]) === String(v) ? 'selected' : ''}>${n}</option>`).join('')}</select></div>`;
    const onoff = [[true, 'On'], [false, 'Off']];
    const slider = (k, label) => `<div class="setting"><span>${label}</span><input type="range" min="0" max="1" step="0.05" value="${st[k]}" data-v="${k}" aria-label="${label}"></div>`;
    const el = this.panel('Settings', `<div class="body"><div class="row">${Object.keys(PRESETS).map(p => `<button data-a="preset" data-v="${p}" class="${!st.gfx && st.preset === p ? 'on' : ''}">${p[0].toUpperCase() + p.slice(1)}</button>`).join('')}${st.gfx ? '<span class="muted">Custom</span>' : ''}</div>
      ${sel('scale', 'Resolution scale', [[0.5, '50%'], [0.75, '75%'], [1, '100%'], [1.25, '125%'], [1.5, '150%']])}${sel('shadows', 'Shadow quality', [[0, 'Off'], [512, 'Low'], [1024, 'Medium'], [2048, 'High'], [4096, 'Ultra']])}
      ${sel('reflections', 'Reflection quality', [['low', 'Low'], ['medium', 'Medium'], ['high', 'High (floor mirrors)']])}${sel('textures', 'Texture quality', [[512, 'Low'], [1024, 'Standard'], [2048, 'High']])}
      ${sel('aa', 'Anti-aliasing', onoff)}${sel('ao', 'Ambient occlusion', onoff)}${sel('bloom', 'Bloom', onoff)}${sel('dof', 'Depth of field', onoff)}${sel('post', 'Post-processing', onoff)}${sel('fps', 'Frame-rate target', [[30, '30'], [60, '60'], [0, 'Display rate']])}
      <div class="setting"><span>Adapt resolution to performance</span><select id="ad">${onoff.map(([v, n]) => `<option value="${v}" ${st.adaptive === v ? 'selected' : ''}>${n}</option>`).join('')}</select></div>
      <div class="setting"><span>Aiming guide</span><select id="gd">${[['off', 'Off'], ['short', 'Short'], ['full', 'Full']].map(([v, n]) => `<option value="${v}" ${st.guide === v ? 'selected' : ''}>${n}</option>`).join('')}</select></div>
      ${slider('sfx', 'Sound effects')}${slider('music', 'Music')}
      <div class="setting"><span>Erase all progress</span><button data-a="reset">Reset</button></div></div>`, {
      preset: p => { st.preset = p; st.gfx = null; persist(); this.applyGfx(); this.settings(back); },
      reset: (_, b) => { if (b.textContent !== 'Press again to erase') { b.textContent = 'Press again to erase'; return; } S.reset(); this.applyGfx(); this.menu(); },
    }, back);
    el.querySelectorAll('[data-g]').forEach(s => s.onchange = () => {
      const k = s.dataset.g, v = s.value === 'true' ? true : s.value === 'false' ? false : isNaN(+s.value) ? s.value : +s.value;
      st.gfx = { ...g, ...st.gfx, [k]: v }; persist(); this.applyGfx(); this.settings(back);
    });
    el.querySelector('#ad').onchange = e => { st.adaptive = e.target.value === 'true'; persist(); this.applyGfx(); };
    el.querySelector('#gd').onchange = e => { st.guide = e.target.value; persist(); };
    el.querySelectorAll('input[data-v]').forEach(i => i.oninput = () => { st[i.dataset.v] = +i.value; setVolume(st.sfx, st.music); persist(); });
  }

  covered(hide) { $('#screen').style.visibility = hide ? 'hidden' : ''; }

  // ---------- match ----------
  showMatch() {
    this.screen('');
    const g = this.game, m = g.match.mode;
    const hud = $('#hud'); hud.hidden = false;
    hud.innerHTML = `<div class="players"></div>
      <div class="spin glass"><div class="ball" role="application" aria-label="Spin selector: drag the red dot"><i></i></div>Spin</div>
      <div class="power glass" role="slider" aria-label="Shot power: drag down and release"><div class="track"><div class="fill"></div></div><span>Power</span></div>
      <div class="tools"><button data-t="cam" data-v="play">Table</button><button data-t="cam" data-v="top">Top</button><button data-t="cam" data-v="free">Free</button><button data-t="cam" data-v="close">Close-up</button>
      ${g.online ? '' : '<button data-t="replay">Replay</button>'}${m === 'practice' ? '<button data-t="undo">Undo</button><button data-t="rack">Re-rack</button>' : ''}${g.match.mode !== 'trick' ? '' : '<button data-t="retry">Reset</button>'}<button data-t="place" hidden>Move cue ball</button><button data-t="rules">Rules</button><button data-t="pause">Pause</button></div>`;
    hud.querySelectorAll('[data-t]').forEach(b => b.onclick = () => {
      play.ui();
      const t = b.dataset.t;
      if (t === 'cam') { g.setCamera(b.dataset.v); this.updateHud(); }
      if (t === 'replay') g.startReplay();
      if (t === 'undo') g.undo();
      if (t === 'rack' && g.state === 'aim') { g.rerack(); g.autoAim(); }
      if (t === 'retry' && g.state === 'aim') { g.setupChallenge(); g.autoAim(); }
      if (t === 'place' && g.state === 'aim') { g.state = 'place'; this.message('Click the table to place the cue ball'); }
      if (t === 'rules') this.rules();
      if (t === 'pause') this.pause();
    });
    const pad = hud.querySelector('.spin .ball');
    const spin = e => {
      const r = pad.getBoundingClientRect();
      let x = (e.clientX - r.left) / r.width * 2 - 1, y = 1 - (e.clientY - r.top) / r.height * 2;
      const l = Math.hypot(x, y); if (l > 0.85) { x *= 0.85 / l; y *= 0.85 / l; }
      g.spin = { side: x / 0.85, top: y / 0.85 }; this.updateSpin();
    };
    pad.onpointerdown = e => { if (g.state !== 'aim') return; pad.setPointerCapture(e.pointerId); spin(e); pad.onpointermove = spin; };
    pad.onpointerup = () => pad.onpointermove = null;
    pad.ondblclick = () => { g.spin = { side: 0, top: 0 }; this.updateSpin(); };
    const pw = hud.querySelector('.power');
    pw.onpointerdown = e => {
      if (g.state !== 'aim') return;
      pw.setPointerCapture(e.pointerId);
      const y0 = e.clientY;
      pw.onpointermove = ev => g.power = Math.max(0, Math.min(1, (ev.clientY - y0) / (pw.clientHeight * 0.9)));
      pw.onpointerup = () => { pw.onpointermove = pw.onpointerup = null; this.release(); };
      pw.onpointercancel = () => { pw.onpointermove = pw.onpointerup = null; g.power = 0; };
    };
    this.updateHud();
  }
  release() { const g = this.game, p = g.power; g.power = 0; if (p > 0.02) g.shoot(0.25 + p ** 1.6 * 7.75); }
  updatePower() { const f = $('.power .fill'); if (f) f.style.height = this.game.power * 100 + '%'; }
  updateSpin() { const d = $('.spin .ball i'), s = this.game.spin; if (d) { d.style.left = 50 + s.side * 42 + '%'; d.style.top = 50 - s.top * 42 + '%'; } }
  updateClock() { const c = $('#clock'); if (c) c.textContent = this.game.time.toFixed(1); }

  updateHud() {
    const g = this.game, m = g.match, el = $('.players');
    if (!el) return;
    const dots = list => list.map(b => `<span class="dot ${b.n > 8 ? 's' : ''}" style="--c:${DOT[b.n > 8 ? b.n - 8 : b.n]}">${b.n}</span>`).join('');
    const on = g.balls.filter(b => b.n && !b.potted).sort((a, b) => a.n - b.n);
    if (RULED.includes(m.mode)) {
      el.innerHTML = [0, 1].map(i => {
        const grp = m.groups[i];
        let own = m.mode === '8ball' ? (grp ? on.filter(b => grp === 'solids' ? b.n < 8 : b.n > 8) : []) : m.turn === i && ['9ball', '10ball'].includes(m.mode) ? on : [];
        if (grp && !own.length) own = on.filter(b => b.n === 8);
        const info = m.mode === '8ball' ? (grp || 'Open table') : !SCORED.includes(m.mode) ? (m.fouls[i] ? `Fouls: ${m.fouls[i]}` : m.turn === i ? 'On the table' : 'Waiting') : `${m.scores[i]} / ${m.target}${m.mode === 'onepocket' ? (i ? ' · near corner' : ' · far corner') : ''}`;
        return `<div class="player glass ${m.turn === i ? 'turn' : ''}"><b>${i ? (g.vsAI ? '🤖' : '🎯') : save.avatar} ${esc(g.names[i])}</b><small class="muted">${info}</small><div class="dots">${dots(own)}</div></div>`;
      }).join('');
    } else {
      const s = m.mode === 'speed' ? `<b><span id="clock">${g.time.toFixed(1)}</span> s</b><small class="muted">Shots ${g.shots}${save.high.speed ? ` · Best ${save.high.speed} s` : ''}</small>`
        : m.mode === 'time' ? `<b><span id="clock">${g.time.toFixed(1)}</span> s · ${g.score} pts</b><small class="muted">Combo ×${g.combo} · Best ${save.high.time}</small>`
        : m.mode === 'trick' ? `<b>${g.challenge.name}</b><small class="muted">${g.challenge.hint} · Attempts ${g.attempts}</small>`
        : `<b>Practice</b><small class="muted">Shots ${g.shots} · Potted ${g.potCount} · Success ${g.shots ? Math.round(g.hitsMade / g.shots * 100) : 0}% · Scratches ${g.scratches}</small>`;
      el.innerHTML = `<div class="player glass turn">${s}<div class="dots">${dots(on)}</div></div>`;
    }
    document.querySelectorAll('[data-t=cam]').forEach(b => b.classList.toggle('on', b.dataset.v === g.userCam));
    const p = $('[data-t=place]'); if (p) p.hidden = !(g.state === 'aim' && m.ballInHand && RULED.includes(m.mode));
  }

  dialog(html, bind) { this.screen(`<div class="dialog glass">${html}</div>`, bind); }
  pause() {
    const g = this.game; if (g.state === 'over' || g.state === 'menu') return;
    g.paused = true;
    const resume = () => { g.paused = false; this.screen(''); };
    if (g.online) return this.dialog(`<h2>Menu</h2><p class="muted">The match carries on while this is open.</p><div class="row"><button class="primary" data-a="r">Back to the table</button><button data-a="quit">Leave and forfeit</button></div>`, { r: resume, quit: () => { g.online.leave(); this.menu(); } });
    this.dialog(`<h2>Paused</h2><div class="row"><button class="primary" data-a="r">Resume</button><button data-a="again">Restart</button><button data-a="set">Settings</button><button data-a="quit">Main menu</button></div>`, {
      r: resume, again: () => { this.screen(''); g.start(g.opts); }, set: () => this.settings(() => this.pause()), quit: () => this.menu(),
    });
  }
  rules() {
    const g = this.game; g.paused = true;
    this.dialog(`<h2>${MODES[g.match.mode]}</h2>${RULES[g.match.mode].map(r => `<p style="margin:8px 0">${r}</p>`).join('')}<p class="muted">Aim with the mouse, drag back and release to shoot. Arrow keys fine-tune. On touch, drag to aim and use the power bar.</p><div class="row"><button class="primary" data-a="ok">Got it</button></div>`,
      { ok: () => { g.paused = false; this.screen(''); } });
  }
  result(title, text, next) {
    const g = this.game;
    this.message('');
    this.dialog(`<h2>${esc(title)}</h2><p>${esc(text)}</p><div class="row">${next != null ? '<button class="primary" data-a="next">Next challenge</button>' : ''}<button class="${next != null ? '' : 'primary'}" data-a="again">${g.online ? 'Online lobby' : 'Play again'}</button><button data-a="menu">Main menu</button></div>`,
      { next: () => this.begin({ mode: 'trick', level: next }), again: () => { if (g.online) { this.menu(); this.online.open(); } else this.begin(g.opts); }, menu: () => this.menu() });
  }
}
