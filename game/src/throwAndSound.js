// throwAndSound.js — Pelita Pasang: all-synthesised WebAudio, no assets.
// Safe headless: if AudioContext is missing every method is a no-op.

const clamp01 = (v) => Math.max(0, Math.min(1, Number(v) || 0));
const rand = (a, b) => a + Math.random() * (b - a);

export function createSoundKit() {
  let ctx = null, master = null, noiseBuf = null;
  let rainGain = null, rainFilter = null, waveGain = null, waveLfo = null;
  let rainLevel = 0, waveLevel = 0.35, unlocked = false;

  function ensure() {
    if (ctx) return true;
    try {
      const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      master = ctx.createGain(); master.gain.value = 0.9;
      const comp = ctx.createDynamicsCompressor();
      master.connect(comp); comp.connect(ctx.destination);
      noiseBuf = makeNoise(ctx);
      startRainLoop(); startWaveLoop();
      return true;
    } catch { ctx = null; return false; }
  }
  function makeNoise(c) {
    const len = c.sampleRate * 2, buf = c.createBuffer(1, len, c.sampleRate);
    const d = buf.getChannelData(0); let last = 0;
    for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; last = (last + 0.02 * w) / 1.02; d[i] = (w * 0.55 + last * 2.2) * 0.6; }
    return buf;
  }
  function noiseSrc() { const s = ctx.createBufferSource(); s.buffer = noiseBuf; s.loop = true; return s; }
  function env(gainNode, t, peak, decay) {
    gainNode.gain.setValueAtTime(0.0001, t);
    gainNode.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + 0.012);
    gainNode.gain.exponentialRampToValueAtTime(0.0001, t + decay);
  }
  // Filtered noise burst — the workhorse for splashes, rustles, thunks.
  function burst({ dur = 0.2, type = 'lowpass', freq = 800, q = 0.8, peak = 0.3, sweepTo = null, delay = 0 }) {
    if (!ensure()) return;
    const t = ctx.currentTime + delay;
    const src = noiseSrc(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    f.type = type; f.frequency.setValueAtTime(freq, t); f.Q.value = q;
    if (sweepTo) f.frequency.exponentialRampToValueAtTime(Math.max(40, sweepTo), t + dur);
    env(g, t, peak, dur);
    src.connect(f); f.connect(g); g.connect(master);
    src.start(t, rand(0, 1.2)); src.stop(t + dur + 0.05);
  }
  // Pitched tone with optional glide — bells, clinks, barks, chimes.
  function tone({ freq = 440, to = null, dur = 0.3, type = 'sine', peak = 0.25, delay = 0, attack = 0.01 }) {
    if (!ensure()) return;
    const t = ctx.currentTime + delay;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (to) o.frequency.exponentialRampToValueAtTime(Math.max(30, to), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.05);
  }
  function startRainLoop() {
    const src = noiseSrc(); rainFilter = ctx.createBiquadFilter(); rainGain = ctx.createGain();
    rainFilter.type = 'lowpass'; rainFilter.frequency.value = 1600;
    rainGain.gain.value = 0;
    src.connect(rainFilter); rainFilter.connect(rainGain); rainGain.connect(master); src.start();
  }
  function startWaveLoop() {
    const src = noiseSrc(); const f = ctx.createBiquadFilter(); waveGain = ctx.createGain();
    f.type = 'lowpass'; f.frequency.value = 520; waveGain.gain.value = 0;
    waveLfo = ctx.createOscillator(); const lfoG = ctx.createGain();
    waveLfo.frequency.value = 0.09; lfoG.gain.value = 0.5;
    waveLfo.connect(lfoG); lfoG.connect(waveGain.gain);
    src.connect(f); f.connect(waveGain); waveGain.connect(master);
    src.start(); waveLfo.start();
    applyWaves();
  }
  function applyRain() {
    if (!ctx || !rainGain) return;
    const t = ctx.currentTime;
    rainGain.gain.setTargetAtTime(rainLevel * 0.16, t, 0.4);
    rainFilter.frequency.setTargetAtTime(900 + rainLevel * 1600, t, 0.4);
  }
  function applyWaves() {
    if (!ctx || !waveGain) return;
    // LFO adds ±0.5 around base via gain node; scale base so swell stays gentle.
    waveGain.gain.setTargetAtTime(waveLevel * 0.10, ctx.currentTime, 0.6);
  }
  // Rain muffles the world: quieter + darker. Returns [volMul, brightMul].
  function damp(rain) { const r = clamp01(rain ?? rainLevel); return [1 - r * 0.55, 1 - r * 0.6]; }

  return {
    unlock() {
      if (!ensure()) return false;
      try { if (ctx.state === 'suspended') ctx.resume(); } catch { /* ignore */ }
      unlocked = true; applyRain(); applyWaves();
      return true;
    },
    get unlocked() { return unlocked; },

    throwWhoosh(kind = 'stone') {
      const [v, b] = damp();
      const base = kind === 'bottle' ? 900 : kind === 'can' ? 1300 : 650;
      burst({ dur: 0.28, type: 'bandpass', freq: base * b, sweepTo: base * 2.4 * b, q: 1.6, peak: 0.20 * v });
      if (kind === 'bottle') tone({ freq: 1450 * b, to: 1900 * b, dur: 0.18, type: 'sine', peak: 0.035 * v });
      if (kind === 'can') burst({ dur: 0.12, type: 'highpass', freq: 3800 * b, peak: 0.05 * v, delay: 0.05 });
    },

    landOnSurface(kind = 'stone', surface = 'stone', rain) {
      const [v, b] = damp(rain);
      // Surface body first.
      if (surface === 'water') {
        burst({ dur: 0.42, type: 'lowpass', freq: 1100 * b, sweepTo: 320 * b, peak: 0.34 * v });
        burst({ dur: 0.3, type: 'bandpass', freq: 2100 * b, sweepTo: 900 * b, q: 1.2, peak: 0.14 * v, delay: 0.03 });
        for (let i = 0; i < 3; i++) tone({ freq: rand(700, 1300) * b, to: rand(1400, 2000) * b, dur: 0.09, peak: 0.03 * v, delay: 0.08 + i * 0.07 });
      } else if (surface === 'wood') {
        tone({ freq: 165 * b, to: 95 * b, dur: 0.22, type: 'triangle', peak: 0.42 * v });
        burst({ dur: 0.1, type: 'bandpass', freq: 750 * b, q: 2, peak: 0.18 * v });
      } else if (surface === 'mud') {
        burst({ dur: 0.3, type: 'lowpass', freq: 420 * b, sweepTo: 140 * b, peak: 0.36 * v });
        tone({ freq: 220 * b, to: 70 * b, dur: 0.24, type: 'sine', peak: 0.16 * v, delay: 0.02 });
        burst({ dur: 0.16, type: 'lowpass', freq: 600 * b, peak: 0.1 * v, delay: 0.14 });
      } else if (surface === 'grass') {
        burst({ dur: 0.32, type: 'bandpass', freq: 2600 * b, sweepTo: 1300 * b, q: 0.7, peak: 0.16 * v });
        burst({ dur: 0.2, type: 'highpass', freq: 4200 * b, peak: 0.05 * v, delay: 0.05 });
      } else { // stone / hard ground
        burst({ dur: 0.12, type: 'highpass', freq: 1800 * b, peak: 0.22 * v });
        tone({ freq: 320 * b, to: 180 * b, dur: 0.14, type: 'triangle', peak: 0.2 * v });
      }
      // Object character on top (skipped/muffled in mud & grass, splash covers water).
      if (surface === 'mud' || surface === 'grass') return;
      if (kind === 'bottle') {
        const f = rand(1500, 1750) * b;
        tone({ freq: f, dur: 0.55, peak: 0.14 * v }); tone({ freq: f * 2.76, dur: 0.3, peak: 0.05 * v });
        tone({ freq: f * 1.5, dur: 0.35, peak: 0.06 * v, delay: 0.09 });
      } else if (kind === 'can') {
        [2350, 3170, 4290].forEach((f, i) =>
          tone({ freq: f * rand(0.94, 1.06) * b, dur: 0.28 - i * 0.05, type: 'square', peak: 0.045 * v, delay: i * 0.035 }));
        burst({ dur: 0.09, type: 'highpass', freq: 5000 * b, peak: 0.08 * v });
      } else { // stone: dry knock, second bounce tick
        tone({ freq: 540 * b, to: 300 * b, dur: 0.1, type: 'triangle', peak: 0.22 * v });
        if (surface !== 'water') tone({ freq: 680 * b, to: 420 * b, dur: 0.07, type: 'triangle', peak: 0.08 * v, delay: 0.16 });
      }
    },

    bell() {
      [523.25, 1046.5, 1568, 2093].forEach((f, i) =>
        tone({ freq: f, dur: 2.6 - i * 0.45, peak: [0.30, 0.16, 0.07, 0.03][i] }));
      burst({ dur: 0.06, type: 'highpass', freq: 3000, peak: 0.06 });
    },
    lanternLit() {
      burst({ dur: 0.35, type: 'bandpass', freq: 500, sweepTo: 1800, q: 1.4, peak: 0.14 });
      tone({ freq: 880, to: 1318, dur: 0.5, peak: 0.10, delay: 0.05 });
      tone({ freq: 1760, dur: 0.7, peak: 0.05, delay: 0.16 });
      for (let i = 0; i < 4; i++) burst({ dur: 0.05, type: 'highpass', freq: 4500, peak: 0.04, delay: 0.1 + i * rand(0.05, 0.14) });
    },
    dogBark(dist = 200) {
      const v = Math.max(0.04, 1 - clamp01(dist / 700)) * damp()[0];
      const n = dist < 180 ? 3 : 2;
      for (let i = 0; i < n; i++) {
        const d = i * 0.24, f = rand(380, 460);
        tone({ freq: f, to: f * 0.55, dur: 0.14, type: 'sawtooth', peak: 0.20 * v, delay: d, attack: 0.006 });
        tone({ freq: f * 2.1, to: f * 1.2, dur: 0.11, type: 'square', peak: 0.06 * v, delay: d });
        burst({ dur: 0.1, type: 'bandpass', freq: 1100, q: 1, peak: 0.12 * v, delay: d });
      }
    },
    footsteps(surface = 'grass', running = false) {
      const [v, b] = damp(); const p = (running ? 0.20 : 0.12) * v;
      if (surface === 'water') burst({ dur: 0.22, type: 'lowpass', freq: 900 * b, sweepTo: 400 * b, peak: p * 1.3 });
      else if (surface === 'wood') { tone({ freq: 150 * b, to: 90 * b, dur: 0.13, type: 'triangle', peak: p * 1.4 }); burst({ dur: 0.06, type: 'bandpass', freq: 700 * b, peak: p * 0.6 }); }
      else if (surface === 'stone') burst({ dur: 0.07, type: 'highpass', freq: 2200 * b, peak: p * 0.9 });
      else if (surface === 'mud') { burst({ dur: 0.18, type: 'lowpass', freq: 380 * b, sweepTo: 150 * b, peak: p * 1.2 }); tone({ freq: 180 * b, to: 80 * b, dur: 0.15, peak: p * 0.5, delay: 0.03 }); }
      else burst({ dur: 0.16, type: 'bandpass', freq: 2400 * b, sweepTo: 1400 * b, q: 0.7, peak: p });
    },
    boatSplash() {
      burst({ dur: 0.7, type: 'lowpass', freq: 800, sweepTo: 260, peak: 0.30 });
      burst({ dur: 0.5, type: 'bandpass', freq: 1600, sweepTo: 700, q: 1, peak: 0.13, delay: 0.08 });
      tone({ freq: 130, to: 70, dur: 0.5, type: 'triangle', peak: 0.16 });
      for (let i = 0; i < 5; i++) burst({ dur: 0.08, type: 'bandpass', freq: rand(1200, 2400), peak: 0.05, delay: 0.25 + i * 0.11 });
    },
    setRain(level) { rainLevel = clamp01(level); if (ensure()) applyRain(); },
    setWaves(level) { waveLevel = clamp01(level); if (ensure()) applyWaves(); },
    uiClick() { tone({ freq: 1250, to: 900, dur: 0.07, type: 'triangle', peak: 0.10 }); },
    uiHover() { tone({ freq: 950, dur: 0.045, type: 'sine', peak: 0.035 }); },
    uiBack() { tone({ freq: 700, to: 520, dur: 0.09, type: 'triangle', peak: 0.08 }); },
    pickup() {
      tone({ freq: 740, to: 1100, dur: 0.14, type: 'triangle', peak: 0.10 });
      burst({ dur: 0.08, type: 'bandpass', freq: 2200, q: 1, peak: 0.04, delay: 0.02 });
    },
    drop() { burst({ dur: 0.12, type: 'lowpass', freq: 700, sweepTo: 300, peak: 0.12 }); },
    splashStep(depth = 0.5) {
      const d = clamp01(depth);
      burst({ dur: 0.2 + d * 0.18, type: 'lowpass', freq: 1000 - d * 350, sweepTo: 380, peak: 0.14 + d * 0.12 });
      if (d > 0.55) burst({ dur: 0.26, type: 'bandpass', freq: 1800, sweepTo: 800, q: 1, peak: 0.07, delay: 0.05 });
    },
    creakWood() { // pier boards underfoot / boat hull
      tone({ freq: rand(140, 210), to: rand(90, 130), dur: 0.34, type: 'sawtooth', peak: 0.035, attack: 0.09 });
      burst({ dur: 0.28, type: 'bandpass', freq: 620, q: 6, peak: 0.045 });
    },
    ropePull() {
      burst({ dur: 0.3, type: 'bandpass', freq: 900, sweepTo: 1500, q: 2.2, peak: 0.07 });
      tone({ freq: 240, to: 300, dur: 0.22, type: 'triangle', peak: 0.04, delay: 0.04 });
    },
    gull(dist = 400) {
      const v = Math.max(0.03, 1 - clamp01(dist / 900));
      for (let i = 0; i < 2; i++)
        tone({ freq: rand(1500, 1750), to: rand(950, 1150), dur: 0.32, type: 'sawtooth', peak: 0.045 * v, delay: i * 0.38, attack: 0.05 });
    },
    crickets(level = 0.5) { // one chirp cluster; call sparsely from ambient timer
      const v = clamp01(level) * (1 - rainLevel * 0.8);
      if (v <= 0.02) return;
      for (let i = 0; i < 5; i++)
        tone({ freq: 4300 + rand(-150, 150), dur: 0.05, type: 'sine', peak: 0.022 * v, delay: i * 0.085 });
    },
    thunder(dist = 0.6) { // dist 0 = overhead crack, 1 = far rumble
      const d = clamp01(dist);
      if (d < 0.45) burst({ dur: 0.5, type: 'highpass', freq: 900, sweepTo: 300, peak: 0.34 * (1 - d) });
      burst({ dur: 1.8 + d * 1.6, type: 'lowpass', freq: 320 - d * 170, sweepTo: 60, peak: 0.30 * (1 - d * 0.55), delay: d * 0.7 });
      tone({ freq: 58, to: 38, dur: 1.6, type: 'sine', peak: 0.12 * (1 - d * 0.5), delay: d * 0.7 });
    },
    dogWhine(dist = 250) {
      const v = Math.max(0.04, 1 - clamp01(dist / 700));
      tone({ freq: 820, to: 1250, dur: 0.34, type: 'sine', peak: 0.07 * v, attack: 0.08 });
      tone({ freq: 1250, to: 760, dur: 0.3, type: 'sine', peak: 0.06 * v, delay: 0.3, attack: 0.06 });
    },
    dogGrowl(dist = 200) {
      const v = Math.max(0.05, 1 - clamp01(dist / 650));
      for (let i = 0; i < 7; i++)
        tone({ freq: rand(82, 104), dur: 0.11, type: 'sawtooth', peak: 0.11 * v, delay: i * 0.1, attack: 0.02 });
      burst({ dur: 0.75, type: 'lowpass', freq: 420, peak: 0.08 * v });
    },
    setMasterVolume(level) {
      if (!ensure()) return;
      master.gain.setTargetAtTime(clamp01(level) * 0.9, ctx.currentTime, 0.1);
    },
    suspend() { try { if (ctx && ctx.state === 'running') ctx.suspend(); } catch { /* ignore */ } },
    resume() { try { if (ctx && ctx.state === 'suspended') ctx.resume(); } catch { /* ignore */ } },
    winChime() {
      [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => {
        tone({ freq: f, dur: 1.4, peak: 0.16, delay: i * 0.14 });
        tone({ freq: f * 2, dur: 0.9, peak: 0.04, delay: i * 0.14 });
      });
      this.bell();
    },
  };
}
export default createSoundKit;
