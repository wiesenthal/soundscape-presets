const MODES = {
  major: [0, 2, 4, 5, 7, 9, 11],
  minor: [0, 2, 3, 5, 7, 8, 10],
  dorian: [0, 2, 3, 5, 7, 9, 10],
  lydian: [0, 2, 4, 6, 7, 9, 11],
  mixolydian: [0, 2, 4, 5, 7, 9, 10],
};
// Per preset: tempo, key, chord progression (scale degrees), the lead voice, drums, how big the room is, and what you hear around you
export const PRESETS = {
  Meadow: {
    bpm: 84,
    root: 55,
    mode: "major",
    prog: [1, 5, 6, 4],
    lead: "musicbox",
    pad: "warm",
    bass: "walk",
    drums: null,
    wet: 0.35,
    amb: { wind: 0.5 },
    events: { birds: 0.25, hammer: 0.07 },
  },
  Marimba: {
    bpm: 96,
    root: 50,
    mode: "dorian",
    prog: [1, 4, 1, 7],
    lead: "marimba",
    pad: "warm",
    bass: "pulse",
    drums: "shaker",
    wet: 0.25,
    amb: { hum: 0.5 },
    events: { ratchets: 0.08, blips: 0.05 },
  },
  Nocturne: {
    bpm: 100,
    root: 45,
    mode: "minor",
    prog: [1, 6, 3, 7],
    lead: "arp",
    pad: "dark",
    bass: "pulse",
    drums: "hats",
    wet: 0.4,
    amb: { fans: 0.8, hum: 0.6 },
    events: { blips: 0.35 },
  },
  Folk: {
    bpm: 100,
    root: 53,
    mode: "major",
    prog: [1, 4, 5, 1],
    lead: "pluck",
    pad: "warm",
    bass: "walk",
    drums: "shaker",
    wet: 0.3,
    amb: { wind: 0.4 },
    events: { birds: 0.2, bell: 0.05 },
  },
  Pulse: {
    bpm: 108,
    root: 52,
    mode: "minor",
    prog: [1, 6, 3, 7],
    lead: "synth",
    pad: "dark",
    bass: "eighths",
    drums: "four",
    wet: 0.35,
    amb: { crowd: 0.45 },
    events: { blips: 0.06 },
  },
  Bells: {
    bpm: 64,
    root: 52,
    mode: "lydian",
    prog: [1, 2, 1, 5],
    lead: "bell",
    pad: "air",
    bass: "long",
    drums: null,
    wet: 0.6,
    amb: { crickets: 0.5 },
    events: { chimes: 0.08 },
  },
  Clockwork: {
    bpm: 104,
    root: 48,
    mode: "mixolydian",
    prog: [1, 7, 4, 1],
    lead: "square",
    pad: "warm",
    bass: "pulse",
    drums: "tick",
    wet: 0.25,
    amb: { hum: 0.4 },
    events: { clank: 0.22, ratchet: 0.1 },
  },
  Carousel: {
    gain: 1.6,
    bpm: 160,
    root: 55,
    mode: "major",
    meter: 3,
    prog: [1, 4, 5, 1],
    lead: "calliope",
    pad: null,
    bass: "oompah",
    drums: null,
    wet: 0.3,
    amb: { crowd: 1.2 },
    events: { cheer: 0.05 },
  },
  Harp: {
    bpm: 72,
    root: 53,
    mode: "major",
    prog: [1, 6, 4, 5],
    lead: "harp",
    pad: "air",
    bass: "long",
    drums: null,
    wet: 0.5,
    amb: { stream: 0.6, wind: 0.25 },
    events: { birds: 0.3, chimes: 0.06 },
  },
};
const DEFAULT = PRESETS["Clockwork"];
const mtof = (n) => 440 * Math.pow(2, (n - 69) / 12);

