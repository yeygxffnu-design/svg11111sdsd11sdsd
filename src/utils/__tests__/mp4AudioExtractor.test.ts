import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  extractAudioTrackFromMp4,
  sanitizeMp4ContainerBytes,
  mixTwoAudioBuffers,
  clampAudioTrimRange,
  sliceAudioBuffer,
  formatAudioSeconds,
} from '../mp4AudioExtractor';

function u32(v: number): Uint8Array {
  return new Uint8Array([(v >>> 24) & 0xff, (v >>> 16) & 0xff, (v >>> 8) & 0xff, v & 0xff]);
}

function u16(v: number): Uint8Array {
  return new Uint8Array([(v >>> 8) & 0xff, v & 0xff]);
}

function ascii(s: string): Uint8Array {
  return new TextEncoder().encode(s);
}

function concat(...parts: Uint8Array[]): Uint8Array {
  const total = parts.reduce((acc, p) => acc + p.byteLength, 0);
  const out = new Uint8Array(total);
  let off = 0;
  for (const p of parts) {
    out.set(p, off);
    off += p.byteLength;
  }
  return out;
}

function box(type: string, ...payloads: Uint8Array[]): Uint8Array {
  const body = concat(...payloads);
  return concat(u32(body.byteLength + 8), ascii(type), body);
}

function buildSyntheticMp4(options: {
  includeAudio: boolean;
  audioCodec?: 'aac' | 'mp3';
  includeVapc?: boolean;
  samples?: Uint8Array[];
}): Uint8Array {
  const ftyp = box('ftyp', ascii('isom'), u32(512), ascii('isomiso2mp41'));
  const samples = options.samples || [
    new Uint8Array([0x21, 0x10, 0x05, 0x20, 0xaa, 0xbb]),
    new Uint8Array([0x21, 0x10, 0x05, 0x21, 0xcc, 0xdd, 0xee]),
  ];
  const mdatPayload = concat(...samples);
  const vapc = options.includeVapc ? box('vapc', ascii('{"info":{"w":100}}')) : new Uint8Array(0);
  const mdat = box('mdat', mdatPayload);
  const mdatDataOffset = ftyp.byteLength + vapc.byteLength + 8;

  // Video track
  const videHdlr = box('hdlr', u32(0), u32(0), ascii('vide'), new Uint8Array(12));
  const videTrak = box('trak', box('mdia', videHdlr));

  let sounTrak: Uint8Array = new Uint8Array(0);
  if (options.includeAudio) {
    const isMp3 = options.audioCodec === 'mp3';
    // Build esds box
    // AudioSpecificConfig for AAC-LC (AOT=2), 48000Hz (freqIdx=3), stereo (ch=2):
    // 00010 0011 0010 000 = 0x11 0x90
    const decSpecInfo = new Uint8Array([0x05, 0x02, 0x11, 0x90]);
    const decCfgHeader = new Uint8Array([
      0x04,
      13 + decSpecInfo.byteLength,
      isMp3 ? 0x6b : 0x40, // objectTypeIndication
      0x15, // streamType
      0x00, 0x18, 0x00, // bufferSizeDB
      0x00, 0x01, 0xf4, 0x00, // maxBitrate
      0x00, 0x01, 0xf4, 0x00, // avgBitrate
    ]);
    const esDescrBody = concat(new Uint8Array([0x00, 0x02, 0x00]), decCfgHeader, decSpecInfo);
    const esDescr = concat(new Uint8Array([0x03, esDescrBody.byteLength]), esDescrBody);
    const esds = box('esds', u32(0), esDescr);

    // mp4a AudioSampleEntry (28 bytes body before child boxes)
    const mp4aBody = concat(
      new Uint8Array(6), // reserved
      u16(1), // data_reference_index
      new Uint8Array(8), // reserved / version=0
      u16(2), // channelCount
      u16(16), // sampleSize
      u16(0), u16(0),
      u16(48000), u16(0), // sampleRate 16.16 fixed point
      esds
    );
    const mp4a = box('mp4a', mp4aBody);
    const stsd = box('stsd', u32(0), u32(1), mp4a);
    const stsz = box('stsz', u32(0), u32(0), u32(samples.length), ...samples.map((s) => u32(s.byteLength)));
    const stsc = box('stsc', u32(0), u32(1), u32(1), u32(samples.length), u32(1));
    const stco = box('stco', u32(0), u32(1), u32(mdatDataOffset));
    const stbl = box('stbl', stsd, stsz, stsc, stco);
    const minf = box('minf', stbl);
    const sounHdlr = box('hdlr', u32(0), u32(0), ascii('soun'), new Uint8Array(12));
    sounTrak = box('trak', box('mdia', sounHdlr, minf));
  }

  const moov = box('moov', videTrak, sounTrak);
  return concat(ftyp, vapc, mdat, moov);
}

