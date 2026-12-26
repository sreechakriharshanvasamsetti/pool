import * as P from './physics.js';
import * as Ru from './rules.js';
import { chooseShot, LEVELS } from './ai.js';
import { CUEBALLS, CUES, CHALLENGES, goalMet } from './data.js';
import { save, persist, track } from './save.js';
import { play, rolling } from './audio.js';

export const MODES = {
  '8ball': 'Classic 8-Ball', '9ball': '9-Ball', '10ball': '10-Ball', straight: 'Straight Pool', onepocket: 'One Pocket', bank: 'Bank Pool', rotation: 'Rotation', speed: 'Speed Pool', practice: 'Practice', trick: 'Trick Shots', time: 'Time Attack',
};
const active = (list, cat) => list.find(x => x.id === save.active[cat]) || list[0];

export class Game {
  constructor(view, ui) {
    this.view = view; this.ui = ui; this.state = 'menu'; this.angle = 0; this.power = 0; this.spin = { side: 0, top: 0 };
    this.balls = []; this.acc = 0; this.paused = false; this.id = 0;
  }

  /** opts: { mode, opponent: 'easy'|'medium'|'hard'|'expert'|'human', level, target } */
  start(opts, quiet) {
    this.id++; this.opts = opts; this.paused = false; this.ui.covered(false);
    const mode = opts.mode;
    this.match = Ru.newMatch(mode, opts.target);
    this.online = opts.online || null;
    this.vsAI = Ru.RULED.includes(mode) && !this.online && opts.opponent !== 'human';
    this.names = this.online ? this.online.names : [save.name, this.vsAI ? `${LEVELS[opts.opponent].label} AI` : opts.name2 || 'Player 2'];
    if (mode === 'trick') {
      this.challenge = CHALLENGES[opts.level]; this.attempts = 0; this.setupChallenge();
    } else {
      this.balls = Ru.rack(['practice', 'time', 'speed'].includes(mode) ? '8ball' : mode);
      if (mode === 'speed') { this.time = 0; this.clock = false; this.shots = 0; }
      if (mode === 'time') { this.time = 90; this.score = 0; this.combo = 0; this.shots = 0; this.hitsMade = 0; this.clock = false; }
      if (this.remoteShot) { this.state = 'remote'; this.online.animated(); return; }
    if (mode === 'speed') {
      this.shots++;
      if (scratch) { this.time += 5; this.respotCue(); this.ui.message('Scratch: +5 seconds'); }
      this.match.isBreak = false;
      if (!this.balls.some(b => b.n && !b.potted)) return this.finishSpeed();
    } else if (mode === 'practice') { this.shots = 0; this.hitsMade = 0; this.potCount = 0; this.scratches = 0; this.history = null; }
    }
    this.view.setBalls(this.balls, active(CUEBALLS, 'balls'));
    this.view.setCue(active(CUES, 'cues'));
    this.spin = { side: 0, top: 0 }; this.power = 0; this.shotInfo = null; this.replay = null;
    this.userCam = 'play';
    if (quiet) return;
    this.state = 'intro'; this.view.camMode = 'intro'; this.view.introT = 0; play.begin();
    this.ui.showMatch();
    this.ui.message(mode === 'trick' ? `${this.challenge.name}: ${this.challenge.hint}` : MODES[mode]);
  }

  setupChallenge() {
    this.balls = this.challenge.balls.map(b => P.makeBall(...b));
    if (this.balls[0].n !== 0) this.balls.unshift(P.makeBall(0, -0.5, 0));
    this.view.setBalls(this.balls, active(CUEBALLS, 'balls'));
  }

  skipIntro() { if (this.state === 'intro') { this.view.camMode = this.userCam; this.nextTurn(); } }
  setCamera(mode) { this.userCam = mode; if (this.state !== 'rolling' && this.state !== 'replay') this.view.camMode = mode; }

  get aiTurn() { return this.vsAI && this.match.turn === 1; }
  get cueBall() { return this.balls[0]; }
  targets() { return ['practice', 'time', 'trick', 'speed'].includes(this.match.mode) ? this.balls.filter(b => b.n && !b.potted) : Ru.legalTargets(this.match, this.balls); }

