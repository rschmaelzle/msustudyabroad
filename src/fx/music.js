// music.js — soft generative background music, synthesized live with Web Audio (no files, no licensing).
// Each place has its own mood: a slow pad plus sparse plucked notes in a characteristic scale.
// Music crossfades between places and ducks under the guide's voice. Kept deliberately quiet.
import { audioCtx } from './sfx.js';

const LEVEL = 0.075; // overall loudness: "just slightly in the background"

const MOODS = {
  // a calm, open arrival
  hub: { root: 50, scale: [0, 2, 4, 7, 9, 11], prog: [0, 5, 9, 7], voice: 'bell', bpm: 56, density: 0.18 },
  // major pentatonic, zither-like plucks with a little pitch bend
  china: { root: 50, scale: [0, 2, 4, 7, 9], prog: [0, 9, 7, 0], voice: 'zither', bpm: 66, density: 0.32 },
  // Phrygian dominant, nylon-guitar arpeggios
  spain: { root: 45, scale: [0, 1, 4, 5, 7, 8, 10], prog: [0, 10, 8, 1], voice: 'guitar', bpm: 80, density: 0.42 },
  // highlife-flavoured major pentatonic, marimba on a syncopated pattern, soft shaker
  nigeria: {
    root: 53, scale: [0, 2, 4, 7, 9], prog: [0, 5, 7, 5], voice: 'marimba', bpm: 96, density: 0.55,
    pattern: [1, 0, 1, 1, 0, 1, 0, 1], shaker: true,
  },
};

const hz = (midi) => 440 * Math.pow(2, (midi - 69) / 12);

export function createMusic() {
  let ac = null, master = null, out = null, verb = null;
  let bus = null, mood = null, nextTime = 0, step = 0, lastDeg = 0, timer = null;
  let muted = false;

  function init() {
    if (ac) return true;
    ac = audioCtx();
    if (!ac) return false;
    out = ac.createGain();
    out.gain.value = 0;
    master = ac.createGain(); // ducking happens here
    master.gain.value = 1;
    verb = ac.createConvolver();
    verb.buffer = impulse(ac, 3.2);
    const wet = ac.createGain();
    wet.gain.value = 0.45;
    master.connect(out);
    master.connect(verb).connect(wet).connect(out);
    out.connect(ac.destination);
    return true;
  }

  function play(id) {
    if (!init()) return;
    const m = MOODS[id] || MOODS.hub;
    if (m === mood) return;
    // fade the old bus out (its already-scheduled notes ring out), start a fresh one
    if (bus) {
      const old = bus;
      old.gain.setTargetAtTime(0, ac.currentTime, 0.5);
      setTimeout(() => old.disconnect(), 4000);
    }
    bus = ac.createGain();
    bus.gain.value = 0;
    bus.gain.setTargetAtTime(1, ac.currentTime + 0.3, 0.8);
    bus.connect(master);
    mood = m;
    step = 0;
    lastDeg = 0;
    nextTime = ac.currentTime + 0.1;
    out.gain.setTargetAtTime(muted ? 0 : LEVEL, ac.currentTime, 0.6);
    timer ||= setInterval(tick, 60);
  }

  function tick() {
    if (!mood || ac.state !== 'running') return;
    const eighth = 60 / mood.bpm / 2;
    while (nextTime < ac.currentTime + 0.25) {
      schedule(step, nextTime, eighth);
      nextTime += eighth;
      step++;
    }
  }

  function schedule(s, t, eighth) {
    const m = mood, b = bus;
    // pad: a new chord every 4 bars
    if (s % 32 === 0) {
      const off = m.prog[Math.floor(s / 32) % m.prog.length];
      pad(t, [0, 4, 7, 11].map((n) => m.root - 12 + off + n), eighth * 32, b);
    }
    // melody
    const pat = m.pattern ? m.pattern[s % m.pattern.length] : 1;
    const p = m.pattern ? (pat ? m.density : 0.04) : m.density * (s % 2 === 0 ? 1 : 0.4);
    if (Math.random() < p) {
      lastDeg = Math.max(0, Math.min(m.scale.length * 2 - 1, lastDeg + Math.round((Math.random() - 0.5) * 4)));
      const midi = m.root + 12 + m.scale[lastDeg % m.scale.length] + 12 * Math.floor(lastDeg / m.scale.length);
      VOICES[m.voice](ac, t + (Math.random() - 0.5) * 0.015, hz(midi), b);
    }
    if (m.shaker && s % 2 === 1) shaker(ac, t, b, s % 4 === 3 ? 0.05 : 0.025);
  }

  function pad(t, notes, dur, dest) {
    const f = ac.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 900;
    const g = ac.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.09, t + 2.5);
    g.gain.setValueAtTime(0.09, t + dur - 1);
    g.gain.linearRampToValueAtTime(0, t + dur + 2);
    f.connect(g).connect(dest);
    for (const n of notes) {
      for (const det of [-6, 6]) {
        const o = ac.createOscillator();
        o.type = 'triangle';
        o.frequency.value = hz(n);
        o.detune.value = det;
        o.connect(f);
        o.start(t);
        o.stop(t + dur + 2.1);
      }
    }
  }

  return {
    play,
    setMuted(m) {
      muted = m;
      if (out) out.gain.setTargetAtTime(m ? 0 : LEVEL, ac.currentTime, 0.3);
    },
    // dip under the guide's voice for `seconds`, then come back up
    duck(seconds) {
      if (!ac) return;
      const t = ac.currentTime;
      master.gain.cancelScheduledValues(t);
      master.gain.setTargetAtTime(0.35, t, 0.25);
      master.gain.setTargetAtTime(1, t + seconds, 1.2);
    },
  };
}

