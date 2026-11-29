// Synthesize a warm, organic acoustic arrangement of "Oh Shenandoah" (traditional, public domain)
// in D Major using Karplus-Strong fingerpicked acoustic guitar, warm mellow felt/parlor piano,
// delicate acoustic harp-guitar harmonics, and a soft woody low-passed cello bass cushion.
// Usage:
//   node gen_shenandoah.mjs --audition   -> renders ~84s 2-verse audition MP3 to verify by ear
//   node gen_shenandoah.mjs --full       -> renders 26-minute seamless score_shenandoah_26m.wav

import fs from "fs";
import path from "path";
import { execFileSync } from "child_process";

const SCRATCH = path.resolve(import.meta.dirname, "..", ".cache", "video_build");
fs.mkdirSync(SCRATCH, { recursive: true });

const SR = 44100;
const MODE = process.argv.includes("--full") ? "full" : "audition";

let seed = 18310315;
function rand() {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 4294967296;
}
function randSigned() {
  return rand() * 2 - 1;
}

const NOTE_MAP = {
  C: 0, "C#": 1, Db: 1, D: 2, "D#": 3, Eb: 3, E: 4, F: 5,
  "F#": 6, Gb: 6, G: 7, "G#": 8, Ab: 8, A: 9, "A#": 10, Bb: 10, B: 11,
};
function noteToMidi(name) {
  const m = /^([A-G][#b]?)(-?\d+)$/.exec(name);
  if (!m) throw new Error("Bad note: " + name);
  return 12 * (parseInt(m[2], 10) + 1) + NOTE_MAP[m[1]];
}
function midiToFreq(midi) {
  return 440 * Math.pow(2, (midi - 69) / 12);
}
function noteToFreq(name) {
  return midiToFreq(noteToMidi(name));
}

// Traditional "Oh Shenandoah" in D Major (36.5 beats + 3.5-beat breathing bridge = 40 beats per verse)
// Phrase 1: "Oh, Shen-an-doah, I long to hear you"
// Phrase 2: "A-way, you roll-ing ri-ver"
// Phrase 3: "Oh, Shen-an-doah, I long to hear you"
// Phrase 4: "A-way, I'm bound a-way, 'cross the wide Mis-sou-ri"
const MELODY_VERSE = [
  // Phrase 1
  { b: 0.0, d: 1.0, n: "A3", vel: 0.72 },
  { b: 1.0, d: 1.5, n: "D4", vel: 0.88 },
  { b: 2.5, d: 0.5, n: "D4", vel: 0.74 },
  { b: 3.0, d: 1.0, n: "D4", vel: 0.80 },
  { b: 4.0, d: 0.34, n: "E4", vel: 0.76 },
  { b: 4.34, d: 0.33, n: "F#4", vel: 0.82 },
  { b: 4.67, d: 0.33, n: "G4", vel: 0.88 },
  { b: 5.0, d: 1.5, n: "B4", vel: 0.96 },
  { b: 6.5, d: 1.9, n: "A4", vel: 0.82 },

  // Phrase 2
  { b: 8.5, d: 0.5, n: "A4", vel: 0.78 },
  { b: 9.0, d: 1.5, n: "D5", vel: 1.00 },
  { b: 10.5, d: 0.5, n: "C#5", vel: 0.86 },
  { b: 11.0, d: 1.0, n: "B4", vel: 0.90 },
  { b: 12.0, d: 1.0, n: "A4", vel: 0.84 },
  { b: 13.0, d: 0.5, n: "B4", vel: 0.86 },
  { b: 13.5, d: 0.5, n: "A4", vel: 0.80 },
  { b: 14.0, d: 1.9, n: "F#4", vel: 0.78 },

  // Phrase 3
  { b: 16.0, d: 1.0, n: "A4", vel: 0.80 },
  { b: 17.0, d: 1.0, n: "B4", vel: 0.92 },
  { b: 18.0, d: 0.5, n: "B4", vel: 0.82 },
  { b: 18.5, d: 1.4, n: "F#4", vel: 0.80 },
  { b: 20.0, d: 0.5, n: "A4", vel: 0.84 },
  { b: 20.5, d: 0.5, n: "F#4", vel: 0.80 },
  { b: 21.0, d: 0.5, n: "E4", vel: 0.76 },
  { b: 21.5, d: 1.0, n: "D4", vel: 0.82 },
  { b: 22.5, d: 1.4, n: "E4", vel: 0.84 },

  // Phrase 4: "'cross the wide Mis-SOU-ri" with natural lyrical stretch on "-sou-"
  { b: 24.0, d: 0.5, n: "D4", vel: 0.76 },
  { b: 24.5, d: 1.5, n: "F#4", vel: 0.90 },
  { b: 26.0, d: 0.5, n: "A4", vel: 0.86 },
  { b: 26.5, d: 1.0, n: "A4", vel: 0.92 },
  { b: 27.5, d: 0.5, n: "F#4", vel: 0.82 },
  { b: 28.0, d: 1.4, n: "D4", vel: 0.84 },
  { b: 29.5, d: 0.5, n: "E4", vel: 0.78 },
  { b: 30.0, d: 0.5, n: "F#4", vel: 0.84 },
  { b: 30.5, d: 1.0, n: "E4", vel: 0.84 },
  { b: 31.5, d: 0.5, n: "D4", vel: 0.76 },
  { b: 32.0, d: 1.0, n: "E4", vel: 0.84 }, // "-sou-" (held gently over A7sus4 -> A)
  { b: 33.0, d: 3.0, n: "D4", vel: 0.88 }, // "-ri" (warm home D)
];

const CHORDS_VERSE = [
  { b: 0.0, d: 1.0, bass: "A2", notes: ["A2", "E3", "A3"] },
  { b: 1.0, d: 4.0, bass: "D2", notes: ["D2", "A2", "D3", "F#3", "A3"] },
  { b: 5.0, d: 1.5, bass: "G2", notes: ["G2", "D3", "G3", "B3"] },
  { b: 6.5, d: 2.5, bass: "D2", notes: ["D2", "A2", "D3", "F#3", "A3"] },
  { b: 9.0, d: 1.5, bass: "B2", notes: ["B2", "F#3", "A3", "D4"] },
  { b: 10.5, d: 0.5, bass: "A2", notes: ["A2", "E3", "A3", "C#4"] },
  { b: 11.0, d: 1.0, bass: "G2", notes: ["G2", "D3", "G3", "B3"] },
  { b: 12.0, d: 1.0, bass: "F#2", notes: ["F#2", "D3", "F#3", "A3"] },
  { b: 13.0, d: 1.0, bass: "E2", notes: ["E2", "B2", "E3", "G3", "A3"] },
  { b: 14.0, d: 3.0, bass: "D2", notes: ["D2", "A2", "D3", "F#3", "A3"] },
  { b: 17.0, d: 1.5, bass: "G2", notes: ["G2", "D3", "G3", "B3"] },
  { b: 18.5, d: 1.5, bass: "F#2", notes: ["F#2", "D3", "F#3", "A3"] },
  { b: 20.0, d: 1.0, bass: "B2", notes: ["B2", "F#3", "A3", "D4"] },
  { b: 21.0, d: 1.5, bass: "G2", notes: ["G2", "D3", "E3", "B3"] },
  { b: 22.5, d: 2.0, bass: "A2", notes: ["A2", "E3", "A3", "C#4"] },
  { b: 24.5, d: 2.0, bass: "D2", notes: ["D2", "A2", "D3", "F#3", "A3"] },
  { b: 26.5, d: 1.5, bass: "B2", notes: ["B2", "F#3", "A3", "D4"] },
  { b: 28.0, d: 2.0, bass: "G2", notes: ["G2", "D3", "G3", "B3"] },
  { b: 30.0, d: 1.5, bass: "E2", notes: ["E2", "B2", "E3", "G3"] },
  { b: 31.5, d: 1.5, bass: "A2", notes: ["A2", "E3", "G3", "C#4"] },
  { b: 33.0, d: 3.0, bass: "D2", notes: ["D2", "A2", "D3", "F#3", "A3"] },
];

const INTERLUDE_CHORDS = [
  { b: 0.0, d: 2.0, bass: "G2", notes: ["G2", "D3", "G3", "B3"] },
  { b: 2.0, d: 2.0, bass: "D2", notes: ["D2", "A2", "D3", "F#3", "A3"] },
];

// 1. Warm Karplus-Strong acoustic guitar pluck (organic wooden warmth)
function addGuitarPluck(bufL, bufR, startSec, freq, durSec, amp, pan = -0.18, brightness = 0.34, dampBoost = 0) {
  const startIdx = Math.max(0, Math.floor(startSec * SR));
  const totalLen = Math.min(bufL.length - startIdx, Math.floor((durSec + 1.5) * SR));
  if (totalLen <= 64) return;

  const period = SR / freq;
  const N = Math.max(2, Math.floor(period));
  const frac = period - N;
  const ring = new Float64Array(N + 1);

  let lp = 0;
  const alpha = Math.min(0.60, Math.max(0.10, brightness));
  for (let i = 0; i < N; i++) {
    const tri = 1.0 - Math.abs((2 * i) / N - 1.0);
    const raw = randSigned() * 0.65 + (tri - 0.5) * 0.65;
    lp = lp + alpha * (raw - lp);
    ring[i] = lp;
  }
  let mean = 0;
  for (let i = 0; i < N; i++) mean += ring[i];
  mean /= N;
  for (let i = 0; i < N; i++) ring[i] -= mean;

  const baseDamp = freq > 400 ? 0.9964 : freq > 220 ? 0.9974 : 0.9982;
  const damp = Math.min(0.9990, baseDamp + dampBoost);
  const gL = amp * Math.cos(((pan + 1) * Math.PI) / 4);
  const gR = amp * Math.sin(((pan + 1) * Math.PI) / 4);

  let idx = 0;
  let prev = 0;
  let outLp = 0;
  const attackSamples = Math.floor(0.010 * SR);
  const relStart = Math.floor(durSec * SR);
  const relLen = Math.max(1, totalLen - relStart);

  for (let i = 0; i < totalLen; i++) {
    const cur = ring[idx];
    const nextIdx = (idx + 1) % N;
    const nxt = ring[nextIdx];
    const sample = cur * (1 - frac) + nxt * frac;
    const filtered = 0.5 * (cur + prev) * damp;
    prev = cur;
    ring[idx] = filtered;
    idx = nextIdx;

    outLp += 0.38 * (sample - outLp);
    let env = 1.0;
    if (i < attackSamples) env = i / attackSamples;
    else if (i > relStart) env = Math.max(0, 1.0 - (i - relStart) / relLen);

    const val = outLp * env;
    bufL[startIdx + i] += val * gL;
    bufR[startIdx + i] += val * gR;
  }
}

// 2. Warm Felt / Parlor Piano note (soft wool-hammer attack, natural multi-partial decay, zero synth buzz)
function addFeltPianoNote(bufL, bufR, startSec, freq, durSec, amp, pan = 0.10) {
  const startIdx = Math.max(0, Math.floor(startSec * SR));
  const tail = 1.6;
  const totalLen = Math.min(bufL.length - startIdx, Math.floor((durSec + tail) * SR));
  if (totalLen <= 64) return;

  const gL = amp * Math.cos(((pan + 1) * Math.PI) / 4);
  const gR = amp * Math.sin(((pan + 1) * Math.PI) / 4);

  // Subtle piano unison chorus (2 strings detuned +/- 0.14%) + gentle inharmonicity on upper partials
  const f1 = freq * 0.9993;
  const f2 = freq * 1.0007;
  const w1 = (2 * Math.PI * f1) / SR;
  const w2 = (2 * Math.PI * f2) / SR;
  const p0 = rand() * Math.PI * 2;
  const att = 0.018;
  const decayRate = freq > 400 ? 0.62 : 0.44;
  let lp = 0;

  for (let i = 0; i < totalLen; i++) {
    const t = i / SR;
    const attEnv = t < att ? 0.5 - 0.5 * Math.cos((Math.PI * t) / att) : 1.0;
    const relEnv = t > durSec ? Math.exp(-(t - durSec) * 2.2) : 1.0;

    // Natural piano partial decay (higher harmonics fade smoothly faster than fundamental)
    const e1 = Math.exp(-t * decayRate);
    const e2 = Math.exp(-t * decayRate * 2.1);
    const e3 = Math.exp(-t * decayRate * 3.8);
    const e4 = Math.exp(-t * decayRate * 6.0);

    const s1 = 0.5 * (Math.sin(w1 * i + p0) + Math.sin(w2 * i + p0 + 0.5));
    const s2 = Math.sin(2.0005 * w1 * i + p0 + 0.2);
    const s3 = Math.sin(3.0018 * w1 * i + p0 + 0.9);
    const s4 = Math.sin(4.004 * w1 * i + p0 + 1.4);

    // Soft wool-felt hammer thump in first 25ms
    const thump = t < 0.025 ? randSigned() * 0.06 * Math.exp(-t * 140) : 0;

    const sig = 0.66 * e1 * s1 + 0.22 * e2 * s2 + 0.08 * e3 * s3 + 0.03 * e4 * s4 + thump;
    lp += 0.28 * (sig - lp);
    const val = lp * attEnv * relEnv;
    bufL[startIdx + i] += val * gL;
    bufR[startIdx + i] += val * gR;
  }
}

// 3. Soft Woody Low-Passed Double-Bass / Cello Root Cushion (pure warmth, zero organ/brass harmonics)
function addWarmBassCushion(bufL, bufR, startSec, freq, durSec, amp, pan = 0.16) {
  const startIdx = Math.max(0, Math.floor(startSec * SR));
  const tail = 0.65;
  const totalLen = Math.min(bufL.length - startIdx, Math.floor((durSec + tail) * SR));
  if (totalLen <= 64) return;

  const gL = amp * Math.cos(((pan + 1) * Math.PI) / 4);
  const gR = amp * Math.sin(((pan + 1) * Math.PI) / 4);
  const att = Math.min(0.45, durSec * 0.35);
  const rel = 0.58;

  let phase = rand() * Math.PI * 2;
  let lp = 0;
  for (let i = 0; i < totalLen; i++) {
    const t = i / SR;
    let env = 1.0;
    if (t < att) env = 0.5 - 0.5 * Math.cos((Math.PI * t) / att);
    else if (t > durSec) {
      const rt = (t - durSec) / rel;
      env = rt >= 1 ? 0 : 0.5 + 0.5 * Math.cos(Math.PI * rt);
    }
    const f = freq * (1.0 + 0.0022 * Math.sin(2 * Math.PI * 3.8 * t));
    phase += (2 * Math.PI * f) / SR;
    // Ultra-warm pure woody bass (fundamental + gentle 2nd harmonic only)
    const sig = 0.80 * Math.sin(phase) + 0.20 * Math.sin(2 * phase + 0.4);
    lp += 0.06 * (sig - lp);
    const val = lp * env;
    bufL[startIdx + i] += val * gL;
    bufR[startIdx + i] += val * gR;
  }
}

// Fingerpicked acoustic guitar chord arpeggio
function addGuitarArpeggio(bufL, bufR, startBeat, durBeats, notes, beatSec, amp, pattern = 0) {
  const stepBeats = 0.5;
  const steps = Math.max(1, Math.round(durBeats / stepBeats));
  const seqs = [
    [0, 2, 3, 4, 2, 3, 1, 3],
    [0, 1, 2, 3, 4, 3, 2, 1],
    [0, 2, 4, 3, 1, 2, 3, 2],
    [0, 2, 3, 1, 4, 3, 2, 3],
  ];
  const seq = seqs[pattern % seqs.length];
  for (let s = 0; s < steps; s++) {
    const b = startBeat + s * stepBeats;
    const noteName = notes[seq[s % seq.length] % notes.length];
    const jitter = randSigned() * 0.009;
    const accent = s === 0 ? 1.0 : s % 4 === 0 ? 0.86 : 0.68;
    const ringDur = Math.max(1.3, (durBeats - s * stepBeats) * beatSec + 0.7);
    addGuitarPluck(
      bufL,
      bufR,
      b * beatSec + jitter,
      noteToFreq(noteName),
      ringDur,
      amp * accent,
      -0.26 + (s % 4) * 0.05,
      0.32
    );
  }
}

// Render one complete 40-beat verse (36 beats melody + 4-beat gentle breathing bridge)
// All 4 variations are 100% organic acoustic (guitar + felt piano + woody bass + harp-guitar harmonics):
//   Style 0: Solo Fingerpicked Acoustic Guitar + subtle woody bass (intimate folk warmth)
//   Style 1: Fingerpicked Acoustic Guitar + Warm Parlor Felt Piano Lead + woody bass (classic documentary)
//   Style 2: Tender Felt Piano Solo with Sparse Harp-Guitar Chords (quiet, contemplative)
//   Style 3: Acoustic Guitar + Felt Piano Melody + Delicate Octave Acoustic Guitar Shimmer (warm swell)
function renderVerse(bufL, bufR, startSec, bpm, style) {
  const beatSec = 60.0 / bpm;

  // 1. Acoustic guitar accompaniment (sparse warm rolled chords on Style 2, rolling fingerpicking otherwise)
  for (const ch of CHORDS_VERSE) {
    if (style === 2) {
      // Gentle rolled chord arpeggio at the start of each chord change
      ch.notes.forEach((n, idx) => {
        addGuitarPluck(
          bufL,
          bufR,
          startSec + ch.b * beatSec + idx * 0.055 + randSigned() * 0.005,
          noteToFreq(n),
          ch.d * beatSec + 1.1,
          0.14 * (idx === 0 ? 1.0 : 0.78),
          -0.25 + idx * 0.06,
          0.26
        );
      });
    } else {
      const gAmp = style === 0 ? 0.21 : 0.17;
      addGuitarArpeggio(bufL, bufR, startSec / beatSec + ch.b, ch.d, ch.notes, beatSec, gAmp, style);
    }
  }

  // 2. Soft woody bass cushion (barely-there warmth under the guitar)
  const bassAmp = style === 0 ? 0.14 : style === 2 ? 0.18 : 0.20;
  for (const ch of CHORDS_VERSE) {
    if (ch.d >= 1.0) {
      addWarmBassCushion(
        bufL,
        bufR,
        startSec + ch.b * beatSec,
        noteToFreq(ch.bass),
        ch.d * beatSec * 0.96,
        bassAmp,
        0.18
      );
    }
  }

  // 3. Lead melody of "Oh Shenandoah"
  for (const m of MELODY_VERSE) {
    const t = startSec + m.b * beatSec + randSigned() * 0.007;
    const dur = m.d * beatSec;
    const freq = noteToFreq(m.n);

    if (style === 0) {
      // Pure warm fingerpicked acoustic guitar melody voice
      addGuitarPluck(bufL, bufR, t, freq, Math.max(dur * 1.25, 1.0), 0.42 * m.vel, 0.12, 0.42, 0.0005);
    } else if (style === 1) {
      // Warm felt parlor piano singing the melody over fingerpicked guitar
      addFeltPianoNote(bufL, bufR, t, freq, dur * 1.15, 0.36 * m.vel, 0.10);
      // Soft acoustic guitar unison whisper on longer phrase notes
      if (m.d >= 1.0) {
        addGuitarPluck(bufL, bufR, t + 0.015, freq, dur * 1.1, 0.14 * m.vel, -0.10, 0.30);
      }
    } else if (style === 2) {
      // Contemplative warm felt piano melody + gentle left-hand 5th resonance
      addFeltPianoNote(bufL, bufR, t, freq, dur * 1.25, 0.38 * m.vel, 0.06);
      if (m.d >= 1.4) {
        addFeltPianoNote(bufL, bufR, t + 0.03, freq * 0.5, dur * 1.1, 0.14 * m.vel, -0.14);
      }
    } else {
      // Full warm acoustic blend: fingerpicked guitar lead + felt piano warmth + gentle high harmonic bell on peaks
      addGuitarPluck(bufL, bufR, t, freq, Math.max(dur * 1.2, 0.95), 0.32 * m.vel, -0.06, 0.38, 0.0005);
      addFeltPianoNote(bufL, bufR, t + 0.010, freq, dur * 1.15, 0.28 * m.vel, 0.16);
      if (m.d >= 1.4) {
        addGuitarPluck(bufL, bufR, t + 0.025, freq * 2.0, dur * 1.1, 0.08 * m.vel, 0.24, 0.22);
      }
    }
  }

  // 4. Gentle 4-beat breathing bridge (G -> D) before the next verse
  const bridgeStartBeat = startSec / beatSec + 36.0;
  for (const ch of INTERLUDE_CHORDS) {
    addGuitarArpeggio(bufL, bufR, bridgeStartBeat + ch.b, ch.d, ch.notes, beatSec, 0.15, style + 1);
    addWarmBassCushion(
      bufL,
      bufR,
      (bridgeStartBeat + ch.b) * beatSec,
      noteToFreq(ch.bass),
      ch.d * beatSec * 0.95,
      0.15,
      0.18
    );
  }

  return 40.0 * beatSec;
}

function applyWarmHallReverb(bufL, bufR, wet = 0.26) {
  const n = bufL.length;
  const combDelaysL = [1557, 1617, 1491, 1422];
  const combDelaysR = [1580, 1640, 1514, 1445];
  const combFeedback = 0.79;
  const combDamp = 0.36;

  const wetL = new Float64Array(n);
  const wetR = new Float64Array(n);

  function runComb(src, dst, delay) {
    const ring = new Float64Array(delay);
    let idx = 0;
    let store = 0;
    for (let i = 0; i < n; i++) {
      const out = ring[idx];
      store = out * (1 - combDamp) + store * combDamp;
      ring[idx] = src[i] + store * combFeedback;
      dst[i] += out * 0.25;
      idx = (idx + 1) % delay;
    }
  }

  for (let c = 0; c < 4; c++) {
    runComb(bufL, wetL, combDelaysL[c]);
    runComb(bufR, wetR, combDelaysR[c]);
  }

  function runAllpass(buf, delay) {
    const ring = new Float64Array(delay);
    let idx = 0;
    for (let i = 0; i < n; i++) {
      const bufOut = ring[idx];
      const inp = buf[i];
      ring[idx] = inp + bufOut * 0.5;
      buf[i] = bufOut - inp;
      idx = (idx + 1) % delay;
    }
  }
  runAllpass(wetL, 225);
  runAllpass(wetL, 556);
  runAllpass(wetR, 248);
  runAllpass(wetR, 579);

  // Soft warm acoustic mastering low-pass (~4.6 kHz)
  const lpAlpha = 0.48;
  let lpL = 0;
  let lpR = 0;
  for (let i = 0; i < n; i++) {
    const mL = bufL[i] * (1 - wet * 0.35) + wetL[i] * wet;
    const mR = bufR[i] * (1 - wet * 0.35) + wetR[i] * wet;
    lpL += lpAlpha * (mL - lpL);
    lpR += lpAlpha * (mR - lpR);
    bufL[i] = lpL;
    bufR[i] = lpR;
  }
}

function writeWav(outPath, bufL, bufR, targetPeak = 0.84) {
  const n = bufL.length;
  let peak = 1e-9;
  for (let i = 0; i < n; i++) {
    const a = Math.abs(bufL[i]);
    const b = Math.abs(bufR[i]);
    if (a > peak) peak = a;
    if (b > peak) peak = b;
  }
  const scale = targetPeak / peak;

  const dataBytes = n * 4;
  const header = Buffer.alloc(44);
  header.write("RIFF", 0);
  header.writeUInt32LE(36 + dataBytes, 4);
  header.write("WAVE", 8);
  header.write("fmt ", 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(2, 22);
  header.writeUInt32LE(SR, 24);
  header.writeUInt32LE(SR * 4, 28);
  header.writeUInt16LE(4, 32);
  header.writeUInt16LE(16, 34);
  header.write("data", 36);
  header.writeUInt32LE(dataBytes, 40);

  const fd = fs.openSync(outPath, "w");
  fs.writeSync(fd, header);

  const chunkFrames = 65536;
  const chunkBuf = Buffer.alloc(chunkFrames * 4);
  for (let off = 0; off < n; off += chunkFrames) {
    const count = Math.min(chunkFrames, n - off);
    for (let i = 0; i < count; i++) {
      const sL = Math.tanh(bufL[off + i] * scale * 1.05);
      const sR = Math.tanh(bufR[off + i] * scale * 1.05);
      chunkBuf.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(sL * 32767))), i * 4);
      chunkBuf.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(sR * 32767))), i * 4 + 2);
    }
    fs.writeSync(fd, chunkBuf, 0, count * 4);
  }
  fs.closeSync(fd);
  console.log(`Wrote ${outPath} (${(n / SR).toFixed(2)}s, peak scale ${scale.toFixed(3)})`);
}

