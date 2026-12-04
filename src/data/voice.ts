/* Ask Stroll's voice: Gemini TTS streamed from /api/speak as 24 kHz 16-bit little-endian mono PCM,
 * scheduled chunk by chunk on Web Audio so speech starts about a second after the reply. */
// api.ts is loaded lazily so server.ts can import spokenLanguage without the browser Firebase SDK.

/** Marathi if the Devanagari reads like Marathi, Hindi for other Devanagari, else English. */
export function spokenLanguage(text: string): 'mr' | 'hi' | 'en' {
  if (!/[ऀ-ॿ]/.test(text)) return 'en';
  return /आहे|नाही|आणि|च्या|तुम्ही|आहेत|करा/.test(text) ? 'mr' : 'hi';
}

/** Little-endian 16-bit PCM bytes to [-1, 1] floats. Returns the samples and any odd trailing byte. */
export function pcmToFloat(bytes: Uint8Array<ArrayBuffer>): { samples: Float32Array<ArrayBuffer>; rest: Uint8Array<ArrayBuffer> } {
  const even = bytes.length - (bytes.length % 2);
  const view = new DataView(bytes.buffer, bytes.byteOffset, even);
  const samples = new Float32Array(even / 2);
  for (let i = 0; i < samples.length; i += 1) samples[i] = view.getInt16(i * 2, true) / 32768;
  return { samples, rest: bytes.slice(even) };
}

let context: AudioContext | null = null;
let stopCurrent: (() => void) | null = null;

/** Call from a tap: iOS only lets Web Audio play if it was started by a user gesture. */
export function unlockAudio() {
  context ??= new AudioContext();
  void context.resume();
}

export function stopSpeaking() {
  stopCurrent?.();
  stopCurrent = null;
  window.speechSynthesis?.cancel();
}

/** The phone's built-in voice, used only if Gemini's voice can't be reached. */
function speakWithPhone(text: string) {
  if (!('speechSynthesis' in window)) return;
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = `${spokenLanguage(text)}-IN`;
  const voice = window.speechSynthesis.getVoices().find((v) => v.lang.replace('_', '-').startsWith(utterance.lang));
  if (voice) utterance.voice = voice;
  window.speechSynthesis.speak(utterance);
}

export async function speak(text: string, onEnd?: () => void): Promise<void> {
  stopSpeaking();
  if (!text) return;
  unlockAudio();
  const audio = context!;
  const controller = new AbortController();
  const sources: AudioBufferSourceNode[] = [];
  stopCurrent = () => {
    controller.abort();
    sources.forEach((source) => { try { source.stop(); } catch { /* not started */ } });
    onEnd?.();
  };
  let started = false;
  try {
    const { apiStream } = await import('./api');
    const reader = (await apiStream('/api/speak', { text }, controller.signal)).body!.getReader();
    let at = 0;
    let carry = new Uint8Array(0);
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      const joined = new Uint8Array(carry.length + value.length);
      joined.set(carry);
      joined.set(value, carry.length);
      const { samples, rest } = pcmToFloat(joined);
      carry = rest;
      if (!samples.length) continue;
      const buffer = audio.createBuffer(1, samples.length, 24_000);
      buffer.copyToChannel(samples, 0);
      const source = audio.createBufferSource();
      source.buffer = buffer;
      source.connect(audio.destination);
      at = Math.max(at, audio.currentTime + (started ? 0.02 : 0.25)); // small lead absorbs network jitter
      source.start(at);
      at += buffer.duration;
      sources.push(source);
      started = true;
    }
    const last = sources[sources.length - 1];
    if (last) last.onended = () => { if (stopCurrent && sources.includes(last)) { stopCurrent = null; onEnd?.(); } };
    else throw new Error('No audio');
  } catch {
    if (controller.signal.aborted) return;
    stopCurrent = null;
    if (!started) speakWithPhone(text);
    onEnd?.();
  }
}
