import { connect } from './backend.js';
import * as Ru from './rules.js';
import { save, persist, hooks, adoptCloud } from './save.js';
import { MODES } from './game.js';

const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const newCode = () => Array.from(crypto.getRandomValues(new Uint8Array(6)), n => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[n % 32]).join('');
const STALE = 90000;

export class Online {
  constructor(ui) { this.ui = ui; this.api = null; this.user = null; this.match = null; this.mode = '8ball'; }

  async init() {
    try { this.api = await connect(); } catch (e) { console.warn('Online play unavailable:', e.message); }
    if (!this.api) return;
    let timer;
    hooks.onPersist = () => {
      if (!this.user || !this.synced) return;
      clearTimeout(timer); timer = setTimeout(() => this.api.writeSave(save).catch(() => {}), 2000);
    };
    this.api.onUser(async u => {
      this.user = u; this.synced = false;
      if (u) {
        try {
          const cloud = await this.api.loadSave();
          this.synced = true; adoptCloud(u.uid, cloud);
          if (save.name === 'Player') { save.name = u.name.slice(0, 16); persist(); }
          this.ui.applyEnv(); this.ui.applyLook();
        } catch { this.ui.toast('Could not load your cloud save'); }
      }
      if (this.showing) this.open();
    });
  }

  panel(body, bind) {
    this.ui.panel('Play Online', `<div class="body">${body}<p id="err" role="alert" style="color:#ff9a8a;margin-top:10px"></p></div>`, bind, () => { this.showing = false; this.cancel(); this.ui.menu(); });
    this.showing = true;
  }
  fail(e) { const el = document.getElementById('err'); if (el) el.textContent = String(e.message || e).replace('Firebase: ', ''); }

  open() {
    if (!this.api) return this.panel('<p>Online play needs your own Firebase project. It works on the deployed Firebase website once Email sign-in and Firestore are switched on; this preview cannot connect. Two players on one screen works here.</p>', {});
    if (!this.user) return this.signInScreen();
    const modes = Ru.RULED.map(k => `<option value="${k}" ${k === this.mode ? 'selected' : ''}>${MODES[k]}</option>`).join('');
    let last = null; try { last = localStorage.getItem('ub-room'); } catch { /* ignore */ }
    this.panel(`<p class="muted">Signed in as ${esc(this.user.email)}</p>
      <div class="setting"><span>Game</span><select id="om">${modes}</select></div>
      <div class="row" style="margin:12px 0"><button class="primary" data-a="quick">Quick match</button><button data-a="create">Create private room</button></div>
      <div class="row"><input type="text" id="code" maxlength="6" placeholder="Room code" aria-label="Room code"><button data-a="join">Join</button>${last ? '<button data-a="rejoin">Rejoin last match</button>' : ''}</div>
      <div class="row" style="margin-top:14px"><button data-a="leaders">Leaderboard</button><button data-a="out">Sign out</button></div>`, {
      quick: () => this.quick().catch(e => this.fail(e)),
      create: () => this.create(false).catch(e => this.fail(e)),
      join: () => this.join(document.getElementById('code').value.trim().toUpperCase()).catch(e => this.fail(e)),
      rejoin: () => this.rejoin(last).catch(e => this.fail(e)),
      leaders: () => this.leaders().catch(e => this.fail(e)),
      out: () => this.api.signOut(),
    });
    document.getElementById('om').onchange = e => this.mode = e.target.value;
  }

  signInScreen() {
    const val = id => document.getElementById(id).value.trim();
    this.panel(`<p class="muted">Sign in with email to play online and keep your progress in the cloud.</p>
      <div class="setting"><span>Email</span><input type="text" id="em" autocomplete="email" inputmode="email"></div>
      <div class="setting"><span>Password (6 characters or more)</span><input type="password" id="pw" autocomplete="current-password" style="background:#1a130d;border:1px solid var(--line);border-radius:8px;padding:6px 10px"></div>
      <div class="setting"><span>Display name (new accounts)</span><input type="text" id="dn" maxlength="16"></div>
      <div class="row" style="margin-top:12px"><button class="primary" data-a="in">Sign in</button><button data-a="up">Create account</button><button data-a="forgot">Forgot password</button></div>`, {
      in: () => this.api.signIn(val('em'), val('pw')).catch(e => this.fail(e)),
      up: () => { save.name = val('dn') || 'Player'; persist(); this.api.signUp(val('em'), val('pw'), save.name).catch(e => this.fail(e)); },
      forgot: () => this.api.resetPassword(val('em')).then(() => this.fail('Reset email sent.')).catch(e => this.fail(e)),
    });
  }

  async leaders() {
    const rows = await this.api.leaders();
    this.panel(`<h3>Online wins</h3>${rows.map((r, i) => `<div class="setting"><span>${i + 1}. ${esc(r.name)}</span><b>${r.wins} of ${r.games}</b></div>`).join('') || '<p class="muted">No games yet.</p>'}<div class="row" style="margin-top:12px"><button data-a="b">Back to lobby</button></div>`, { b: () => this.open() });
  }