if (MODE === "audition") {
  // Audition Style 1 (Guitar + Felt Piano Lead) followed by Style 0 (Pure Fingerpicked Guitar Lead)
  const bpm = 58.0;
  const totalSec = 84.0;
  const bufL = new Float64Array(Math.ceil(totalSec * SR));
  const bufR = new Float64Array(Math.ceil(totalSec * SR));

  let t = 0.5;
  t += renderVerse(bufL, bufR, t, bpm, 1);
  t += renderVerse(bufL, bufR, t, bpm, 0);

  applyWarmHallReverb(bufL, bufR, 0.26);

  const wavPath = path.join(SCRATCH, "shenandoah_audition_v2.wav");
  const mp3Path = path.join(SCRATCH, "shenandoah_audition_v2.mp3");
  writeWav(wavPath, bufL, bufR, 0.84);
  execFileSync("ffmpeg", ["-y", "-i", wavPath, "-c:a", "libmp3lame", "-b:a", "192k", mp3Path], {
    stdio: "inherit",
  });
} else {
  const bpm = 58.0;
  const beatSec = 60.0 / bpm;
  const cycleSec = 4 * 40.0 * beatSec; // 165.517s per 4-verse cycle
  const padTail = 4.0;
  const bufL = new Float64Array(Math.ceil((cycleSec + padTail) * SR));
  const bufR = new Float64Array(Math.ceil((cycleSec + padTail) * SR));

  let t = 0.0;
  // Cycle: Style 1 (Guitar + Felt Piano) -> Style 0 (Solo Fingerpicked Guitar) -> Style 2 (Tender Piano + Harp Chords) -> Style 3 (Full Acoustic Ensemble)
  const sequence = [1, 0, 2, 3];
  for (const style of sequence) {
    t += renderVerse(bufL, bufR, t, bpm, style);
  }

  applyWarmHallReverb(bufL, bufR, 0.26);

  // Seamless reverb tail wrap for zero-click looping
  const cycleSamples = Math.round(cycleSec * SR);
  const tailSamples = bufL.length - cycleSamples;
  for (let i = 0; i < tailSamples; i++) {
    const fade = 1.0 - i / tailSamples;
    bufL[i] += bufL[cycleSamples + i] * fade;
    bufR[i] += bufR[cycleSamples + i] * fade;
  }

  const cycleL = bufL.subarray(0, cycleSamples);
  const cycleR = bufR.subarray(0, cycleSamples);
  const cycleWav = path.join(SCRATCH, "shenandoah_cycle_4v.wav");
  writeWav(cycleWav, cycleL, cycleR, 0.84);

  const outWav = path.join(SCRATCH, "score_shenandoah_26m.wav");
  execFileSync(
    "ffmpeg",
    [
      "-y",
      "-stream_loop", "9",
      "-i", cycleWav,
      "-t", "1580",
      "-c:a", "pcm_s16le", "-ar", "44100", "-ac", "2",
      outWav,
    ],
    { stdio: "inherit" }
  );
  console.log("Built full 26m Shenandoah score:", outWav);
}
