// Everything is synthesised with WebAudio: no sample files.
let ctx, sfx, music, noise, roll, musicTimer, chords, step = 0;
const vol = { sfx: 0.8, music: 0.3 };

export function start() {
  if (ctx) { ctx.resume(); return; }
  try { ctx = new AudioContext(); } catch { return; }
  sfx = ctx.createGain(); music = ctx.createGain(); sfx.connect(ctx.destination); music.connect(ctx.destination);
  setVolume(vol.sfx, vol.music);
  noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const src = ctx.createBufferSource(); src.buffer = noise; src.loop = true;
  const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 260;
  roll = ctx.createGain(); roll.gain.value = 0; src.connect(f).connect(roll).connect(sfx); src.start();
  playMusic();
}
export function setVolume(s, m) { vol.sfx = s; vol.music = m; if (ctx) { sfx.gain.value = s; music.gain.value = m * 0.5; } }

function tone(freq, dur, gain, type = 'sine', when = 0, out = sfx, attack = 0.002) {
  const t = ctx.currentTime + when, o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.value = freq;
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(out); o.start(t); o.stop(t + dur + 0.02);
}
function burst(freq, q, dur, gain, type = 'bandpass', when = 0) {
  const t = ctx.currentTime + when, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  s.buffer = noise; f.type = type; f.frequency.value = freq; f.Q.value = q;
  g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f).connect(g).connect(sfx); s.start(t, Math.random()); s.stop(t + dur + 0.02);
}
let lastHit = 0;
export const play = {
  cue(v) { if (!ctx) return; const k = Math.min(1, v / 6); burst(1800, 1.2, 0.05, 0.25 + k * 0.6); tone(190, 0.09, 0.3 * k + 0.08, 'triangle'); },
  ball(v) { if (!ctx || ctx.currentTime - lastHit < 0.012) return; lastHit = ctx.currentTime; const k = Math.min(1, v / 4); if (k < 0.01) return; burst(3600, 3, 0.028, k * 0.9 + 0.03); tone(2300 + Math.random() * 300, 0.045, k * 0.35); },
  rail(v) { if (!ctx) return; const k = Math.min(1, v / 4); burst(300, 0.8, 0.11, k * 0.8 + 0.02, 'lowpass'); tone(95, 0.12, k * 0.35); },
  pocket() { if (!ctx) return; burst(500, 1, 0.16, 0.45, 'lowpass'); tone(120, 0.2, 0.3); burst(900, 2, 0.06, 0.2, 'bandpass', 0.13); burst(700, 2, 0.08, 0.12, 'bandpass', 0.24); },
  draw() { if (ctx) burst(1200, 0.5, 0.09, 0.025); },
  ui() { if (ctx) tone(660, 0.06, 0.09, 'triangle'); },
  begin() { if (ctx) [392, 523, 659].forEach((f, i) => tone(f, 0.5, 0.12, 'triangle', i * 0.09)); },
  win() { if (ctx) [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, 0.7, 0.14, 'triangle', i * 0.12)); },
  lose() { if (ctx) [392, 349, 311, 262].forEach((f, i) => tone(f, 0.6, 0.14, 'sine', i * 0.2)); },
  unlock() { if (ctx) [880, 1109, 1319, 1760].forEach((f, i) => tone(f, 0.5, 0.1, 'sine', i * 0.07)); },
};
export function rolling(total) { if (roll) roll.gain.setTargetAtTime(Math.min(0.35, total * 0.05), ctx.currentTime, 0.05); }

export function setMood(c) { chords = c; }
const hz = n => 440 * 2 ** ((n - 69) / 12);
function playMusic() {
  clearInterval(musicTimer);
  const bar = () => {
    if (!chords || !vol.music || ctx.state !== 'running') return;
    const c = chords[step++ % chords.length];
    c.forEach(n => tone(hz(n), 4.4, 0.07, 'sine', 0, music, 1.2));
    tone(hz(c[0] - 12), 3.5, 0.13, 'triangle', 0, music, 0.1);
    for (let i = 0; i < 3; i++) tone(hz(c[(step + i * 2) % c.length] + 12), 1.2, 0.035, 'triangle', 0.9 + i * 1.05, music, 0.02);
  };
  musicTimer = setInterval(bar, 4000); bar();
}
