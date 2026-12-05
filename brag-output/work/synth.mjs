// Stroll soundtrack: A major, 100 BPM, I-vi-IV-V. Music and effects share one key and one reverb.
// Writes soundtrack.wav (48 kHz stereo) with the real Gemini Marathi voice mixed in at VOICE_AT.
import { readFileSync, writeFileSync } from 'node:fs';

const SR = 48000, DUR = 24.4, N = Math.round(SR * DUR);
const VOICE_AT = 14.2, VOICE_END = 20.75;
const BEAT = 0.6, BAR = BEAT * 4;
const hz = (m) => 440 * 2 ** ((m - 69) / 12);
const L = new Float32Array(N), R = new Float32Array(N), send = new Float32Array(N);
let seed = 7; const noise = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32) * 2 - 1;
const add = (i, v, pan = 0, rev = 0.25) => { if (i < 0 || i >= N) return; L[i] += v * (1 - pan) * 0.5 * 2 ** 0.5; R[i] += v * (1 + pan) * 0.5 * 2 ** 0.5; send[i] += v * rev; };

// Chords (MIDI): A, F#m, D, E
const CHORDS = [[57, 61, 64], [54, 57, 61], [50, 54, 57], [52, 56, 59]];
const ROOTS = [45, 42, 38, 40];
const barAt = (t) => Math.floor(t / BAR) % 4;

// Pad: soft additive tone, slow attack, filter opens through the hook.
for (let bar = 0; bar * BAR < DUR; bar++) {
  const t0 = bar * BAR, chord = bar * BAR >= 21.0 ? CHORDS[0] : CHORDS[bar % 4];
  for (const [k, m] of chord.entries()) for (const det of [-0.0025, 0.0025]) {
    const f = hz(m + 12) * (1 + det);
    for (let i = Math.round(t0 * SR); i < Math.min(N, Math.round((t0 + BAR + 0.6) * SR)); i++) {
      const t = i / SR, lt = t - t0;
      const env = Math.min(1, lt / 0.5) * Math.min(1, (BAR + 0.6 - lt) / 0.6);
      const bright = Math.min(1, 0.25 + t / 3.2);
      const ph = 2 * Math.PI * f * t;
      const v = (Math.sin(ph) + 0.35 * bright * Math.sin(2 * ph) + 0.12 * bright * Math.sin(3 * ph)) * env * 0.035;
      add(i, v, (k - 1) * 0.35 + det * 60, 0.5);
    }
  }
}

// Pluck arpeggio in eighths from 3.0 to 21.0, then one last resolving note.
const ARP = [0, 1, 2, 1, 2, 0, 1, 2];
const pluck = (t0, f, amp, pan, decay = 0.32) => {
  for (let i = Math.round(t0 * SR), end = Math.round((t0 + decay * 4) * SR); i < Math.min(N, end); i++) {
    const lt = i / SR - t0, e = Math.exp(-lt / decay) * Math.min(1, lt / 0.004);
    const ph = 2 * Math.PI * f * lt;
    add(i, (Math.sin(ph) + 0.25 * Math.sin(2 * ph) * Math.exp(-lt / 0.08)) * e * amp, pan, 0.35);
  }
};
for (let t = 3.0, k = 0; t < 21.0; t += BEAT / 2, k++) {
  const chord = CHORDS[barAt(t)];
  pluck(t, hz(chord[ARP[k % 8]] + 24), 0.05, (k % 2 ? 0.3 : -0.3));
}

// Bass on beats 1 and 3, kick every beat, offbeat hats from 6.6.
for (let t = 3.0; t < 21.0; t += BEAT) {
  const beat = Math.round((t - 3.0) / BEAT) % 4;
  for (let i = Math.round(t * SR); i < Math.min(N, Math.round((t + 0.3) * SR)); i++) {
    const lt = i / SR - t; // kick: pitch drop 110 to 48 Hz
    const f = 48 + 62 * Math.exp(-lt / 0.03);
    add(i, Math.sin(2 * Math.PI * f * lt) * Math.exp(-lt / 0.11) * 0.16, 0, 0.02);
  }
  if (beat === 0 || beat === 2) {
    const f = hz(ROOTS[barAt(t)]);
    for (let i = Math.round(t * SR); i < Math.min(N, Math.round((t + 1.1) * SR)); i++) {
      const lt = i / SR - t;
      add(i, (Math.sin(2 * Math.PI * f * lt) + 0.2 * Math.sin(4 * Math.PI * f * lt)) * Math.exp(-lt / 0.5) * Math.min(1, lt / 0.01) * 0.09, 0, 0.05);
    }
  }
  if (t >= 6.6) {
    let hp = 0, prev = 0;
    const th = t + BEAT / 2;
    for (let i = Math.round(th * SR); i < Math.min(N, Math.round((th + 0.06) * SR)); i++) {
      const lt = i / SR - th, x = noise(); hp = 0.92 * (hp + x - prev); prev = x;
      add(i, hp * Math.exp(-lt / 0.018) * 0.03, 0.4, 0.15);
    }
  }
}

