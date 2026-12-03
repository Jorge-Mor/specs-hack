// SalonAmbience — slow, sparse boutique bed: felt piano + soft vibraphone over a warm pad.
// Renders with a pre-roll and a long tail, then wraps everything outside [0, L) back into the
// loop (circular buffer) so the reverb/pad tails of the last bar sound under bar 1: seamless loop.
const path = require('path');
const fs = require('fs');
const m = require('/Users/jormor/Projects/ls-extensions/plugins/ls-clad/skills/build-music/tools');

const PROJECT_ASSETS_SFX = '/Users/jormor/Projects/dress-lens/Assets/GeneratedSFX';
fs.mkdirSync(PROJECT_ASSETS_SFX, { recursive: true });
const SR = m.SAMPLE_RATE;

// User asked for 60-72 bpm; ambient's idiomatic range is 50-70, so pick inside the overlap/request.
const bpm = 60 + Math.floor(Math.random() * 13);
const BARS = 12;
const barSec = 240 / bpm;
const L = BARS * barSec; // 40-48 s

const { chords, meta } = m.composeChords({ genre: 'ambient', voice: 'pad' });
const barsPerChord = chords.length === 2 ? 2 : 1;
console.log('harmony', JSON.stringify(meta), 'bpm', bpm, 'loopSec', L.toFixed(3), 'barsPerChord', barsPerChord);

const keyMatch = meta.key.match(/^([A-Ga-g][#b]?)(-?\d+)$/);
const scaleRoot = keyMatch[1] + (parseInt(keyMatch[2]) + 1);

// Felt piano: rolled chords, soft velocity, dark low-pass.
const pianoEv = m.chordEvents(chords, { voice: 'piano', bars: BARS, barsPerChord, velocity: 48, stagger: 0.3 });
// Warm pad underneath, throughout (keeps start/end level matched).
const padEv = m.chordEvents(chords, { voice: 'pad', bars: BARS, barsPerChord, velocity: 50, gateOverride: 0.9 });
// Sparse vibraphone line, only in the middle bars; bars 1-2, 7 and 12 stay open (space).
const melBars = new Set([2, 3, 4, 5, 7, 8, 9, 10]);
const melodyEv = m.composeMelody({
    chords, bars: BARS, barsPerChord, notesPerBar: 2, octaveShift: 1, contour: 'arch',
    scale: meta.scale, scaleRoot, restProbability: 0.45, velocityStrong: 62, velocityWeak: 48,
}).filter((e) => melBars.has(Math.floor(e.time / 4)));
// Soft low root, one per chord.
const subEv = [];
for (let bar = 0; bar < BARS; bar += barsPerChord) {
    const ch = chords[Math.floor(bar / barsPerChord) % chords.length];
    let root = ch.root; while (root > 50) root -= 12;
    subEv.push({ time: bar * 4, beats: 4 * barsPerChord * 0.9, value: root, velocity: 60 });
}

// Pre-roll of one beat so negative humanize jitter on bar 1 is not lost.
const PRE_BEATS = 1;
const shift = (evs) => evs.map((e) => Object.assign({}, e, { time: e.time + PRE_BEATS }));

const tracks = [
    m.track('feltPiano', 'piano', shift(pianoEv), { fx: { hpf: 120, lpf: 2200, reverb: 'largeHall', gain: 0.42 } }),
    m.track('pad', 'pad', shift(padEv), { fx: { hpf: 160, lpf: 2400, chorus: { voices: 3, mix: 0.35 }, reverb: 'largeHall', gain: 0.12, width: 1.2 } }),
    m.track('vibes', 'vibraphone', shift(melodyEv), { fx: { hpf: 400, lpf: 4200, reverb: 'largeHall', gain: 0.22, pan: 0.15 } }),
    m.track('low', 'subBass', shift(subEv), { fx: { lpf: 140, gain: 0.25 } }),
];

const preSec = PRE_BEATS * 60 / bpm;
const raw = m.render(tracks, { bpm, duration: preSec + L + 8, master: { normalize: 'none', peakCeiling: 0.99 } });

// Circular wrap: every rendered sample j lands at ((j - pre) mod N).
const N = Math.round(L * SR);
const pre = Math.round(preSec * SR);
const loop = { left: new Float32Array(N), right: new Float32Array(N) };
for (let j = 0; j < raw.left.length; j++) {
    const k = (((j - pre) % N) + N) % N;
    loop.left[k] += raw.left[j];
    loop.right[k] += raw.right[j];
}

// Quiet bed for under speech: peak at -7 dBFS. No fades: the wrap makes the ends continuous.
m.mix_bus.masterChain(loop, { normalize: 'peak', peakCeiling: Math.pow(10, -7 / 20), width: 1.1 });
const out = path.join(PROJECT_ASSETS_SFX, 'SalonAmbience.wav');
m.WavBuilder.write(loop, out);

// Report boundary continuity (last vs first samples).
const d = (a) => Math.abs(a[N - 1] - a[0]);
console.log('boundary jump L/R', d(loop.left).toFixed(5), d(loop.right).toFixed(5));
const rms = (a, s, e) => { let t = 0; for (let i = s; i < e; i++) t += a[i] * a[i]; return Math.sqrt(t / (e - s)); };
const w = SR * 2;
console.log('rms first2s', rms(loop.left, 0, w).toFixed(4), 'last2s', rms(loop.left, N - w, N).toFixed(4));
let md = 0; for (let i = 1; i < N; i++) md += Math.abs(loop.left[i] - loop.left[i - 1]);
console.log('mean |step| L', (md / (N - 1)).toFixed(5));