  // ---------- rooms ----------
  async create(isPublic) {
    const code = newCode(), balls = Ru.rack(this.mode), match = Ru.newMatch(this.mode);
    await this.api.createRoom(code, { mode: this.mode, public: isPublic, status: 'open', host: this.user.uid, guest: null, names: [save.name], turn: 0, seq: 0, state: JSON.stringify({ balls, match }), seen0: Date.now(), seen1: 0, winner: null });
    this.wait(code, isPublic);
  }
  wait(code, isPublic) {
    this.cancel();
    this.panel(`<h3>${isPublic ? 'Looking for an opponent…' : 'Room created'}</h3><p>Room code: <b style="font-size:28px;letter-spacing:.2em">${code}</b></p><p class="muted">Send this code to a friend. The match starts when they join.</p><button data-a="c">Cancel</button>`,
      { c: () => { this.api.updateRoom(code, { status: 'done' }).catch(() => {}); this.cancel(); this.open(); } });
    const unsub = this.api.watchRoom(code, d => { if (d.status === 'playing') { this.cancel(); this.enter(code, 0, d); } }, e => this.fail(e));
    const beat = setInterval(() => this.api.updateRoom(code, { seen0: Date.now() }).catch(() => {}), 20000);
    this.pending = () => { unsub(); clearInterval(beat); };
  }
  cancel() { this.pending?.(); this.pending = null; }

  async quick() {
    const rooms = await this.api.openRooms(this.mode);
    for (const r of rooms) {
      if (r.host === this.user.uid || Date.now() - r.seen0 > STALE) continue;
      try { return await this.join(r.code); } catch { /* someone else took it */ }
    }
    await this.create(true);
  }
  async join(code) {
    if (!/^[A-Z2-9]{6}$/.test(code)) throw new Error('Room codes are 6 letters and numbers.');
    await this.api.joinRoom(code, save.name);
    this.enter(code, 1, await this.api.getRoom(code));
  }
  async rejoin(code) {
    const d = await this.api.getRoom(code), slot = d?.host === this.user.uid ? 0 : d?.guest === this.user.uid ? 1 : -1;
    if (slot < 0 || d.status !== 'playing') { try { localStorage.removeItem('ub-room'); } catch { /* ignore */ } throw new Error('That match is over.'); }
    this.enter(code, slot, d);
  }

  // ---------- a live match ----------
  enter(code, slot, data) {
    this.showing = false;
    try { localStorage.setItem('ub-room', code); } catch { /* ignore */ }
    const m = this.match = new LiveMatch(this, code, slot, data);
    this.ui.begin({ mode: data.mode, opponent: 'human', online: m });
    m.listen();
  }
}

/** Keeps one room and the local Game in step. Shots travel as inputs; the shooter's result is authoritative. */
class LiveMatch {
  constructor(owner, code, slot, data) {
    Object.assign(this, { owner, api: owner.api, code, slot, data, seq: data.seq, played: -1, names: data.names, closed: false, joined: Date.now() });
  }
  get game() { return this.owner.ui.game; }

  listen() {
    const g = this.game;
    g.skipIntro();
    this.load(JSON.parse(this.data.state));
    this.unRoom = this.api.watchRoom(this.code, d => this.update(d), () => this.owner.ui.toast('Lost connection to the room'));
    this.watchMove();
    this.beat = setInterval(() => {
      this.api.updateRoom(this.code, { [`seen${this.slot}`]: Date.now() }).catch(() => {});
      const seen = this.data[`seen${1 - this.slot}`] || this.joined;
      if (Date.now() - Math.max(seen, this.joined) > STALE && this.data.status === 'playing') {
        this.owner.ui.toast('Your opponent has gone. You win.');
        this.api.updateRoom(this.code, { status: 'done', winner: this.slot }).catch(() => {});
      }
    }, 20000);
  }
  load(state) { this.game.adopt(state); }

  watchMove() {
    this.unMove?.();
    const seq = this.seq;
    this.unMove = this.api.watchMove(this.code, seq, move => {
      const g = this.game;
      if (this.closed || seq !== this.seq || this.played >= seq) return;
      this.played = seq;
      const { angle, speed, side, top, cx, cz } = move.input;
      const b = g.cueBall; b.x = cx; b.z = cz; b.potted = false;
      g.angle = angle; g.spin = { side, top };
      // my own unfinished shot (after a reload) is finished by me
      const mine = move.by === this.owner.user.uid;
      if (mine) g.state = 'aim';
      g.shoot(speed, !mine);
    });
  }
  send(input) { this.played = this.seq; this.api.sendMove(this.code, this.seq, input).catch(e => this.owner.ui.toast('Shot not sent: ' + e.message)); }
  commit(state) {
    this.seq++;
    const over = state.match.winner != null;
    this.api.updateRoom(this.code, { state: JSON.stringify(state), turn: state.match.turn, seq: this.seq, ...(over ? { status: 'done', winner: state.match.winner } : {}) })
      .catch(e => this.owner.ui.toast('Could not save the shot: ' + e.message));
    this.watchMove();
  }
  animated() { this.waiting = true; this.apply(); }
  apply() {
    if (!this.waiting || this.data.seq <= this.seq) return;
    this.waiting = false; this.seq = this.data.seq;
    this.game.adopt(JSON.parse(this.data.state));
    if (!this.closed) this.watchMove();
  }
  update(d) {
    if (this.closed) return;
    this.data = d; this.apply();
    const g = this.game;
    // ended without a final shot: forfeit or disconnect
    if (d.status === 'done' && d.seq === this.seq && g.state !== 'over' && !this.waiting && g.state !== 'rolling') {
      g.match.winner = d.winner ?? this.slot; g.finishMatch('Opponent left', []);
    }
  }
  finished(winner, won) { this.api.record(save.name, won).catch(() => {}); this.close(); }
  leave() { this.api.updateRoom(this.code, { status: 'done', winner: 1 - this.slot }).catch(() => {}); this.api.record(save.name, false).catch(() => {}); this.close(); }
  close() {
    if (this.closed) return;
    this.closed = true; this.unRoom?.(); this.unMove?.(); clearInterval(this.beat);
    try { localStorage.removeItem('ub-room'); } catch { /* ignore */ }
  }
}