// Effects, all in A major.
const bell = (t0, notes, amp) => notes.forEach((m, k) => {
  const f = hz(m);
  for (let i = Math.round(t0 * SR); i < Math.min(N, Math.round((t0 + 2.2) * SR)); i++) {
    const lt = i / SR - t0, e = Math.exp(-lt / 0.55) * Math.min(1, lt / 0.003);
    add(i, (Math.sin(2 * Math.PI * f * lt) + 0.3 * Math.sin(2 * Math.PI * f * 2.76 * lt) * Math.exp(-lt / 0.15)) * e * amp, k ? 0.25 : -0.25, 0.6);
  }
});
const whoosh = (t0, len, amp) => {
  let lp = 0;
  for (let i = Math.round((t0 - len) * SR); i < Math.min(N, Math.round((t0 + 0.25) * SR)); i++) {
    const lt = i / SR - (t0 - len);
    const shape = lt < len ? (lt / len) ** 2 : Math.exp(-(lt - len) / 0.07);
    const cut = 0.02 + 0.18 * Math.min(1, lt / len);
    lp += cut * (noise() - lp);
    add(i, lp * shape * amp, Math.sin(lt * 6) * 0.5, 0.5);
  }
};
whoosh(3.0, 0.7, 0.35);           // hook into reveal
pluck(6.3, hz(93), 0.06, 0.2, 0.05); // tap on "Be the first to audit"
whoosh(6.7, 0.35, 0.18);
[7.55, 7.97, 8.39].forEach((t, k) => pluck(t, hz([81, 85, 88][k]), 0.05, 0.3, 0.18)); // hazard rows land
bell(8.1, [88, 93], 0.05);          // score lands
whoosh(10.35, 0.45, 0.28);
whoosh(12.0, 1.3, 0.12);            // the wipe
bell(12.75, [85, 88], 0.05);        // Fixed
whoosh(13.95, 0.4, 0.2);
whoosh(21.05, 0.6, 0.3);
bell(21.5, [81, 85, 88], 0.045);    // outro resolve

// Reverb on the send bus: 4 combs + 2 allpasses (Schroeder), slightly different per side.
function reverb(input, offs) {
  const out = new Float32Array(N);
  for (const [d, g] of [[1557, 0.82], [1617, 0.81], [1491, 0.83], [1422, 0.8]]) {
    const len = d * 2 + offs, buf = new Float32Array(len); let p = 0, lp = 0;
    for (let i = 0; i < N; i++) { const y = buf[p]; lp = y * 0.7 + lp * 0.3; buf[p] = input[i] + lp * g; p = (p + 1) % len; out[i] += y * 0.25; }
  }
  for (const d of [556, 441]) {
    const len = d * 2 + offs, buf = new Float32Array(len); let p = 0;
    for (let i = 0; i < N; i++) { const b = buf[p], y = -out[i] + b; buf[p] = out[i] + b * 0.5; out[i] = y; p = (p + 1) % len; }
  }
  return out;
}
const rl = reverb(send, 0), rr = reverb(send, 23);

// Duck under the voice, fade in the hook, fade out the end.
const duck = (t) => { const a = Math.min(1, Math.max(0, (t - (VOICE_AT - 0.35)) / 0.35)) * Math.min(1, Math.max(0, (VOICE_END + 0.4 - t) / 0.5)); return 1 - a * 0.68; };
const fade = (t) => Math.min(1, t / 0.6) * Math.min(1, (DUR - t) / 1.6);

// The real Gemini Marathi voice (24 kHz mono, 16-bit) resampled to 48 kHz.
const wav = readFileSync(new URL('./voice-mr.wav', import.meta.url));
const pcm = new Int16Array(wav.buffer.slice(wav.byteOffset + 44, wav.byteOffset + wav.length - ((wav.length - 44) % 2)));
const voiceAt = (t) => { const x = (t - VOICE_AT) * 24000, i = Math.floor(x); if (i < 0 || i + 1 >= pcm.length) return 0; const f = x - i; return (pcm[i] * (1 - f) + pcm[i + 1] * f) / 32768; };

const outL = new Float32Array(N), outR = new Float32Array(N);
const coef = (fc) => 1 - Math.exp((-2 * Math.PI * fc) / SR);
const cHi = coef(7000), cMid = coef(900), cWarm = coef(250);
let hl = 0, hr = 0, ml = 0, mr = 0, warm = 0, peak = 0;
for (let i = 0; i < N; i++) {
  const t = i / SR, g = duck(t) * fade(t);
  // Gentle top-end cut on the music, and under the voice keep mostly the lows so speech has the mids.
  hl += cHi * (L[i] + rl[i] * 0.55 - hl); hr += cHi * (R[i] + rr[i] * 0.55 - hr);
  ml += cMid * (hl - ml); mr += cMid * (hr - mr);
  const under = 1 - duck(t) === 0 ? 0 : (1 - duck(t)) / 0.68;
  const musicL = hl + (ml - hl) * under * 0.65, musicR = hr + (mr - hr) * under * 0.65;
  const raw = voiceAt(t); warm += cWarm * (raw - warm);
  const v = (raw + warm * 0.25) * 0.9; // a little low-mid warmth on the voice
  outL[i] = musicL * g + v;
  outR[i] = musicR * g + v;
  peak = Math.max(peak, Math.abs(outL[i]), Math.abs(outR[i]));
}
const norm = 0.89 / peak; // about -1 dBFS
const data = Buffer.alloc(N * 4);
for (let i = 0; i < N; i++) {
  data.writeInt16LE(Math.round(Math.tanh(outL[i] * norm) * 32767), i * 4);
  data.writeInt16LE(Math.round(Math.tanh(outR[i] * norm) * 32767), i * 4 + 2);
}
const h = Buffer.alloc(44);
h.write('RIFF', 0); h.writeUInt32LE(36 + data.length, 4); h.write('WAVEfmt ', 8); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(2, 22);
h.writeUInt32LE(SR, 24); h.writeUInt32LE(SR * 4, 28); h.writeUInt16LE(4, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(data.length, 40);
writeFileSync(new URL('./soundtrack.wav', import.meta.url), Buffer.concat([h, data]));
console.log('soundtrack.wav', DUR, 's, peak normalised by', norm.toFixed(2));