  nextTurn() {
    this.view.camMode = this.userCam;
    this.power = 0; this.spin = { side: 0, top: 0 }; this.ui.updateSpin();
    const freeHand = Ru.RULED.includes(this.match.mode) && this.match.ballInHand;
    const placing = freeHand && !this.match.isBreak;   // on the break the ball starts on the head spot
    if (this.online && this.match.turn !== this.online.slot) { this.state = 'remote'; this.view.cue.visible = false; this.ui.message(`Waiting for ${this.names[this.match.turn]}`); }
    else if (this.aiTurn) { this.state = 'ai'; this.runAI(); }
    else {
      this.state = placing ? 'place' : 'aim';
      if (placing) this.ui.message(this.match.kitchen ? 'Ball in hand behind the line: click to place' : 'Ball in hand: click the table to place');
      this.autoAim();
    }
    this.ui.updateHud();
  }

  autoAim() {
    const c = this.cueBall, t = this.targets().sort((a, b) => Math.hypot(a.x - c.x, a.z - c.z) - Math.hypot(b.x - c.x, b.z - c.z))[0];
    if (t) this.angle = Math.atan2(t.z - c.z, t.x - c.x);
  }

  async runAI() {
    const id = this.id;
    this.ui.message(`${this.names[1]} is thinking…`);
    const shot = await chooseShot(this.match, this.balls, this.opts.opponent);
    if (id !== this.id) return;
    this.view.sync(this.balls, 0);
    this.angle = shot.angle; this.spin = { side: shot.side, top: shot.top };
    this.aiAnim = { t: 0, shot };
  }

  place(x, z) {
    if (!Ru.canPlace(this.balls, x, z, this.match.kitchen)) return false;
    this.cueBall.x = x; this.cueBall.z = z; return true;
  }

  shoot(speed, remote) {
    if (!['aim', 'ai'].includes(this.state) && !remote || this.paused && !this.online) return;
    this.remoteShot = !!remote;
    if (this.online && !remote) this.online.send({ angle: this.angle, speed, ...this.spin, cx: this.cueBall.x, cz: this.cueBall.z });
    if (this.match.mode === 'practice') this.history = P.cloneBalls(this.balls);
    this.startBalls = P.cloneBalls(this.balls);
    this.shotTargets = this.targets().map(b => b.n);
    this.wasBreak = this.match.isBreak;
    this.shotInfo = { speed, angle: this.angle, ...this.spin };
    P.strike(this.cueBall, this.angle, speed, this.spin.side, this.spin.top);
    this.ev = P.newEvents(); this.simT = 0; this.seen = { hits: 0, rails: 0, pots: 0 }; this.acc = 0;
    this.state = 'rolling'; this.view.cue.visible = false; this.view.hideGuides();
    if (['time', 'speed'].includes(this.match.mode)) this.clock = true;
    play.cue(speed);
    this.ui.updateHud(); this.ui.message('');
  }

  sounds() {
    const e = this.ev, s = this.seen;
    for (; s.hits < e.hits.length; s.hits++) play.ball(e.hits[s.hits].speed);
    for (; s.rails < e.rails.length; s.rails++) play.rail(e.rails[s.rails].speed);
    for (; s.pots < e.pots.length; s.pots++) play.pocket();
  }

  tick(dt) {
    if (this.paused && !this.online) { rolling(0); return; }
    if (this.match?.mode === 'speed' && this.clock && this.state !== 'over') { this.time += dt; this.ui.updateClock(); }
    if (this.match?.mode === 'time' && this.clock && this.state !== 'over') {
      this.time -= dt;
      if (this.time <= 0) { this.time = 0; this.finishTime(); }
      this.ui.updateClock();
    }
    if (this.state === 'ai' && this.aiAnim) {
      const a = this.aiAnim; a.t += dt;
      const max = Math.min(1, ((a.shot.speed - 0.25) / 7.75) ** (1 / 1.6));
      this.power = a.t < 0.5 ? 0 : max * Math.min(1, (a.t - 0.5) / 0.7);
      if (a.t > 1.35) { this.aiAnim = null; this.power = 0; this.shoot(a.shot.speed); }
    }
    let simulated = 0;
    if (this.state === 'rolling' || this.state === 'replay') {
      this.acc += Math.min(dt, 0.05) * (this.state === 'replay' ? this.replaySpeed : 1);
      while (this.acc >= P.DT) { P.step(this.balls, this.ev, this.simT); this.simT += P.DT; this.acc -= P.DT; simulated += P.DT; }
      this.sounds();
      rolling(this.balls.reduce((s, b) => s + (b.potted ? 0 : Math.hypot(b.vx, b.vz)), 0));
      if (!P.moving(this.balls) || this.simT > 25) { rolling(0); this.state === 'replay' ? this.endReplay() : this.endShot(); }
    }
    this.view.sync(this.balls, simulated);
  }