function noiseBuffer(ctx, rnd, secs = 2) {
  const b = ctx.createBuffer(1, ctx.sampleRate * secs, ctx.sampleRate),
    d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = rnd() * 2 - 1;
  return b;
}
function impulse(ctx, rnd, secs) {
  const n = ctx.sampleRate * secs,
    b = ctx.createBuffer(2, n, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = b.getChannelData(c);
    for (let i = 0; i < n; i++)
      d[i] = (rnd() * 2 - 1) * Math.pow(1 - i / n, 2.6);
  }
  return b;
}

export function createEngine(ctx, dest, preset, { seed = 0.42 } = {}) {
  if (!Number.isFinite(seed) || seed < 0 || seed >= 1)
    throw new RangeError("Use a seed in [0, 1)");
  const P = preset || DEFAULT,
    scale = MODES[P.mode] || MODES.major,
    meter = P.meter || 4,
    stepDur = 60 / P.bpm / 4,
    stepsPerBar = meter * 4;
  let rs = Math.floor(seed * 2147483647) || 1;
  const rnd = () => (rs = (rs * 16807) % 2147483647) / 2147483647; // seeded, so a preset keeps its character
  const pick = (a) => a[Math.floor(rnd() * a.length)];
  const deg = (d, oct = 0) => {
    const i = d - 1,
      o = Math.floor(i / 7);
    return P.root + 12 * (o + oct) + scale[((i % 7) + 7) % 7];
  };
  const chordOf = (k) => [deg(k), deg(k + 2), deg(k + 4)];
  const nodes = [],
    NB = noiseBuffer(ctx, rnd);
  const keep = (n) => (nodes.push(n), n);

  // buses: music and ambience → room reverb → a gentle compressor → out
  const comp = keep(ctx.createDynamicsCompressor());
  comp.threshold.value = -18;
  comp.ratio.value = 4;
  comp.attack.value = 0.01;
  comp.release.value = 0.3;
  const master = keep(ctx.createGain());
  master.gain.value = 0;
  const out = keep(ctx.createGain());
  out.gain.value = 0.85 * (P.gain || 1);
  master.connect(comp).connect(out).connect(dest);
  const music = keep(ctx.createGain());
  music.gain.value = 0.9;
  music.connect(master);
  const amb = keep(ctx.createGain());
  amb.gain.value = 0.9;
  amb.connect(master);
  const verb = keep(ctx.createConvolver());
  verb.buffer = impulse(ctx, rnd, 1.6 + P.wet * 3);
  const wet = keep(ctx.createGain());
  wet.gain.value = P.wet;
  verb.connect(wet).connect(master);
  const send = (node, out, k = 1) => {
    node.connect(out);
    const s = ctx.createGain();
    s.gain.value = k;
    node.connect(s).connect(verb);
  };

  // ---- small helpers
  const osc = (type, f, t, end, out) => {
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f, t);
    o.connect(out);
    o.start(t);
    o.stop(end);
    return o;
  };
  const env = (t, a, peak, dec, out, sustainUntil = 0) => {
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(peak, t + a);
    if (sustainUntil) {
      g.gain.setValueAtTime(peak, sustainUntil);
    }
    g.gain.exponentialRampToValueAtTime(
      0.0001,
      Math.max(t + a, sustainUntil) + dec,
    );
    g.connect(out);
    return g;
  };
  const lp = (f, out, q = 0.7) => {
    const b = ctx.createBiquadFilter();
    b.type = "lowpass";
    b.frequency.value = f;
    b.Q.value = q;
    b.connect(out);
    return b;
  };
  const noise = (t, dur, out, rate = 1) => {
    const s = ctx.createBufferSource();
    s.buffer = NB;
    s.playbackRate.value = rate;
    s.connect(out);
    s.start(t, rnd() * 1.5);
    s.stop(t + dur);
  };
  const bp = (f, q, out) => {
    const b = ctx.createBiquadFilter();
    b.type = "bandpass";
    b.frequency.value = f;
    b.Q.value = q;
    b.connect(out);
    return b;
  };
  const hp = (f, out) => {
    const b = ctx.createBiquadFilter();
    b.type = "highpass";
    b.frequency.value = f;
    b.connect(out);
    return b;
  };

  // ---- instruments (t = start time, n = midi note)
  const I = {
    pad(t, notes, dur) {
      if (!P.pad) return;
      const type =
          P.pad === "dark" ? "sawtooth" : P.pad === "air" ? "sine" : "triangle",
        cut = P.pad === "dark" ? 900 : P.pad === "air" ? 2400 : 1500,
        a = Math.min(1.4, dur / 3);
      const f = lp(cut, music),
        g = env(t, a, P.pad === "air" ? 0.05 : 0.035, 1.4, f, t + dur - 0.2);
      send(f, music, 0.8);
      for (const n of notes)
        for (const det of [-7, 7]) {
          const o = osc(type, mtof(n + 12), t, t + dur + 1.6, g);
          o.detune.value = det;
        }
    },
    bass(t, n, dur, v = 1) {
      const f = lp(420, music),
        g = env(t, 0.02, 0.16 * v, Math.min(1.2, dur), f);
      osc("sine", mtof(n - 12), t, t + dur + 1.3, g);
      osc(
        "triangle",
        mtof(n - 12),
        t,
        t + dur + 1.3,
        env(t, 0.02, 0.04 * v, dur * 0.6, f),
      );
    },
    musicbox(t, n) {
      const g = env(t, 0.004, 0.09, 1.6, music);
      send(g, music, 0.9);
      osc("sine", mtof(n + 12), t, t + 1.8, g);
      osc(
        "sine",
        mtof(n + 12) * 4.02,
        t,
        t + 0.5,
        env(t, 0.002, 0.018, 0.35, music),
      );
    },
    bell(t, n) {
      const f = mtof(n + 12),
        g = env(t, 0.005, 0.08, 3.2, music);
      send(g, music, 1.2);
      const c = osc("sine", f, t, t + 3.4, g);
      const m = ctx.createOscillator(),
        mg = ctx.createGain();
      m.frequency.value = f * 3.5;
      mg.gain.setValueAtTime(f * 2, t);
      mg.gain.exponentialRampToValueAtTime(1, t + 1.6);
      m.connect(mg).connect(c.frequency);
      m.start(t);
      m.stop(t + 3.4);
    },
    marimba(t, n) {
      const g = env(t, 0.003, 0.11, 0.5, music);
      send(g, music, 0.5);
      osc("sine", mtof(n), t, t + 0.6, g);
      osc("sine", mtof(n) * 4, t, t + 0.15, env(t, 0.002, 0.03, 0.09, music));
    },
    pluck(t, n) {
      const f = ctx.createBiquadFilter();
      f.type = "lowpass";
      f.frequency.setValueAtTime(3200, t);
      f.frequency.exponentialRampToValueAtTime(500, t + 0.4);
      const g = env(t, 0.003, 0.1, 0.6, music);
      f.connect(g);
      send(g, music, 0.6);
      osc("triangle", mtof(n), t, t + 0.7, f);
    },
    harp(t, n) {
      const g = env(t, 0.004, 0.07, 1.8, music);
      send(g, music, 1);
      osc("triangle", mtof(n), t, t + 2, g);
      osc("sine", mtof(n) * 2, t, t + 1, env(t, 0.003, 0.025, 0.8, music));
    },
    square(t, n) {
      const f = lp(1700, music),
        g = env(t, 0.004, 0.035, 0.22, f);
      send(f, music, 0.4);
      osc("square", mtof(n), t, t + 0.3, g);
    },
    synth(t, n) {
      const f = ctx.createBiquadFilter();
      f.type = "lowpass";
      f.Q.value = 6;
      f.frequency.setValueAtTime(2600, t);
      f.frequency.exponentialRampToValueAtTime(420, t + 0.22);
      const g = env(t, 0.004, 0.045, 0.25, music);
      f.connect(g);
      send(g, music, 0.7);
      osc("sawtooth", mtof(n), t, t + 0.32, f);
    },
    arp(t, n) {
      const f = lp(1300, music, 3),
        g = env(t, 0.004, 0.05, 0.3, f);
      send(f, music, 0.8);
      osc("sawtooth", mtof(n), t, t + 0.35, g);
      osc("square", mtof(n) * 1.005, t, t + 0.35, g);
    },
    calliope(t, n, v = 1) {
      const g = env(t, 0.01, 0.08 * v, 0.3, music);
      send(g, music, 0.5);
      const o = osc("square", mtof(n), t, t + 0.4, lp(2600, g));
      osc("sine", mtof(n) * 2, t, t + 0.4, g);
      const vib = ctx.createOscillator(),
        vg = ctx.createGain();
      vib.frequency.value = 6.5;
      vg.gain.value = 5;
      vib.connect(vg).connect(o.frequency);
      vib.start(t);
      vib.stop(t + 0.4);
    },
    kick(t, v = 1) {
      const g = env(t, 0.002, 0.3 * v, 0.32, music);
      const o = osc("sine", 120, t, t + 0.4, g);
      o.frequency.exponentialRampToValueAtTime(42, t + 0.18);
    },
    hat(t, v = 1) {
      noise(t, 0.06, env(t, 0.001, 0.05 * v, 0.05, hp(7000, music)));
    },
    clap(t) {
      const g = env(t, 0.002, 0.12, 0.16, bp(1500, 0.8, music));
      send(g, music, 0.6);
      noise(t, 0.2, g);
    },
    shaker(t, v = 1) {
      noise(t, 0.1, env(t, 0.02, 0.025 * v, 0.07, hp(5000, music)));
    },
    tick(t, v = 1) {
      noise(t, 0.03, env(t, 0.001, 0.09 * v, 0.025, bp(3200, 4, music)));
    },
  };

  // ---- the band: one 16th-note step at a time
  let step = 0,
    walkDeg = 5,
    lastChord = null;
  function playStep(t) {
    const bar = Math.floor(step / stepsPerBar),
      s = step % stepsPerBar,
      beat = s % 4 === 0,
      beatN = Math.floor(s / 4);
    const k = P.prog[bar % P.prog.length],
      chord = chordOf(k),
      phraseEnd = bar % 4 === 3 && s >= stepsPerBar - 4;
    if (s === 0) {
      I.pad(t, chord, stepsPerBar * stepDur);
      lastChord = chord;
    }
    // bass
    if (P.bass === "walk" && beat)
      I.bass(
        t,
        beatN % 2 ? deg(k + (beatN === 3 ? 4 : 2)) : deg(k),
        stepDur * 4,
        0.8,
      );
    if (P.bass === "pulse" && s % 8 === 0) I.bass(t, deg(k), stepDur * 7);
    if (P.bass === "eighths" && s % 2 === 0)
      I.bass(t, deg(k), stepDur * 1.6, 0.7);
    if (P.bass === "long" && s === 0)
      I.bass(t, deg(k), stepsPerBar * stepDur, 0.7);
    if (P.bass === "oompah" && beat) {
      if (beatN === 0) I.bass(t, deg(k), stepDur * 3);
      else for (const n of chord) I.calliope(t, n, 0.45);
    }
    // lead
    const L = P.lead;
    if (L === "arp" && s % 2 === 0) {
      const up = [...chord, ...chord.map((n) => n + 12)];
      I.arp(t, up[(s / 2) % up.length] + 12);
    } else if (L === "synth") {
      const up = [...chord, chord[0] + 12];
      I.synth(t, up[s % up.length] + 12 + (bar % 2 && s > 8 ? 12 : 0));
    } else if (L === "harp" && s % 2 === 0) {
      const up = [...chord, ...chord.map((n) => n + 12)];
      I.harp(t, up[(s / 2) % up.length]);
    } else if (L === "calliope") {
      if (beat && !phraseEnd) melody(t, chord, beatN === 0 ? 0.9 : 0.6, 1);
    } else if (s % 2 === 0 && !phraseEnd)
      melody(t, chord, beat ? 0.8 : 0.45, 0);
    // drums
    const D = P.drums;
    if (D === "four") {
      if (beat) I.kick(t);
      if (s % 4 === 2) I.hat(t);
      if (s % 8 === 4) I.clap(t);
    }
    if (D === "hats") {
      I.hat(t, beat ? 0.9 : s % 2 ? 0.35 : 0.6);
      if (s === 0 || s === 10) I.kick(t, 0.6);
    }
    if (D === "shaker" && s % 2 === 0) I.shaker(t, beat ? 1 : 0.6);
    if (D === "tick" && s % 2 === 0) I.tick(t, beat ? 1 : 0.5);
    step++;
  }
  // a wandering tune that leans on the chord on strong beats
  function melody(t, chord, p, oct) {
    if (rnd() > p) return;
    walkDeg += pick([-2, -1, -1, 0, 1, 1, 2]);
    walkDeg = Math.max(1, Math.min(12, walkDeg));
    let n = deg(walkDeg, oct);
    if (p > 0.7) {
      n = chord.reduce((a, c) => {
        const cc = c + 12 * Math.round((n - c) / 12);
        return Math.abs(cc - n) < Math.abs(a - n) ? cc : a;
      }, n);
    }
    (I[P.lead] || I.pluck)(t, n);
  }

  // ---- ambience beds (continuous)
  const beds = [];
  const loopNoise = (out, rate = 1) => {
    const s = ctx.createBufferSource();
    s.buffer = NB;
    s.loop = true;
    s.playbackRate.value = rate;
    s.connect(out);
    s.start(ctx.currentTime, rnd() * 1.5);
    beds.push(s);
    return s;
  };
  const lfo = (param, f, depth, t0) => {
    const o = ctx.createOscillator(),
      g = ctx.createGain();
    o.frequency.value = f;
    g.gain.value = depth;
    o.connect(g).connect(param);
    o.start(t0);
    beds.push(o);
  };
  const t0 = ctx.currentTime;
  const A = P.amb || {};
  if (A.wind) {
    const g = keep(ctx.createGain());
    g.gain.value = 0.05 * A.wind;
    send(g, amb, 0.4);
    const f = bp(500, 0.6, g);
    loopNoise(f);
    lfo(f.frequency, 0.07, 280, t0);
    lfo(g.gain, 0.11, 0.03 * A.wind, t0);
  }
  if (A.fans) {
    const g = keep(ctx.createGain());
    g.gain.value = 0.07 * A.fans;
    g.connect(amb);
    loopNoise(lp(320, g));
  }
  if (A.hum) {
    const g = keep(ctx.createGain());
    g.gain.value = 0.012 * A.hum;
    g.connect(amb);
    for (const f of [60, 120, 180]) {
      const o = ctx.createOscillator();
      o.frequency.value = f;
      o.connect(g);
      o.start(t0);
      beds.push(o);
    }
  }
  if (A.stream) {
    const g = keep(ctx.createGain());
    g.gain.value = 0.045 * A.stream;
    send(g, amb, 0.3);
    const f = bp(1700, 1.1, g);
    loopNoise(f, 0.8);
    lfo(f.frequency, 3.1, 500, t0);
    lfo(g.gain, 5.3, 0.02 * A.stream, t0);
  }
  if (A.crowd) {
    const g = keep(ctx.createGain());
    g.gain.value = 0.06 * A.crowd;
    send(g, amb, 0.5);
    for (const [f, r] of [
      [380, 0.7],
      [720, 1.3],
      [1150, 1.9],
    ]) {
      const band = keep(ctx.createGain());
      band.gain.value = 0.5;
      band.connect(g);
      loopNoise(bp(f, 3.5, band), 0.9 + rnd() * 0.2);
      lfo(band.gain, r + rnd(), 0.45, t0);
    }
  }
  if (A.crickets) {
    const g = keep(ctx.createGain());
    g.gain.value = 0;
    send(g, amb, 0.6);
    const o = ctx.createOscillator();
    o.frequency.value = 4400;
    o.connect(g);
    o.start(t0);
    beds.push(o);
    lfo(g.gain, 28, 0.006 * A.crickets, t0);
  }

  // Timed accents share the ambience bus.
  const EV = {
    birds(t) {
      const out = amb,
        n = 2 + Math.floor(rnd() * 5),
        base = 2400 + rnd() * 1800;
      for (let i = 0; i < n; i++) {
        const tt = t + i * (0.09 + rnd() * 0.12),
          o = osc("sine", base, tt, tt + 0.14, env(tt, 0.005, 0.05, 0.1, out));
        o.frequency.exponentialRampToValueAtTime(
          base * (1.2 + rnd() * 0.5),
          tt + 0.05,
        );
        o.frequency.exponentialRampToValueAtTime(base * 0.9, tt + 0.12);
      }
    },
    hammer(t) {
      const out = amb;
      for (let i = 0; i < 3; i++) {
        const tt = t + i * 0.42,
          g = env(tt, 0.001, 0.09, 0.35, out);
        const c = osc("sine", 620, tt, tt + 0.4, g);
        const m = ctx.createOscillator(),
          mg = ctx.createGain();
        m.frequency.value = 620 * 2.76;
        mg.gain.value = 900;
        m.connect(mg).connect(c.frequency);
        m.start(tt);
        m.stop(tt + 0.4);
      }
    },
    bell(t) {
      const out = amb;
      [0, 0.35].forEach((d, i) => {
        const g = env(t + d, 0.002, 0.06, 1.6, out);
        osc("sine", mtof(P.root + 24 + (i ? 7 : 12)), t + d, t + d + 1.8, g);
        osc(
          "sine",
          mtof(P.root + 24 + (i ? 7 : 12)) * 2.4,
          t + d,
          t + d + 0.6,
          env(t + d, 0.002, 0.02, 0.5, out),
        );
      });
    },
    ratchets(t) {
      const out = amb;
      for (let i = 0; i < 12; i++) {
        const tt = t + i * 0.11;
        noise(
          tt,
          0.08,
          env(tt, 0.005, 0.03, 0.06, bp(2400 + (i % 2) * 600, 3, out)),
        );
      }
    },
    blips(t) {
      const out = amb;
      const n = 2 + Math.floor(rnd() * 4);
      for (let i = 0; i < n; i++) {
        const tt = t + i * 0.07;
        osc(
          rnd() > 0.5 ? "square" : "sine",
          1200 + Math.floor(rnd() * 6) * 300,
          tt,
          tt + 0.06,
          env(tt, 0.002, 0.025, 0.04, lp(4000, out)),
        );
      }
    },
    clank(t) {
      const out = amb;
      const f = 300 + rnd() * 500,
        g = env(t, 0.001, 0.08, 0.5, out),
        c = osc("sine", f, t, t + 0.6, g);
      const m = ctx.createOscillator(),
        mg = ctx.createGain();
      m.frequency.value = f * 2.71;
      mg.gain.setValueAtTime(f * 3, t);
      mg.gain.exponentialRampToValueAtTime(10, t + 0.3);
      m.connect(mg).connect(c.frequency);
      m.start(t);
      m.stop(t + 0.6);
    },
    ratchet(t) {
      const out = amb;
      for (let i = 0; i < 8; i++) {
        const tt = t + i * 0.045;
        noise(tt, 0.02, env(tt, 0.001, 0.06, 0.015, bp(4200, 6, out)));
      }
    },
    chimes(t) {
      const out = amb;
      const pent = [0, 2, 4, 7, 9];
      for (let i = 0; i < 4 + rnd() * 4; i++) {
        const tt = t + i * (0.12 + rnd() * 0.25),
          n = P.root + 36 + pick(pent),
          g = env(tt, 0.002, 0.03, 2.2, out);
        osc("sine", mtof(n), tt, tt + 2.4, g);
        osc(
          "sine",
          mtof(n) * 2.76,
          tt,
          tt + 0.8,
          env(tt, 0.002, 0.008, 0.6, out),
        );
      }
    },
    cheer(t) {
      const out = amb;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(0.06, t + 0.5);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 2.6);
      g.connect(out);
      noise(t, 2.7, bp(1100, 1.2, g));
    },
  };
  const nextEv = {};
  for (const k of Object.keys(P.events || {}))
    nextEv[k] = ctx.currentTime + 1 + rnd() * 4;

  // schedule everything that starts before `until` (seconds on ctx's clock)
  let nextT = ctx.currentTime + 0.1;
  function schedule(until) {
    while (nextT < until) {
      playStep(nextT);
      nextT +=
        stepDur *
        (P.lead === "square" && step % 2
          ? 1.12
          : P.lead === "square"
            ? 0.88
            : 1);
    } // swing the alternating steps
    for (const [k, rate] of Object.entries(P.events || {}))
      while (nextEv[k] < until) {
        EV[k](nextEv[k]);
        nextEv[k] += -Math.log(1 - rnd()) / rate;
      }
  }
  return {
    schedule,
    master,
    music,
    amb,
    fadeTo(v, secs = 1.5) {
      const t = ctx.currentTime;
      master.gain.cancelScheduledValues(t);
      master.gain.setValueAtTime(master.gain.value, t);
      master.gain.linearRampToValueAtTime(v, t + secs);
    },

    stop() {
      beds.forEach((b) => {
        try {
          b.stop();
        } catch {}
      });
      nodes.forEach((n) => {
        try {
          n.disconnect();
        } catch {}
      });
    },
    get step() {
      return step;
    },
  };
}

