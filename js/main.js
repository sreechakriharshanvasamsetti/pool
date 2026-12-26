import { Renderer3D, PRESETS } from './render.js';
import { Game } from './game.js';
import { UI } from './ui.js';
import { save, loginReward } from './save.js';
import * as audio from './audio.js';

const canvas = document.getElementById('table');
const gfx = () => save.settings.gfx || PRESETS[save.settings.preset];
const view = new Renderer3D(canvas, gfx());
let textures = gfx().textures, reflections = gfx().reflections, game, ui;

function applyGfx() {
  view.adapt = 1; view.setSettings(gfx());
  if (gfx().textures !== textures || gfx().reflections !== reflections) {
    textures = gfx().textures; reflections = gfx().reflections; ui.applyEnv(); ui.applyLook();
    if (game.state === 'menu') game.start({ mode: '8ball', opponent: 'human' }, true);
  }
}

ui = new UI(view, applyGfx);
game = new Game(view, ui); ui.game = game;
ui.online.init();
view.setSettings(gfx()); ui.applyEnv(); ui.applyLook();
game.start({ mode: '8ball', opponent: 'human' }, true); view.cue.visible = false;
audio.setVolume(save.settings.sfx, save.settings.music);
ui.menu();
document.getElementById('loading').remove();
const reward = loginReward();
if (reward) ui.toast(`Daily reward, day ${reward.streak}: +${reward.coins} coins`);

addEventListener('resize', () => view.resize());
addEventListener('pointerdown', () => audio.start(), { capture: true });

// ---------- table input ----------
let drag = null;
canvas.addEventListener('contextmenu', e => e.preventDefault());
canvas.addEventListener('pointerdown', e => {
  if (game.state === 'intro') return game.skipIntro();
  if (game.paused) return;
  const p = view.tablePoint(e.clientX, e.clientY);
  canvas.setPointerCapture(e.pointerId);
  if (view.camMode === 'free' && (e.button === 2 || e.shiftKey)) { drag = { orbit: true, x: e.clientX, y: e.clientY }; return; }
  if (e.button !== 0 || !p) return;
  if (game.state === 'place') { if (game.place(p.x, p.z)) { game.state = 'aim'; game.autoAim(); ui.message(''); ui.updateHud(); } return; }
  if (game.state !== 'aim') return;
  if (e.pointerType === 'touch') { drag = { touch: true }; aimAt(p); }
  else drag = { x: p.x, z: p.z };
});
const aimAt = p => { const c = game.cueBall; if (Math.hypot(p.x - c.x, p.z - c.z) > 0.02) game.angle = Math.atan2(p.z - c.z, p.x - c.x); };
canvas.addEventListener('pointermove', e => {
  if (drag?.orbit) {
    const o = view.orbit; o.az -= (e.clientX - drag.x) * 0.006; o.el = Math.max(0.12, Math.min(1.5, o.el + (e.clientY - drag.y) * 0.005));
    drag.x = e.clientX; drag.y = e.clientY; return;
  }
  if (game.paused) return;
  const p = view.tablePoint(e.clientX, e.clientY); if (!p) return;
  if (game.state === 'place') game.place(p.x, p.z);
  if (game.state !== 'aim') return;
  if (drag?.touch) aimAt(p);
  else if (drag) {                       // pulling back: direction is locked while power builds
    const back = (drag.x - p.x) * Math.cos(game.angle) + (drag.z - p.z) * Math.sin(game.angle);
    const power = Math.max(0, Math.min(1, back / 0.55));
    if (Math.abs(power - game.power) > 0.08) audio.play.draw();
    game.power = power;
  } else if (e.pointerType === 'mouse') aimAt(p);
});
canvas.addEventListener('pointerup', () => { const d = drag; drag = null; if (d && !d.orbit && !d.touch && game.state === 'aim') ui.release(); });
canvas.addEventListener('pointercancel', () => { drag = null; game.power = 0; });
canvas.addEventListener('wheel', e => {
  if (view.camMode === 'free') view.orbit.dist = Math.max(1.2, Math.min(5.5, view.orbit.dist * (1 + e.deltaY * 0.001)));
  else if (game.state === 'aim') game.angle += Math.sign(e.deltaY) * 0.0035;
}, { passive: true });
addEventListener('keydown', e => {
  if (e.target.matches('input,select')) return;
  if (e.key === 'Escape' && game.state !== 'menu') game.paused ? (game.paused = false, ui.screen('')) : ui.pause();
  if (game.state === 'intro') game.skipIntro();
  if (game.paused) return;
  if (game.state === 'aim' && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) { game.angle += (e.key === 'ArrowLeft' ? -1 : 1) * (e.shiftKey ? 0.0008 : 0.006); e.preventDefault(); }
  if (game.state === 'aim' && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) { game.power = Math.max(0, Math.min(1, game.power + (e.key === 'ArrowUp' ? 0.03 : -0.03))); e.preventDefault(); }
  if (game.state === 'aim' && (e.key === ' ' || e.key === 'Enter') && !e.target.matches('button')) { e.preventDefault(); ui.release(); }
  if (e.key.toLowerCase() === 'r') game.state === 'replay' ? game.endReplay() : game.startReplay();
});

// ---------- loop ----------
let last = performance.now(), slow = 0, fast = 0, frame = 1 / 60;
function loop(now) {
  requestAnimationFrame(loop);
  const cap = gfx().fps;
  if (cap && now - last < 1000 / cap - 2) return;
  const dt = Math.min(0.1, (now - last) / 1000); last = now;
  if (game.state === 'intro' && view.introT > 4.5) game.skipIntro();
  game.tick(dt);
  game.updateGuides(); ui.updatePower();
  view.effects(game.paused ? 0 : dt, now / 1000, game.cueBall);
  if (game.state === 'rolling') view.camMode = game.userCam === 'close' ? 'close' : game.userCam;
  view.updateCamera(dt, now / 1000, game.focus());
  view.render(); ui.preview.tick(dt);
  // adaptive resolution
  if (save.settings.adaptive && !document.hidden) {
    frame += (dt - frame) * 0.05;
    const budget = 1 / (cap || 60);
    slow = frame > budget * 1.35 ? slow + dt : 0; fast = frame < budget * 1.08 ? fast + dt : 0;
    if (slow > 2 && view.adapt > 0.5) { view.adapt -= 0.125; view.resize(); slow = 0; }
    if (fast > 10 && view.adapt < 1) { view.adapt += 0.125; view.resize(); fast = 0; }
  }
}
requestAnimationFrame(loop);
window.__ub = { game, view, ui };