  /** The solver is deterministic, so a replay is the same shot simulated again. */
  startReplay() {
    if (this.online || !this.shotInfo || !['aim', 'place', 'over'].includes(this.state)) return;
    this.resume = { state: this.state, balls: P.cloneBalls(this.balls), cam: this.view.camMode };
    this.balls.forEach((b, i) => Object.assign(b, this.startBalls[i]));
    const s = this.shotInfo;
    P.strike(this.cueBall, s.angle, s.speed, s.side, s.top);
    this.ev = P.newEvents(); this.seen = { hits: 0, rails: 0, pots: 0 }; this.simT = 0; this.acc = 0; this.replaySpeed = 0.4;
    this.ui.covered(true); this.state = 'replay'; this.view.camMode = 'replay'; this.view.cue.visible = false; this.view.hideGuides();
    play.cue(s.speed); this.ui.updateHud(); this.ui.message('Replay at 0.4× (press R to skip)');
  }
  endReplay() {
    this.balls.forEach((b, i) => Object.assign(b, this.resume.balls[i]));
    this.ui.covered(false); this.state = this.resume.state; this.view.camMode = this.state === 'over' ? 'menu' : this.userCam;
    this.ui.message(''); this.ui.updateHud();
  }

  /** While balls roll: follow the action if a ball is about to reach a pocket, or in close-up mode. */
  focus() {
    const live = this.balls.filter(b => !b.potted);
    return live.reduce((a, b) => Math.hypot(b.vx, b.vz) > Math.hypot(a.vx, a.vz) + 0.15 ? b : a, live.find(b => b.n === 0) || live[0]);
  }

  endShot() {
    const mode = this.match.mode, ev = this.ev;
    const potted = ev.pots.filter(p => p.n !== 0), scratch = ev.pots.some(p => p.n === 0);
    const human = !this.aiTurn && !this.remoteShot;
    const banks = potted.filter(p => ev.rails.some(r => r.n === p.n && r.t < p.t && Math.hypot(r.x - p.x, r.z - p.z) > 0.2)).length;
    let notes = [];
    if (human) notes = track({ shots: 1, pots: potted.length, potShots: potted.length && !scratch ? 1 : 0, banks, breakPots: this.wasBreak && potted.length ? 1 : 0 }, potted.length * 8, potted.length * 3);

    if (mode === 'practice') {
      this.shots++; this.potCount += potted.length; if (potted.length && !scratch) this.hitsMade++; if (scratch) { this.scratches++; this.respotCue(); }
      if (!this.balls.some(b => b.n && !b.potted)) this.rerack();
      this.match.isBreak = false;
    } else if (mode === 'time') {
      this.shots++;
      if (scratch) { this.score = Math.max(0, this.score - 100); this.combo = 0; this.respotCue(); this.ui.message('Scratch −100'); }
      else if (potted.length) {
        this.combo++; this.hitsMade++;
        const pts = potted.length * 100 * this.combo + (potted.length - 1) * 50 + banks * 100;
        this.score += pts; this.ui.message(`+${pts}  combo ×${this.combo}`);
      } else this.combo = 0;
      if (!this.balls.some(b => b.n && !b.potted)) { this.rerack(); this.time += 15; this.ui.message('Table cleared: +15 seconds'); }
      this.match.isBreak = false;
      if (this.state === 'over') return;
    } else if (mode === 'trick') {
      this.attempts++;
      const ok = goalMet(this.challenge.goal, ev) && (!this.challenge.goal.leftHalf || this.cueBall.x < 0);
      if (ok) return this.finishTrick(notes);
      this.ui.message(`Not yet. Attempt ${this.attempts + 1}`);
      this.state = 'reset';
      const id = this.id;
      setTimeout(() => { if (id !== this.id) return; this.setupChallenge(); this.nextTurn(); this.ui.message(this.challenge.hint); }, 900);
      return;
    } else {
      const res = Ru.judge(this.match, this.balls, ev, this.shotTargets);
      if (res.foul && human) notes.push(...track({ fouls: 1 }));
      const text = res.foul ? `Foul: ${res.foul}` : res.message || (res.keep ? 'Nice pot' : '');
      if (this.online) this.online.commit(this.snapshot());
      if (this.match.winner != null) return this.finishMatch(res.message || text, notes);
      this.ui.message(text);
    }
    notes.forEach(n => this.ui.toast(n));
    const msg = this.ui.lastMessage;
    this.nextTurn();
    if (this.state === 'aim' && msg) this.ui.message(msg);
  }

