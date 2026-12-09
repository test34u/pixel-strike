// 纯程序化音效（WebAudio），无需任何外部资源

let ctx = null;
let master = null;
let noiseBuffer = null;
let volume = 0.6;

export function initAudio() {
  if (ctx) return;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = volume;
  master.connect(ctx.destination);

  const len = Math.floor(ctx.sampleRate * 1.2);
  noiseBuffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = noiseBuffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
}

export function resumeAudio() {
  if (ctx && ctx.state === 'suspended') ctx.resume();
}

export function setVolume(v) {
  volume = v;
  if (master) master.gain.value = v;
}

function noiseSource(duration) {
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer;
  src.loop = true;
  src.playbackRate.value = 1;
  src.start(ctx.currentTime, Math.random() * 0.5);
  src.stop(ctx.currentTime + duration + 0.02);
  return src;
}

// 枪声：噪声 + 低频冲击
export function playShot(sound = {}) {
  if (!ctx) return;
  const { freq = 220, noise = 0.5, dur = 0.12 } = sound;
  const t = ctx.currentTime;

  // 噪声层
  const src = noiseSource(dur);
  const bp = ctx.createBiquadFilter();
  bp.type = 'lowpass';
  bp.frequency.setValueAtTime(freq * 12, t);
  bp.frequency.exponentialRampToValueAtTime(Math.max(120, freq * 1.6), t + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(noise, t);
  g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
  src.connect(bp).connect(g).connect(master);

  // 低频冲击
  const osc = ctx.createOscillator();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(freq, t);
  osc.frequency.exponentialRampToValueAtTime(freq * 0.32, t + dur * 0.9);
  const og = ctx.createGain();
  og.gain.setValueAtTime(0.35, t);
  og.gain.exponentialRampToValueAtTime(0.001, t + dur * 0.9);
  osc.connect(og).connect(master);
  osc.start(t);
  osc.stop(t + dur);
}

export function playClick(freq = 900, dur = 0.05, gain = 0.18) {
  if (!ctx) return;
  const t = ctx.currentTime;
  const osc = ctx.createOscillator();
  osc.type = 'square';
  osc.frequency.setValueAtTime(freq, t);
  osc.frequency.exponentialRampToValueAtTime(freq * 0.6, t + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  osc.connect(g).connect(master);
  osc.start(t);
  osc.stop(t + dur + 0.01);
}

export function playReload() {
  playClick(520, 0.06, 0.16);
  setTimeout(() => playClick(760, 0.05, 0.15), 130);
  setTimeout(() => playClick(420, 0.07, 0.18), 320);
}

export function playHit(head = false) {
  if (!ctx) return;
  const t = ctx.currentTime;
  const osc = ctx.createOscillator();
  osc.type = 'square';
  osc.frequency.setValueAtTime(head ? 1500 : 900, t);
  osc.frequency.exponentialRampToValueAtTime(head ? 2200 : 1200, t + 0.05);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.12, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + 0.07);
  osc.connect(g).connect(master);
  osc.start(t);
  osc.stop(t + 0.08);
}

export function playKill() {
  if (!ctx) return;
  [660, 880, 1320].forEach((f, i) => setTimeout(() => playClick(f, 0.09, 0.14), i * 70));
}

export function playDeath() {
  if (!ctx) return;
  const t = ctx.currentTime;
  const osc = ctx.createOscillator();
  osc.type = 'sawtooth';
  osc.frequency.setValueAtTime(320, t);
  osc.frequency.exponentialRampToValueAtTime(60, t + 0.6);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.25, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + 0.65);
  osc.connect(g).connect(master);
  osc.start(t);
  osc.stop(t + 0.7);
}

export function playFootstep() {
  if (!ctx) return;
  const t = ctx.currentTime;
  const src = noiseSource(0.07);
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = 420;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.1, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + 0.07);
  src.connect(lp).connect(g).connect(master);
}

export function playImpact() {
  if (!ctx) return;
  const t = ctx.currentTime;
  const src = noiseSource(0.06);
  const hp = ctx.createBiquadFilter();
  hp.type = 'bandpass';
  hp.frequency.value = 1800 + Math.random() * 900;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.08, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + 0.06);
  src.connect(hp).connect(g).connect(master);
}

export function playHurt() {
  if (!ctx) return;
  const t = ctx.currentTime;
  const osc = ctx.createOscillator();
  osc.type = 'sawtooth';
  osc.frequency.setValueAtTime(180, t);
  osc.frequency.exponentialRampToValueAtTime(90, t + 0.22);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.22, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
  osc.connect(g).connect(master);
  osc.start(t);
  osc.stop(t + 0.26);
}
