// Generates the dress Lens one-shot SFX (luxury boutique palette: soft, close, warm).
const path = require('path');
const fs = require('fs');
const audio = require('/Users/jormor/Projects/ls-extensions/plugins/ls-clad/skills/build-sfx/tools');

const PROJECT_ASSETS_SFX = '/Users/jormor/Projects/dress-lens/Assets/GeneratedSFX';
fs.mkdirSync(PROJECT_ASSETS_SFX, { recursive: true });

const SR = audio.SAMPLE_RATE;
const p = audio.sfx_presets;
const { applyFx } = audio.mix_bus;
const S = (sec) => Math.floor(sec * SR);
const isSt = (b) => !!(b && b.left);

// Layer [buf, offsetSec, gain] entries into one buffer of `len` seconds; stereo if any layer is.
function lay(len, layers) {
    const n = S(len);
    if (layers.some(([b]) => isSt(b))) {
        const out = { left: new Float32Array(n), right: new Float32Array(n) };
        for (const [b, off, g] of layers) {
            const o = S(off);
            const L = isSt(b) ? b.left : b, R = isSt(b) ? b.right : b;
            for (let i = 0; i < L.length && o + i < n; i++) { out.left[o + i] += L[i] * g; out.right[o + i] += R[i] * g; }
        }
        return out;
    }
    const out = new Float32Array(n);
    for (const [b, off, g] of layers) audio.addInto(out, b.subarray(0, Math.max(0, n - S(off))), S(off), g);
    return out;
}

// Trim/pad to exact length and apply an end fade (no tail click).
function fit(buf, len, fadeSec) {
    const n = S(len);
    const cut = (x) => { const y = new Float32Array(n); y.set(x.subarray(0, Math.min(n, x.length))); audio.fadeIn(y, 0.001); audio.fadeOut(y, fadeSec); return y; };
    return isSt(buf) ? { left: cut(buf.left), right: cut(buf.right) } : cut(buf);
}

// Amplitude envelope fn(t in 0..1) applied in place.
function shape(buf, fn) {
    const chans = isSt(buf) ? [buf.left, buf.right] : [buf];
    for (const c of chans) for (let i = 0; i < c.length; i++) c[i] *= fn(i / c.length);
    return buf;
}

const PEAK = { hover: -12, quiet: -9, mid: -3, event: -1.5 };
function out(name, buf, level) {
    buf = applyFx(buf, { hpf: 80 });
    audio.mix_bus.masterChain(buf, { normalize: 'peak', peakCeiling: Math.pow(10, PEAK[level] / 20) });
    const ch = isSt(buf) ? [buf.left, buf.right] : [buf];
    for (const c of ch) audio.fadeOut(c, 0.006);
    audio.WavBuilder.write(buf, path.join(PROJECT_ASSETS_SFX, name + '.wav'));
}

function rustle(dur, freq, opts = {}) {
    return audio.granular.grainCloud(Object.assign({
        source: 'pink', duration: dur, grainSizeMs: 18, density: 130, ampJitter: 0.6,
        filter: { type: 'bp', freq, Q: 1.3 }, panSpread: 0.3, normalize: 0.6,
    }, opts));
}

// HemHover — uiHover, pitched down a little, darker.
out('HemHover', fit(applyFx(p.uiHover({ pitch: -4 }), { lpf: 5000 }), 0.11, 0.03), 'hover');

// FabricPull — cloth-rustle grain cloud with a slow swell and drag motion (no tone).
{
    const a = rustle(0.62, 1700, { envelope: (t) => Math.sin(Math.PI * Math.min(1, t * 1.05)) });
    const b = rustle(0.62, 3600, { grainSizeMs: 10, density: 90, envelope: (t) => Math.pow(Math.sin(Math.PI * t), 2) });
    out('FabricPull', fit(applyFx(lay(0.62, [[a, 0, 1], [b, 0, 0.35]]), { lpf: 7000 }), 0.62, 0.08), 'mid');
}