  snapshot() { return { balls: P.cloneBalls(this.balls), match: structuredClone(this.match), text: this.ui.lastMessage || '' }; }
  /** Online: the shooter's settled table is authoritative. */
  adopt(state) {
    // keep the shooter's ball order: the solver resolves contacts in array order
    this.balls = P.cloneBalls(state.balls);
    this.match = structuredClone(state.match);
    this.remoteShot = false; this.view.sync(this.balls, 0);
    if (this.match.winner != null) return this.finishMatch(state.text || 'Match over', []);
    this.nextTurn();
    if (state.text) this.ui.message(state.text);
  }
  finishSpeed() {
    this.state = 'over'; this.view.camMode = 'menu'; this.view.cue.visible = false;
    const t = Math.round(this.time * 10) / 10, best = !save.high.speed || t < save.high.speed;
    if (best) save.high.speed = t;
    const notes = track({ games: 1 }, 120, 100);
    this.record(`${t} s`, `${this.shots} shots`); play.win(); notes.forEach(n => this.ui.toast(n));
    this.ui.result(best ? 'New best time' : 'Table cleared', `${t} seconds in ${this.shots} shots. Best: ${save.high.speed} s`);
  }

  respotCue() {
    const c = this.cueBall; Object.assign(c, { potted: false, pocket: -1, x: Ru.HEAD_X, z: 0, vx: 0, vz: 0, wx: 0, wy: 0, wz: 0 });
    while (!Ru.canPlace(this.balls, c.x, c.z, false)) c.x -= 0.01;
  }
  rerack() {
    const fresh = Ru.rack('8ball');
    this.balls.forEach(b => Object.assign(b, fresh.find(f => f.n === b.n)));
    this.match.isBreak = true;
  }
  undo() {
    if (this.match.mode !== 'practice' || !this.history || this.state !== 'aim') return;
    this.balls.forEach((b, i) => Object.assign(b, this.history[i])); this.history = null; this.autoAim();
  }

  record(result, detail) {
    save.history.unshift({ when: Date.now(), mode: MODES[this.match.mode], result, detail });
    save.history.length = Math.min(save.history.length, 20);
    persist();
  }
  finishMatch(reason, notes) {
    const won = this.match.winner === (this.online ? this.online.slot : 0);
    this.state = 'over'; this.view.camMode = 'menu'; this.view.cue.visible = false;
    let xp = 0, coins = 0;
    if (this.vsAI || this.online) {
      const k = this.online ? 2 : { easy: 1, medium: 1.6, hard: 2.4, expert: 3.5 }[this.opts.opponent];
      xp = Math.round((won ? 120 : 30) * k); coins = Math.round((won ? 100 : 20) * k);
      save.stats.streak = won ? save.stats.streak + 1 : 0;
      save.stats.bestStreak = Math.max(save.stats.bestStreak, save.stats.streak);
      if (won && save.stats.streak > 1) coins += 25 * Math.min(8, save.stats.streak);
      notes.push(...track({ games: 1, wins: won ? 1 : 0 }, xp, coins));
      this.record(won ? 'Won' : 'Lost', `vs ${this.names[this.online ? 1 - this.online.slot : 1]}${this.online ? ' (online)' : ''}`);
      if (this.online) this.online.finished(this.match.winner, won);
    } else {
      notes.push(...track({ games: 1 }, 40, 20)); xp = 40; coins = 20;
      this.record(`${this.names[this.match.winner]} won`, 'local two-player');
    }
    if (this.match.mode === 'straight') { save.high.straight = Math.max(save.high.straight, this.match.scores[0]); persist(); }
    (won || !this.vsAI && !this.online ? play.win : play.lose)();
    notes.forEach(n => this.ui.toast(n));
    this.ui.result(`${this.names[this.match.winner]} wins`, `${reason}. +${xp} XP, +${coins} coins`);
  }
  finishTime() {
    this.state = 'over'; this.id++; this.view.camMode = 'menu'; this.view.cue.visible = false; this.view.hideGuides(); rolling(0);
    const acc = this.shots ? this.hitsMade / this.shots : 0, bonus = Math.round(acc * 500), total = this.score + bonus;
    const best = total > save.high.time; save.high.time = Math.max(save.high.time, total); this.score = total;
    const notes = track({ games: 1 }, Math.round(total / 15), Math.round(total / 20));
    this.record(`${total} pts`, `${Math.round(acc * 100)}% accuracy`);
    play.win(); notes.forEach(n => this.ui.toast(n));
    this.ui.result(best ? 'New high score' : "Time's up", `${total} points, including a ${bonus} accuracy bonus. Best: ${save.high.time}`);
  }
  finishTrick(notes) {
    this.state = 'over'; this.view.camMode = 'menu';
    const i = this.opts.level, first = !save.trick[i], stars = this.attempts === 1 ? 3 : this.attempts <= 4 ? 2 : 1;
    save.trick[i] = Math.max(stars, save.trick[i] || 0);
    notes.push(...track({ tricks: first ? 1 : 0, games: 1 }, first ? 100 : 20, first ? 120 : 10));
    this.record(`Cleared ${this.challenge.name}`, `${this.attempts} attempt(s)`);
    play.win(); notes.forEach(n => this.ui.toast(n));
    this.ui.result('★'.repeat(stars) + '☆'.repeat(3 - stars), `${this.challenge.name} cleared in ${this.attempts} attempt(s)`, i + 1 < CHALLENGES.length ? i + 1 : null);
  }

