// Tiny synthesized cues. The AudioContext starts on the first gesture.
let ctx = null;

function audio() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === "suspended") ctx.resume();
  return ctx;
}

function tone(freq, start, dur, gain, type = "sine") {
  const a = audio();
  if (!a) return;
  const o = a.createOscillator();
  const g = a.createGain();
  o.type = type;
  o.frequency.value = freq;
  g.gain.setValueAtTime(0, a.currentTime + start);
  g.gain.linearRampToValueAtTime(gain, a.currentTime + start + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + start + dur);
  o.connect(g).connect(a.destination);
  o.start(a.currentTime + start);
  o.stop(a.currentTime + start + dur + 0.05);
}

// Canvas tearing: band-passed noise sweeping down.
export function tear() {
  const a = audio();
  if (!a) return;
  const len = 0.45;
  const buf = a.createBuffer(1, a.sampleRate * len, a.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
  const src = a.createBufferSource();
  src.buffer = buf;
  const f = a.createBiquadFilter();
  f.type = "bandpass";
  f.Q.value = 1.2;
  f.frequency.setValueAtTime(3200, a.currentTime);
  f.frequency.exponentialRampToValueAtTime(500, a.currentTime + len);
  const g = a.createGain();
  g.gain.value = 0.35;
  src.connect(f).connect(g).connect(a.destination);
  src.start();
}

export function chime() {
  [1318.5, 1975.5, 2637].forEach((f, i) => tone(f, i * 0.09, 1.1, 0.08));
}

export function tick() {
  tone(880, 0, 0.06, 0.06, "triangle");
}

export function success() {
  [523.3, 659.3, 784, 1046.5].forEach((f, i) => tone(f, i * 0.08, 0.6, 0.07));
}

export function warn() {
  tone(330, 0, 0.25, 0.08, "triangle");
  tone(262, 0.18, 0.35, 0.08, "triangle");
}

export function unlock() {
  audio();
}