export async function renderWav(name, secs = 20, seed = 0.42) {
  if (!Object.hasOwn(PRESETS, name)) throw new RangeError("Unknown preset");
  if (!Number.isInteger(secs) || secs < 1 || secs > 60)
    throw new RangeError("Choose 1 to 60 whole seconds");
  const sr = 44100,
    ctx = new OfflineAudioContext(2, sr * secs, sr),
    E = createEngine(ctx, ctx.destination, PRESETS[name], { seed });
  E.master.gain.setValueAtTime(0.85, 0);
  E.master.gain.setValueAtTime(0.85, secs - 0.25);
  E.master.gain.linearRampToValueAtTime(0, secs);
  E.schedule(secs);
  const buf = await ctx.startRendering();
  const L = buf.getChannelData(0),
    R = buf.getChannelData(1);
  let peak = 0,
    sum = 0;
  for (let i = 0; i < L.length; i++) {
    L[i] = Math.max(-0.85, Math.min(0.85, L[i]));
    R[i] = Math.max(-0.85, Math.min(0.85, R[i]));
    const v = Math.max(Math.abs(L[i]), Math.abs(R[i]));
    peak = Math.max(peak, v);
    sum += L[i] * L[i];
  }
  const out = new DataView(new ArrayBuffer(44 + L.length * 4)),
    w = (o, s) =>
      [...s].forEach((c, i) => out.setUint8(o + i, c.charCodeAt(0)));
  w(0, "RIFF");
  out.setUint32(4, 36 + L.length * 4, true);
  w(8, "WAVEfmt ");
  out.setUint32(16, 16, true);
  out.setUint16(20, 1, true);
  out.setUint16(22, 2, true);
  out.setUint32(24, sr, true);
  out.setUint32(28, sr * 4, true);
  out.setUint16(32, 4, true);
  out.setUint16(34, 16, true);
  w(36, "data");
  out.setUint32(40, L.length * 4, true);
  for (let i = 0; i < L.length; i++) {
    out.setInt16(44 + i * 4, Math.max(-1, Math.min(1, L[i])) * 32767, true);
    out.setInt16(46 + i * 4, Math.max(-1, Math.min(1, R[i])) * 32767, true);
  }
  return { wav: out.buffer, peak, rms: Math.sqrt(sum / L.length) };
}
