// Small wooden clicks made on the fly, so there are no audio files to load.
let ctx = null, on = true;
export const setSound = v => { on = v; };
export function unlockSound() {
  try { ctx ||= new (window.AudioContext || window.webkitAudioContext)(); if (ctx.state !== 'running') ctx.resume(); } catch { /* no audio here */ }
}
function knock(freq, at = 0, vol = 0.5, len = 0.07) {
  const t = ctx.currentTime + at, n = Math.floor(ctx.sampleRate * len), buf = ctx.createBuffer(1, n, ctx.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (n * 0.16));
  const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  src.buffer = buf; f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = 2.2; g.gain.value = vol * 2.4;
  src.connect(f).connect(g).connect(ctx.destination); src.start(t);
}
function tone(freq, at, len = 0.18, vol = 0.12) {
  const t = ctx.currentTime + at, o = ctx.createOscillator(), g = ctx.createGain();
  o.type = 'triangle'; o.frequency.value = freq;
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.001, t + len);
  o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + len);
}
export function play(kind) {
  if (!on || !ctx || ctx.state !== 'running') return;
  if (kind === 'move') knock(900);
  else if (kind === 'capture') { knock(1300, 0, 0.6); knock(600, 0.045, 0.5); }
  else if (kind === 'check') { knock(900); tone(740, 0.05); }
  else if (kind === 'win') [523, 659, 784].forEach((f, i) => tone(f, i * 0.11, 0.3));
  else if (kind === 'end') [440, 370].forEach((f, i) => tone(f, i * 0.14, 0.3));
  else if (kind === 'right') { tone(660, 0); tone(880, 0.09, 0.22); }
  else if (kind === 'wrong') tone(220, 0, 0.22);
}
export const soundFor = m => m.san.includes('+') || m.san.includes('#') ? 'check' : m.captured ? 'capture' : 'move';