describe('Fast MP4 Audio Extractor', () => {
  it('extracts AAC audio track from MP4 and wraps each sample with valid 7-byte ADTS headers', () => {
    const sample1 = new Uint8Array([0x21, 0x10, 0x05, 0x20, 0xaa, 0xbb]);
    const sample2 = new Uint8Array([0x21, 0x10, 0x05, 0x21, 0xcc, 0xdd, 0xee]);
    const mp4 = buildSyntheticMp4({ includeAudio: true, audioCodec: 'aac', samples: [sample1, sample2] });

    const res = extractAudioTrackFromMp4(mp4);
    assert.equal(res.format, 'aac');
    assert.equal(res.hasAudioTrack, true);
    assert.equal(res.sampleCount, 2);
    assert.equal(res.sampleRate, 48000);
    assert.equal(res.channels, 2);
    assert.ok(res.bytes);
    assert.equal(res.bytes.byteLength, (sample1.byteLength + 7) + (sample2.byteLength + 7));

    // Verify first ADTS header syncword 0xFFF1 & frame length = 13
    assert.equal(res.bytes[0], 0xff);
    assert.equal(res.bytes[1], 0xf1);
    const frame1Len = ((res.bytes[3] & 0x03) << 11) | (res.bytes[4] << 3) | ((res.bytes[5] >> 5) & 0x07);
    assert.equal(frame1Len, sample1.byteLength + 7);
    assert.deepEqual(Array.from(res.bytes.subarray(7, 7 + sample1.byteLength)), Array.from(sample1));

    // Verify second ADTS header & payload
    const secondOff = sample1.byteLength + 7;
    assert.equal(res.bytes[secondOff], 0xff);
    assert.equal(res.bytes[secondOff + 1], 0xf1);
    const frame2Len =
      ((res.bytes[secondOff + 3] & 0x03) << 11) |
      (res.bytes[secondOff + 4] << 3) |
      ((res.bytes[secondOff + 5] >> 5) & 0x07);
    assert.equal(frame2Len, sample2.byteLength + 7);
    assert.deepEqual(
      Array.from(res.bytes.subarray(secondOff + 7, secondOff + 7 + sample2.byteLength)),
      Array.from(sample2)
    );
  });

  it('extracts MP3 audio track directly without ADTS wrapping', () => {
    const mp3Frame = new Uint8Array([0xff, 0xfb, 0x90, 0x64, 0x01, 0x02, 0x03, 0x04]);
    const mp4 = buildSyntheticMp4({ includeAudio: true, audioCodec: 'mp3', samples: [mp3Frame] });

    const res = extractAudioTrackFromMp4(mp4);
    assert.equal(res.format, 'mp3');
    assert.equal(res.hasAudioTrack, true);
    assert.equal(res.sampleCount, 1);
    assert.ok(res.bytes);
    assert.deepEqual(Array.from(res.bytes), Array.from(mp3Frame));
  });

  it('accurately detects silent MP4 videos with no audio track', () => {
    const silentMp4 = buildSyntheticMp4({ includeAudio: false });
    const res = extractAudioTrackFromMp4(silentMp4);
    assert.equal(res.format, 'none');
    assert.equal(res.hasAudioTrack, false);
    assert.equal(res.bytes, null);
  });

  it('sanitizes VAP custom boxes to free while preserving container offsets', () => {
    const vapMp4 = buildSyntheticMp4({ includeAudio: true, audioCodec: 'aac', includeVapc: true });
    const sanitized = sanitizeMp4ContainerBytes(vapMp4);
    assert.equal(sanitized.byteLength, vapMp4.byteLength);
    const text = new TextDecoder('latin1').decode(sanitized);
    assert.ok(!text.includes('vapc'));
    assert.ok(text.includes('free'));
    // Still demuxable after sanitization
    const res = extractAudioTrackFromMp4(sanitized);
    assert.equal(res.format, 'aac');
    assert.equal(res.sampleCount, 2);
  });

  it('mixes two AudioBuffers cleanly without clipping', () => {
    const makeMockBuffer = (channels: Float32Array[], sampleRate: number): AudioBuffer => ({
      sampleRate,
      length: channels[0].length,
      duration: channels[0].length / sampleRate,
      numberOfChannels: channels.length,
      getChannelData: (c: number) => channels[c],
      copyFromChannel: () => {},
      copyToChannel: () => {},
    } as unknown as AudioBuffer);

    const mockCtx = {
      createBuffer: (ch: number, len: number, sr: number) => {
        const arrs = Array.from({ length: ch }, () => new Float32Array(len));
        return makeMockBuffer(arrs, sr);
      },
    } as unknown as BaseAudioContext;

    const bufA = makeMockBuffer([new Float32Array([0.8, 0.8, 0.8, 0.8])], 44100);
    const bufB = makeMockBuffer([new Float32Array([0.8, 0.8, 0.8, 0.8, 0.5, 0.5])], 44100);
    const mixed = mixTwoAudioBuffers(mockCtx, bufA, bufB, 1, 1);

    assert.equal(mixed.length, 6);
    const ch0 = mixed.getChannelData(0);
    // Peak should be normalized cleanly to <= 0.99 (no harsh digital clipping)
    const maxSample = Math.max(...Array.from(ch0).map(Math.abs));
    assert.ok(maxSample <= 0.99 && maxSample > 0.9, `Expected normalized peak ~0.98, got ${maxSample}`);
  });

  it('clamps audio trim boundaries safely and formats seconds cleanly', () => {
    const full = clampAudioTrimRange(10, 0, 10);
    assert.equal(full.isTrimmed, false);
    assert.equal(full.startSec, 0);
    assert.equal(full.endSec, 10);
    assert.equal(full.durationSec, 10);

    const cut = clampAudioTrimRange(60, 12.3456, 20.5);
    assert.equal(cut.isTrimmed, true);
    assert.equal(cut.startSec, 12.346);
    assert.equal(cut.endSec, 20.5);
    assert.ok(Math.abs(cut.durationSec - 8.154) < 0.002);

    const inverted = clampAudioTrimRange(10, 8, 2);
    assert.equal(inverted.isTrimmed, true);
    assert.ok(inverted.endSec > inverted.startSec);
    assert.ok(inverted.durationSec >= 0.05);

    assert.equal(formatAudioSeconds(5.25), '5.25s');
    assert.equal(formatAudioSeconds(75.5), '1:15.5');
  });

  it('slices a specific portion of an AudioBuffer accurately with smooth edge fades', () => {
    const makeMockBuffer = (channels: Float32Array[], sampleRate: number): AudioBuffer => ({
      sampleRate,
      length: channels[0].length,
      duration: channels[0].length / sampleRate,
      numberOfChannels: channels.length,
      getChannelData: (c: number) => channels[c],
      copyFromChannel: () => {},
      copyToChannel: () => {},
    } as unknown as AudioBuffer);

    const mockCtx = {
      createBuffer: (ch: number, len: number, sr: number) => {
        const arrs = Array.from({ length: ch }, () => new Float32Array(len));
        return makeMockBuffer(arrs, sr);
      },
    } as unknown as BaseAudioContext;

    const sr = 10000;
    const ch0 = new Float32Array(40000);
    const ch1 = new Float32Array(40000);
    for (let i = 0; i < 40000; i++) {
      ch0[i] = i < 10000 ? 0.1 : i < 30000 ? 0.7 : 0.2;
      ch1[i] = -ch0[i];
    }
    const src = makeMockBuffer([ch0, ch1], sr);

    // Full range returns original reference untouched
    const same = sliceAudioBuffer(mockCtx, src, 0, 4);
    assert.equal(same, src);

    // Slice middle [1.0s, 3.0s] -> 20,000 samples (all 0.7/-0.7 away from 6ms edges)
    const sliced = sliceAudioBuffer(mockCtx, src, 1.0, 3.0, 0.005);
    assert.equal(sliced.length, 20000);
    assert.equal(sliced.numberOfChannels, 2);
    const outL = sliced.getChannelData(0);
    const outR = sliced.getChannelData(1);
    assert.equal(outL[0], 0); // smooth fade-in starts at 0
    assert.ok(Math.abs(outL[10000] - 0.7) < 1e-5);
    assert.ok(Math.abs(outR[10000] + 0.7) < 1e-5);
    assert.equal(outL[outL.length - 1], 0); // smooth fade-out ends at 0
  });

  it('safely ignores corrupt stsz headers claiming excessive sampleCount without crashing', () => {
    const mp4 = buildSyntheticMp4({ includeAudio: true, audioCodec: 'aac' });
    // Corrupt stsz fixedSampleSize = 10 and sampleCount = 0x7fffffff
    const text = new TextDecoder('latin1').decode(mp4);
    const stszOff = text.indexOf('stsz');
    assert.ok(stszOff > 4);
    const corrupted = mp4.slice();
    // fixedSampleSize at stszOff + 8
    corrupted[stszOff + 11] = 10;
    // sampleCount at stszOff + 12 = 0x7fffffff
    corrupted[stszOff + 12] = 0x7f;
    corrupted[stszOff + 13] = 0xff;
    corrupted[stszOff + 14] = 0xff;
    corrupted[stszOff + 15] = 0xff;

    const res = extractAudioTrackFromMp4(corrupted);
    assert.equal(res.format, 'container');
    assert.equal(res.bytes, null);
  });
});