// TearFree — dense cloth/paper tear grains handing off into an airy upward whoosh.
{
    const tear = audio.granular.grainCloud({
        source: 'white', duration: 0.3, grainSizeMs: 9, density: 260, pitchSpread: 5, ampJitter: 0.7,
        filter: { type: 'bp', freq: 2600, Q: 0.9 }, panSpread: 0.4, normalize: 0.7,
        envelope: (t) => Math.pow(t, 0.6) * Math.exp(-2.5 * t) * 2,
    });
    const cloth = rustle(0.3, 1400, { envelope: (t) => Math.sin(Math.PI * t) });
    const air = p.whoosh({ duration: 0.62, size: 0.9, direction: 'up' });
    const mix = lay(0.9, [[cloth, 0, 0.6], [tear, 0.02, 0.9], [air, 0.2, 0.8]]);
    out('TearFree', fit(applyFx(mix, { lpf: 8000, reverb: 'smallRoom', compressor: { threshold: -22, ratio: 3, attack: 0.004, release: 0.12, makeup: 6 } }), 0.88, 0.18), 'event');
}

// GarmentSettle — swish + rustle ending in a very soft body thud.
{
    const sw = p.swish({ duration: 0.42, size: 1.1 });
    const cl = rustle(0.45, 1500, { envelope: (t) => Math.sin(Math.PI * t) });
    const thud = p.impact({ material: 'soft', size: 0.7 });
    const mix = lay(0.75, [[sw, 0, 0.8], [cl, 0.03, 0.35], [thud, 0.34, 0.35]]);
    out('GarmentSettle', fit(applyFx(mix, { lpf: 6000 }), 0.72, 0.15), 'mid');
}

// TurnSwish — short swish with a whisper of cloth.
{
    const sw = p.swish({ duration: 0.3, size: 0.7 });
    const cl = rustle(0.3, 2200, { envelope: (t) => Math.sin(Math.PI * t) });
    out('TurnSwish', fit(applyFx(lay(0.34, [[sw, 0, 0.9], [cl, 0, 0.3]]), { lpf: 6500 }), 0.34, 0.07), 'quiet');
}

// LabelFound — slow rising maj7/9 bell glissando (magicChime recipe) with faint sparkle.
{
    const root = 74 + Math.floor(Math.random() * 4);
    const ivs = [0, 4, 7, 11, 14];
    const bells = new Float32Array(S(1.4));
    ivs.forEach((iv, i) => audio.addInto(bells, audio.synth_voices.bell(root + iv, 0.35, 70 + i * 3, 240), S(i * 0.085), 0.42 - i * 0.03));
    const st = applyFx(bells, { chorus: { voices: 2, mix: 0.2 }, lpf: 7500, reverb: 'plate', gain: 0.8 });
    const sp = p.sparkle({ duration: 1.1 });
    out('LabelFound', fit(lay(1.3, [[st, 0, 1], [sp, 0.2, 0.12]]), 1.3, 0.35), 'mid');
}

// PanelOpen — soft pop + paper flick + tiny rising air.
{
    const pop = p.uiPop({ pitch: -3 });
    const flick = rustle(0.07, 3800, { grainSizeMs: 6, density: 300, envelope: (t) => Math.exp(-5 * t) });
    const rise = audio.sweep(480, 820, 0.09, 'sine', 'exponential');
    audio.adsrExp(rise, 0.01, 0.03, 0.3, 0.05, 3);
    const mix = lay(0.24, [[flick, 0, 0.35], [pop, 0.008, 0.9], [rise, 0.01, 0.25]]);
    out('PanelOpen', fit(applyFx(mix, { lpf: 6500, reverb: 'smallRoom' }), 0.24, 0.08), 'mid');
}

// PanelClose — lower, softer, falling counterpart.
{
    const pop = p.uiPop({ pitch: -8 });
    const flick = rustle(0.06, 2600, { grainSizeMs: 6, density: 260, envelope: (t) => Math.exp(-6 * t) });
    const fall = audio.sweep(700, 380, 0.1, 'sine', 'exponential');
    audio.adsrExp(fall, 0.005, 0.03, 0.3, 0.06, 3);
    const mix = lay(0.24, [[fall, 0, 0.25], [flick, 0.01, 0.25], [pop, 0.015, 0.8]]);
    out('PanelClose', fit(applyFx(mix, { lpf: 4500, reverb: 'smallRoom' }), 0.24, 0.08), 'quiet');
}

// SizeSelect — soft physical click.
out('SizeSelect', fit(applyFx(p.uiClick({ character: 'soft', pitch: -3 }), { lpf: 6000 }), 0.1, 0.02), 'quiet');

// QuoteReady — two-bell ding-dong, trimmed, warmed.
out('QuoteReady', fit(applyFx(p.uiNotify(), { lpf: 7000 }), 0.85, 0.3), 'mid');

