import assert from 'node:assert/strict';
import test from 'node:test';
import { pcmToFloat, spokenLanguage } from '../src/data/voice.ts';

test('decodes little-endian 16-bit PCM and keeps an odd trailing byte', () => {
  // 0x7FFF (max), 0x8000 (min), then half a sample split across network chunks.
  const { samples, rest } = pcmToFloat(new Uint8Array([0xff, 0x7f, 0x00, 0x80, 0x34]));
  assert.equal(samples.length, 2);
  assert.ok(Math.abs(samples[0] - 32767 / 32768) < 1e-6);
  assert.equal(samples[1], -1);
  assert.deepEqual([...rest], [0x34]);
});

test('picks the speaking language from the reply text', () => {
  assert.equal(spokenLanguage('Gate A is better for a wheelchair.'), 'en');
  assert.equal(spokenLanguage('व्हीलचेअरसाठी गेट ए जास्त सोयीचा आहे.'), 'mr');
  assert.equal(spokenLanguage('व्हीलचेयर के लिए गेट ए बेहतर है।'), 'hi');
});