  // ---------- aim guides ----------
  updateGuides() {
    const v = this.view;
    const showCue = ['aim', 'ai'].includes(this.state);
    const own = this.match?.mode === 'onepocket' && this.state !== 'menu' ? P.POCKETS[Ru.OWN_POCKET[this.match.turn]] : null;
    const mark = () => { if (own) { v.pocketMark.visible = true; v.pocketMark.position.set(own.x, 0.056, own.z); } };
    if (!showCue) { if (v.cue) v.cue.visible = false; v.hideGuides(); mark(); return; }
    v.placeCue(this.cueBall, this.angle, this.power, this.spin.side, this.spin.top);
    v.hideGuides(); mark();
    const level = this.match.mode === 'practice' && save.settings.guide !== 'off' ? 'full' : save.settings.guide;
    if (this.state === 'ai' || level === 'off') return;
    const c = this.cueBall, dx = Math.cos(this.angle), dz = Math.sin(this.angle), R = P.R;
    let dist = 9, hit = null;
    for (const b of this.balls) {
      if (b.n === 0 || b.potted) continue;
      const ex = b.x - c.x, ez = b.z - c.z, along = ex * dx + ez * dz, off = ex * ex + ez * ez - along * along;
      if (along <= 0 || off >= 4 * R * R) continue;
      const t = along - Math.sqrt(4 * R * R - off);
      if (t < dist) { dist = t; hit = b; }
    }
    const wall = (p, d, lim) => d > 0 ? (lim - p) / d : d < 0 ? (-lim - p) / d : 9;
    const tx = wall(c.x, dx, P.HX - R), tz = wall(c.z, dz, P.HZ - R), tw = Math.max(0, Math.min(tx, tz));
    if (tw < dist) { dist = tw; hit = null; }
    const gx = c.x + dx * dist, gz = c.z + dz * dist;
    v.line(0, [c.x, c.z], [gx, gz]);
    v.ghost.visible = true; v.ghost.position.set(gx, R, gz);
    if (hit) {
      const nx = (hit.x - gx) / (2 * R), nz = (hit.z - gz) / (2 * R), cos = nx * dx + nz * dz, len = level === 'full' ? 0.7 : 0.18;
      v.line(1, [hit.x, hit.z], [hit.x + nx * len * cos, hit.z + nz * len * cos]);
      v.line(2, [gx, gz], [gx + (dx - nx * cos) * len, gz + (dz - nz * cos) * len]);
      v.ghost.material.color.set(this.targets().includes(hit) ? '#ffffff' : '#ff5050');
      if (this.match.mode === 'practice') {
        const i = P.POCKETS.findIndex(p => { const ex = p.x - hit.x, ez = p.z - hit.z, a = ex * nx + ez * nz; return a > 0 && Math.abs(ex * nz - ez * nx) < 0.035; });
        if (i >= 0) { const p = P.POCKETS[i]; v.pocketMark.visible = true; v.pocketMark.position.set(p.x, 0.056, p.z); }
      }
    } else {
      v.ghost.material.color.set('#ffffff');
      if (level === 'full') v.line(3, [gx, gz], tx < tz ? [gx - dx * 0.5, gz + dz * 0.5] : [gx + dx * 0.5, gz - dz * 0.5]);
    }
  }
}