// ---------------------------------------------------------------- instruments
function env(ac, t, peak, attack, decay, dest) {
  const g = ac.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
  g.connect(dest);
  return g;
}

function osc(ac, type, f, t, dur, dest) {
  const o = ac.createOscillator();
  o.type = type;
  o.frequency.value = f;
  o.connect(dest);
  o.start(t);
  o.stop(t + dur);
  return o;
}

const VOICES = {
  bell(ac, t, f, dest) {
    osc(ac, 'sine', f, t, 3, env(ac, t, 0.18, 0.01, 2.6, dest));
    osc(ac, 'sine', f * 2.76, t, 1.5, env(ac, t, 0.04, 0.005, 1.2, dest));
  },
  zither(ac, t, f, dest) {
    const lp = ac.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 2600;
    lp.connect(env(ac, t, 0.2, 0.004, 1.7, dest));
    const o = osc(ac, 'triangle', f * 1.012, t, 2, lp);
    o.frequency.exponentialRampToValueAtTime(f, t + 0.09);
    osc(ac, 'sine', f * 2, t, 1, env(ac, t, 0.05, 0.003, 0.6, dest));
  },
  guitar(ac, t, f, dest) {
    const lp = ac.createBiquadFilter();
    lp.type = 'lowpass';
    lp.Q.value = 0.7;
    lp.frequency.setValueAtTime(3200, t);
    lp.frequency.exponentialRampToValueAtTime(500, t + 0.35);
    lp.connect(env(ac, t, 0.16, 0.003, 1.3, dest));
    osc(ac, 'sawtooth', f, t, 1.5, lp);
  },
  marimba(ac, t, f, dest) {
    osc(ac, 'sine', f, t, 0.8, env(ac, t, 0.22, 0.004, 0.55, dest));
    osc(ac, 'sine', f * 4, t, 0.2, env(ac, t, 0.05, 0.002, 0.12, dest));
  },
};

let noiseBuf = null;
function shaker(ac, t, dest, level) {
  if (!noiseBuf) {
    noiseBuf = ac.createBuffer(1, ac.sampleRate * 0.2, ac.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const src = ac.createBufferSource();
  src.buffer = noiseBuf;
  const hp = ac.createBiquadFilter();
  hp.type = 'highpass';
  hp.frequency.value = 6000;
  src.connect(hp).connect(env(ac, t, level, 0.01, 0.08, dest));
  src.start(t);
  src.stop(t + 0.15);
}

function impulse(ac, seconds) {
  const n = Math.floor(ac.sampleRate * seconds);
  const buf = ac.createBuffer(2, n, ac.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = buf.getChannelData(c);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 3);
  }
  return buf;
}