// OrderConfirmed — ascending bell/mallet arpeggio with sparkle dust, plus a little extra air.
{
    const s = p.uiSuccess();
    const sp = p.sparkle({ duration: 1.2 });
    const mix = lay(1.75, [[s, 0, 1], [sp, 0.25, 0.15]]);
    out('OrderConfirmed', fit(applyFx(mix, { lpf: 9000 }), 1.75, 0.5), 'event');
}

// OrderProblem — uiError pitched low and heavily low-passed so it reads as a hollow two-tone fall, not a buzz.
{
    const e = applyFx(p.uiError({ pitch: -7 }), { lpf: { freq: 650, Q: 0.6 }, reverb: 'smallRoom' });
    out('OrderProblem', fit(e, 0.6, 0.15), 'mid');
}

// Shutter — two-stage mechanical click (open + close curtains) with a small spring rattle.
{
    const c1 = p.uiClick({ character: 'sharp', pitch: -6 });
    const c2 = p.uiClick({ character: 'sharp', pitch: -9 });
    const knock = p.impact({ material: 'wood', size: 0.25 });
    const mech = audio.whiteNoise(0.045, 0.6);
    audio.bandPass(mech, 3200, 1.5);
    audio.adsrExp(mech, 0.001, 0.01, 0.3, 0.03, 4);
    const mix = lay(0.2, [[c1, 0, 0.9], [mech, 0.004, 0.3], [c2, 0.055, 0.8], [knock, 0.056, 0.25]]);
    out('Shutter', fit(applyFx(mix, { lpf: 8000 }), 0.2, 0.05), 'mid');
}

// MirrorReveal — sparkle cloud under a soft swell (fade-in envelope), lush plate.
{
    const sp = p.sparkle({ duration: 1.4 });
    shape(sp, (t) => Math.min(1, Math.pow(t / 0.35, 1.5)) * 0.85 + 0.15 * Math.min(1, t / 0.05));
    const air = p.whoosh({ duration: 0.8, size: 1.4, direction: 'up' });
    const mix = lay(1.45, [[air, 0, 0.35], [sp, 0.05, 1]]);
    audio.humanize.ampWobble(mix.left, 0.4, 0.08); audio.humanize.ampWobble(mix.right, 0.4, 0.08);
    out('MirrorReveal', fit(applyFx(mix, { lpf: 9000 }), 1.45, 0.45), 'mid');
}

// DressReturn — downward whoosh with a reversed (swelling) envelope that closes down to a soft stop.
{
    const w = p.whoosh({ duration: 0.78, size: 1.2, direction: 'down' });
    shape(w, (t) => Math.pow(Math.min(1, t / 0.8), 2));
    const cl = rustle(0.3, 1600, { envelope: (t) => Math.sin(Math.PI * t) });
    const thud = p.impact({ material: 'soft', size: 0.5 });
    const mix = lay(0.85, [[w, 0, 1], [cl, 0.45, 0.25], [thud, 0.58, 0.18]]);
    out('DressReturn', fit(applyFx(mix, { lpf: 6000 }), 0.82, 0.14), 'mid');
}

// LookCapture — soft pluck/pop with an airy upward lift.
{
    const pop = p.uiPop({ pitch: -1 });
    const pluck = audio.synth_voices.marimba(79, 0.25, 70, 240);
    const air = p.whoosh({ duration: 0.45, size: 0.7, direction: 'up' });
    const mix = lay(0.6, [[pop, 0, 0.8], [pluck, 0, 0.25], [air, 0.04, 0.45]]);
    out('LookCapture', fit(applyFx(mix, { lpf: 8000, reverb: 'smallRoom' }), 0.58, 0.18), 'mid');
}

// MatchFound — single clear warm bell, short tail.
{
    const b = audio.synth_voices.bell(76 + Math.floor(Math.random() * 3), 0.3, 80, 240);
    out('MatchFound', fit(applyFx(b, { lpf: 6500, reverb: 'smallRoom' }), 0.8, 0.35), 'mid');
}

// NoMatch — soft neutral low FM blip.
out('NoMatch', fit(applyFx(p.uiBlip({ pitch: -12 }), { lpf: 1400, reverb: 'smallRoom' }), 0.38, 0.12), 'quiet');

console.log('done');
