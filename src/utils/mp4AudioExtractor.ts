import { Mp3Encoder } from '@breezystack/lamejs';
import { ensureMp3Id3Header } from './svgaOfficialCodec';
import { resampleChannelFloat32 } from './giftStudioUtils';

/**
 * Ultra-fast client-side MP4/MOV/WebM audio track extractor & audio mixer.
 *
 * Strategy:
 *  1. Pure-JS ISO-BMFF (`moov` -> `trak[soun]` -> `stbl`) audio-only demuxer
 *     extracts AAC (wrapped with 7-byte ADTS headers) or raw MP3 frames directly
 *     in ~1-5ms without copying or decoding the video stream (works even for
 *     HEVC/H.265, large MP4s, VAP/YYEVA containers, and iPhone MOVs).
 *  2. Falls back to sanitized MP4 container decode (replacing custom VAP/YYEVA
 *     box tags with ISO-BMFF `free` boxes) via OfflineAudioContext / AudioContext
 *     for fragmented MP4 (`moof`), WebM, Opus, PCM, or AC-3.
 */

export interface IsoBox {
  type: string;
  start: number;
  dataStart: number;
  end: number;
}

export interface Mp4AudioTrackExtraction {
  format: 'aac' | 'mp3' | 'container' | 'none';
  bytes: Uint8Array | null;
  sampleCount: number;
  sampleRate: number;
  channels: number;
  hasAudioTrack: boolean;
}

export interface ExtractedVideoAudioResult {
  buffer: AudioBuffer;
  /** Compact audio-only bytes (MP3 or ADTS AAC) when extracted cleanly, or null for container fallback. */
  bytes: Uint8Array | null;
  isMp3: boolean;
  method: 'mp4-aac-adts' | 'mp4-mp3' | 'container-decode';
  elapsedMs: number;
  sourceName: string;
}

const ADTS_SAMPLE_RATES = [
  96000, 88200, 64000, 48000, 44100, 32000, 24000, 22050, 16000, 12000, 11025, 8000, 7350,
];

function readU16BE(u8: Uint8Array, pos: number): number {
  return ((u8[pos] << 8) | u8[pos + 1]) >>> 0;
}

function readU32BE(u8: Uint8Array, pos: number): number {
  return (((u8[pos] << 24) | (u8[pos + 1] << 16) | (u8[pos + 2] << 8) | u8[pos + 3]) >>> 0);
}

function readU64BE(u8: Uint8Array, pos: number): number {
  const hi = readU32BE(u8, pos);
  const lo = readU32BE(u8, pos + 4);
  return hi * 4294967296 + lo;
}

function readFourCC(u8: Uint8Array, pos: number): string {
  return String.fromCharCode(u8[pos], u8[pos + 1], u8[pos + 2], u8[pos + 3]);
}

function findAsciiSequence(u8: Uint8Array, seq: string, maxSearch = 65536): number {
  const limit = Math.min(u8.byteLength, maxSearch) - seq.length;
  for (let i = 0; i <= limit; i++) {
    let ok = true;
    for (let j = 0; j < seq.length; j++) {
      if (u8[i + j] !== seq.charCodeAt(j)) {
        ok = false;
        break;
      }
    }
    if (ok) return i;
  }
  return -1;
}

export function readIsoBoxes(u8: Uint8Array, start: number, end: number): IsoBox[] {
  const out: IsoBox[] = [];
  let pos = start;
  const safeEnd = Math.min(end, u8.byteLength);
  while (pos + 8 <= safeEnd) {
    let size = readU32BE(u8, pos);
    const type = readFourCC(u8, pos + 4);
    let headerSize = 8;
    if (size === 1) {
      if (pos + 16 > safeEnd) break;
      size = readU64BE(u8, pos + 8);
      headerSize = 16;
    } else if (size === 0) {
      size = safeEnd - pos;
    }
    if (size < headerSize) break;
    const boxEnd = Math.min(safeEnd, pos + size);
    out.push({ type, start: pos, dataStart: pos + headerSize, end: boxEnd });
    if (boxEnd <= pos) break;
    pos = boxEnd;
  }
  return out;
}

export interface AudioBufferLike {
  sampleRate: number;
  numberOfChannels: number;
  length: number;
  duration?: number;
  getChannelData: (channel: number) => Float32Array;
}

/**
 * Encodes Float32 PCM channel arrays into a standard ID3-tagged MP3 byte array using @breezystack/lamejs,
 * supporting optional start/end trimming, gain scaling, and 32k/44.1k/48k sample rate normalization.
 */
export function encodePcmChannelsToMp3Bytes(
  channels: Float32Array[],
  sourceSampleRate: number,
  options?: {
    gain?: number;
    startSec?: number;
    endSec?: number;
    kbps?: number;
  }
): Uint8Array {
  if (!channels || channels.length === 0 || !channels[0] || channels[0].length === 0) {
    return new Uint8Array(0);
  }
  const srcSr = Math.max(8000, Math.round(sourceSampleRate || 48000));
  const sr = srcSr === 44100 || srcSr === 48000 || srcSr === 32000 ? srcSr : 44100;
  const ch = Math.min(2, Math.max(1, channels.length));
  const kbps = Math.max(64, Math.min(320, Math.round(options?.kbps || 128)));
  const gain = Number.isFinite(options?.gain) ? Number(options?.gain) : 1;
  const totalLen = channels[0].length;
  const startSec = Math.max(0, Number(options?.startSec) || 0);
  const endSec = Number(options?.endSec) || 0;

  const sIdx = Math.max(0, Math.min(totalLen, Math.round(startSec * srcSr)));
  const eIdx =
    endSec > startSec
      ? Math.max(sIdx, Math.min(totalLen, Math.round(endSec * srcSr)))
      : totalLen;
  const srcSliceLen = Math.max(0, eIdx - sIdx);
  if (srcSliceLen === 0) {
    return new Uint8Array(0);
  }
  const dstSliceLen = Math.max(1, Math.round((srcSliceLen * sr) / srcSr));
  const fadeLen = Math.min(128, Math.floor(dstSliceLen / 8));

  const convertChannel = (input: Float32Array): Int16Array => {
    const floatSlice =
      sr === srcSr && Math.abs(gain - 1) < 1e-6
        ? input.subarray(sIdx, eIdx)
        : resampleChannelFloat32(input, srcSr, sr, dstSliceLen, 1, sIdx, false);
    const out = new Int16Array(floatSlice.length);
    for (let i = 0; i < floatSlice.length; i++) {
      let env = 1;
      if (sIdx > 0 && fadeLen > 4 && i < fadeLen) {
        env = i / fadeLen;
      } else if (fadeLen > 4 && i > floatSlice.length - 1 - fadeLen) {
        env = (floatSlice.length - 1 - i) / fadeLen;
      }
      const v = Math.max(-1, Math.min(1, floatSlice[i] * gain * env));
      out[i] = v < 0 ? Math.round(v * 32768) : Math.round(v * 32767);
    }
    return out;
  };

  const L = convertChannel(channels[0]);
  const R = ch > 1 ? convertChannel(channels[1] || channels[0]) : undefined;
  const encoder = new Mp3Encoder(ch, sr, kbps);
  const parts: Uint8Array[] = [];
  let totalBytes = 0;

  for (let i = 0; i < L.length; i += 1152) {
    const leftChunk = L.subarray(i, i + 1152);
    const rightChunk = R ? R.subarray(i, i + 1152) : undefined;
    const encoded = rightChunk
      ? encoder.encodeBuffer(leftChunk, rightChunk)
      : encoder.encodeBuffer(leftChunk);
    if (encoded && encoded.length > 0) {
      const slice = new Uint8Array(encoded.buffer, encoded.byteOffset, encoded.byteLength).slice();
      parts.push(slice);
      totalBytes += slice.length;
    }
  }
  const flushed = encoder.flush();
  if (flushed && flushed.length > 0) {
    const slice = new Uint8Array(flushed.buffer, flushed.byteOffset, flushed.byteLength).slice();
    parts.push(slice);
    totalBytes += slice.length;
  }

  if (totalBytes === 0) return new Uint8Array(0);
  const rawMp3 = new Uint8Array(totalBytes);
  let pos = 0;
  for (const p of parts) {
    rawMp3.set(p, pos);
    pos += p.length;
  }
  return ensureMp3Id3Header(rawMp3);
}

/**
 * Convenience wrapper to encode any Web Audio `AudioBuffer` into an ID3-tagged MP3 Uint8Array.
 */
export function encodeAudioBufferToMp3Bytes(
  audioBuffer: AudioBufferLike,
  options?: {
    gain?: number;
    startSec?: number;
    endSec?: number;
    kbps?: number;
  }
): Uint8Array {
  if (!audioBuffer || audioBuffer.length <= 0) return new Uint8Array(0);
  const chCount = Math.min(2, Math.max(1, audioBuffer.numberOfChannels || 1));
  const channels: Float32Array[] = [];
  for (let c = 0; c < chCount; c++) {
    channels.push(audioBuffer.getChannelData(c));
  }
  return encodePcmChannelsToMp3Bytes(channels, audioBuffer.sampleRate || 48000, options);
}


function findBox(list: IsoBox[], type: string): IsoBox | undefined {
  return list.find((b) => b.type === type);
}

function sampleRateToAdtsIndex(sr: number): number {
  const exact = ADTS_SAMPLE_RATES.indexOf(sr);
  if (exact >= 0) return exact;
  let bestIdx = 4; // 44100 default
  let bestDiff = Infinity;
  for (let i = 0; i < ADTS_SAMPLE_RATES.length; i++) {
    const diff = Math.abs(ADTS_SAMPLE_RATES[i] - sr);
    if (diff < bestDiff) {
      bestDiff = diff;
      bestIdx = i;
    }
  }
  return bestIdx;
}

interface EsdsAudioInfo {
  objectTypeIndication: number;
  audioObjectType: number;
  freqIdx: number;
  channelCfg: number;
  sampleRate: number;
}

function readDescriptorLength(u8: Uint8Array, pos: number, end: number): { length: number; next: number } {
  let length = 0;
  let count = 0;
  let p = pos;
  while (p < end && count < 4) {
    const b = u8[p++];
    length = (length << 7) | (b & 0x7f);
    count++;
    if ((b & 0x80) === 0) break;
  }
  return { length, next: p };
}

function parseEsdsBox(u8: Uint8Array, start: number, end: number): EsdsAudioInfo | null {
  // FullBox: skip 4 bytes version/flags
  let p = start + 4;
  if (p >= end) return null;

  let objectTypeIndication = 0x40;
  let audioObjectType = 2; // AAC-LC
  let freqIdx = -1;
  let channelCfg = 0;
  let sampleRate = 0;

  const walkDescriptors = (from: number, limit: number) => {
    let cur = from;
    while (cur + 2 <= limit) {
      const tag = u8[cur++];
      const { length, next } = readDescriptorLength(u8, cur, limit);
      const bodyStart = next;
      const bodyEnd = Math.min(limit, bodyStart + length);
      if (tag === 0x03 && bodyStart + 3 <= bodyEnd) {
        // ES_DescrTag
        let inner = bodyStart + 2; // ES_ID
        const flags = u8[inner++];
        if (flags & 0x80) inner += 2; // streamDependenceFlag
        if (flags & 0x40 && inner < bodyEnd) inner += 1 + u8[inner]; // URL_Flag
        if (flags & 0x20) inner += 2; // OCRstreamFlag
        walkDescriptors(inner, bodyEnd);
      } else if (tag === 0x04 && bodyStart + 13 <= bodyEnd) {
        // DecoderConfigDescrTag
        objectTypeIndication = u8[bodyStart];
        walkDescriptors(bodyStart + 13, bodyEnd);
      } else if (tag === 0x05 && bodyStart + 2 <= bodyEnd) {
        // DecSpecificInfoTag -> AudioSpecificConfig
        const b0 = u8[bodyStart];
        const b1 = u8[bodyStart + 1];
        let aot = (b0 >> 3) & 0x1f;
        let bitOffset = 5;
        const readBits = (nBits: number): number => {
          let val = 0;
          for (let i = 0; i < nBits; i++) {
            const bytePos = bodyStart + ((bitOffset + i) >> 3);
            if (bytePos >= bodyEnd) break;
            const shift = 7 - ((bitOffset + i) & 7);
            val = (val << 1) | ((u8[bytePos] >> shift) & 1);
          }
          bitOffset += nBits;
          return val;
        };
        if (aot === 31) {
          aot = 32 + readBits(6);
        }
        const fIdx = readBits(4);
        if (fIdx === 15) {
          sampleRate = readBits(24);
          freqIdx = sampleRateToAdtsIndex(sampleRate);
        } else {
          freqIdx = fIdx;
          sampleRate = ADTS_SAMPLE_RATES[fIdx] || 44100;
        }
        channelCfg = readBits(4);
        audioObjectType = aot || 2;
        if (!sampleRate && b1 >= 0) {
          sampleRate = ADTS_SAMPLE_RATES[freqIdx] || 44100;
        }
      }
      if (bodyEnd <= cur) break;
      cur = bodyEnd;
    }
  };

  walkDescriptors(p, end);
  if (freqIdx < 0 && objectTypeIndication !== 0x69 && objectTypeIndication !== 0x6b) {
    return null;
  }
  return {
    objectTypeIndication,
    audioObjectType,
    freqIdx: freqIdx >= 0 ? freqIdx : 4,
    channelCfg,
    sampleRate,
  };
}

/**
 * Pure-JS ISO-BMFF MP4/MOV audio track demuxer.
 * Extracts raw AAC frames (wrapped with 7-byte ADTS headers) or raw MP3 frames
 * directly from the `moov` sample tables in a few milliseconds without touching
 * video frames.
 */
export function extractAudioTrackFromMp4(rawU8: Uint8Array): Mp4AudioTrackExtraction {
  if (!rawU8 || rawU8.byteLength < 16) {
    return { format: 'container', bytes: null, sampleCount: 0, sampleRate: 0, channels: 0, hasAudioTrack: false };
  }

  let baseOffset = 0;
  const ftypPos = findAsciiSequence(rawU8, 'ftyp', 65536);
  if (ftypPos >= 4) {
    baseOffset = ftypPos - 4;
  }

  const topBoxes = readIsoBoxes(rawU8, baseOffset, rawU8.byteLength);
  const moov = findBox(topBoxes, 'moov');
  if (!moov) {
    // Not a standard ISO-BMFF container (could be WebM or raw audio) -> let container decode handle it
    return { format: 'container', bytes: null, sampleCount: 0, sampleRate: 0, channels: 0, hasAudioTrack: false };
  }

  const moovChildren = readIsoBoxes(rawU8, moov.dataStart, moov.end);
  const isFragmented = Boolean(findBox(moovChildren, 'mvex') || findBox(topBoxes, 'moof'));
  const traks = moovChildren.filter((b) => b.type === 'trak');

  let foundAnyAudioTrack = false;

  for (const trak of traks) {
    const trakBoxes = readIsoBoxes(rawU8, trak.dataStart, trak.end);
    const mdia = findBox(trakBoxes, 'mdia');
    if (!mdia) continue;
    const mdiaBoxes = readIsoBoxes(rawU8, mdia.dataStart, mdia.end);
    const hdlr = findBox(mdiaBoxes, 'hdlr');
    if (!hdlr || hdlr.dataStart + 12 > hdlr.end) continue;
    const handlerType = readFourCC(rawU8, hdlr.dataStart + 8);
    if (handlerType !== 'soun') continue;

    foundAnyAudioTrack = true;

    const minf = findBox(mdiaBoxes, 'minf');
    if (!minf) continue;
    const minfBoxes = readIsoBoxes(rawU8, minf.dataStart, minf.end);
    const stbl = findBox(minfBoxes, 'stbl');
    if (!stbl) continue;
    const stblBoxes = readIsoBoxes(rawU8, stbl.dataStart, stbl.end);

    const stsd = findBox(stblBoxes, 'stsd');
    const stsz = findBox(stblBoxes, 'stsz');
    const stsc = findBox(stblBoxes, 'stsc');
    const stco = findBox(stblBoxes, 'stco');
    const co64 = findBox(stblBoxes, 'co64');

    if (!stsd || !stsz || !stsc || (!stco && !co64)) {
      if (isFragmented) {
        return { format: 'container', bytes: null, sampleCount: 0, sampleRate: 0, channels: 0, hasAudioTrack: true };
      }
      continue;
    }

    // Parse stsd first audio sample entry
    if (stsd.dataStart + 8 > stsd.end) continue;
    const entries = readIsoBoxes(rawU8, stsd.dataStart + 8, stsd.end);
    const entry = entries[0];
    if (!entry || entry.dataStart + 28 > entry.end) continue;

    const entryType = entry.type;
    const version = readU16BE(rawU8, entry.dataStart + 8);
    let channels = readU16BE(rawU8, entry.dataStart + 16) || 2;
    let sampleRate = readU16BE(rawU8, entry.dataStart + 24) || 44100;
    let codecFormat: 'aac' | 'mp3' | 'container' = 'container';
    let audioObjectType = 2;
    let freqIdx = sampleRateToAdtsIndex(sampleRate);
    let channelCfg = channels;

    if (entryType === '.mp3' || entryType === 'mp3 ') {
      codecFormat = 'mp3';
    } else if (entryType === 'mp4a') {
      const audioHeaderExtra = version === 1 ? 16 : version === 2 ? 36 : 0;
      const childStart = entry.dataStart + 28 + audioHeaderExtra;
      let esdsBox: IsoBox | undefined;
      if (childStart < entry.end) {
        const entryChildren = readIsoBoxes(rawU8, childStart, entry.end);
        esdsBox = findBox(entryChildren, 'esds');
        if (!esdsBox) {
          // QuickTime MOV often nests esds inside a 'wave' box
          const waveBox = findBox(entryChildren, 'wave');
          if (waveBox) {
            const waveChildren = readIsoBoxes(rawU8, waveBox.dataStart, waveBox.end);
            esdsBox = findBox(waveChildren, 'esds');
          }
        }
      }
      const esdsInfo = esdsBox ? parseEsdsBox(rawU8, esdsBox.dataStart, esdsBox.end) : null;
      if (esdsInfo) {
        if (esdsInfo.objectTypeIndication === 0x69 || esdsInfo.objectTypeIndication === 0x6b) {
          codecFormat = 'mp3';
        } else if (esdsInfo.objectTypeIndication === 0x40 || esdsInfo.objectTypeIndication === 0x67) {
          codecFormat = 'aac';
          audioObjectType = esdsInfo.audioObjectType || 2;
          freqIdx = esdsInfo.freqIdx;
          if (esdsInfo.sampleRate > 0) sampleRate = esdsInfo.sampleRate;
          if (esdsInfo.channelCfg > 0) {
            channelCfg = esdsInfo.channelCfg;
            channels = esdsInfo.channelCfg;
          }
        }
      } else {
        // Fallback for mp4a without standard esds: assume AAC-LC using AudioSampleEntry metadata
        codecFormat = 'aac';
      }
    }

    if (codecFormat === 'container') {
      continue;
    }

    // Parse stsz
    if (stsz.dataStart + 12 > stsz.end) continue;
    const fixedSampleSize = readU32BE(rawU8, stsz.dataStart + 4);
    const sampleCount = readU32BE(rawU8, stsz.dataStart + 8);
    if (sampleCount === 0) {
      if (isFragmented) {
        return { format: 'container', bytes: null, sampleCount: 0, sampleRate, channels, hasAudioTrack: true };
      }
      continue;
    }
    // Guard against corrupt stsz headers claiming millions of samples
    if (sampleCount > 2_000_000) {
      continue;
    }
    if (fixedSampleSize === 0 && stsz.dataStart + 12 + sampleCount * 4 > stsz.end) {
      continue;
    }
    const sampleSizes = new Uint32Array(sampleCount);
    if (fixedSampleSize > 0) {
      sampleSizes.fill(fixedSampleSize);
    } else {
      for (let i = 0; i < sampleCount; i++) {
        sampleSizes[i] = readU32BE(rawU8, stsz.dataStart + 12 + i * 4);
      }
    }

    // Parse stsc
    if (stsc.dataStart + 8 > stsc.end) continue;
    const stscCount = readU32BE(rawU8, stsc.dataStart + 4);
    if (stscCount === 0 || stsc.dataStart + 8 + stscCount * 12 > stsc.end) continue;
    const stscEntries: Array<{ firstChunk: number; samplesPerChunk: number }> = [];
    for (let i = 0; i < stscCount; i++) {
      const p = stsc.dataStart + 8 + i * 12;
      stscEntries.push({
        firstChunk: readU32BE(rawU8, p),
        samplesPerChunk: readU32BE(rawU8, p + 4),
      });
    }

    // Parse stco / co64
    const chunkOffsets: number[] = [];
    if (stco && stco.dataStart + 8 <= stco.end) {
      const count = readU32BE(rawU8, stco.dataStart + 4);
      if (stco.dataStart + 8 + count * 4 <= stco.end) {
        for (let i = 0; i < count; i++) {
          chunkOffsets.push(readU32BE(rawU8, stco.dataStart + 8 + i * 4));
        }
      }
    } else if (co64 && co64.dataStart + 8 <= co64.end) {
      const count = readU32BE(rawU8, co64.dataStart + 4);
      if (co64.dataStart + 8 + count * 8 <= co64.end) {
        for (let i = 0; i < count; i++) {
          chunkOffsets.push(readU64BE(rawU8, co64.dataStart + 8 + i * 8));
        }
      }
    }
    if (chunkOffsets.length === 0) continue;

    // Map each sample to its byte offset inside rawU8
    const sampleOffsets = new Float64Array(sampleCount);
    let sampleIdx = 0;
    let stscIdx = 0;
    let totalPayloadBytes = 0;
    let validSamples = 0;

    for (let chunkIdx = 0; chunkIdx < chunkOffsets.length && sampleIdx < sampleCount; chunkIdx++) {
      const chunkNum1Based = chunkIdx + 1;
      while (stscIdx + 1 < stscEntries.length && chunkNum1Based >= stscEntries[stscIdx + 1].firstChunk) {
        stscIdx++;
      }
      const spc = stscEntries[stscIdx].samplesPerChunk;
      let cursor = baseOffset + chunkOffsets[chunkIdx];
      for (let s = 0; s < spc && sampleIdx < sampleCount; s++) {
        const len = sampleSizes[sampleIdx];
        if (len > 0 && cursor >= 0 && cursor + len <= rawU8.byteLength) {
          sampleOffsets[sampleIdx] = cursor;
          totalPayloadBytes += len;
          validSamples++;
        } else {
          sampleOffsets[sampleIdx] = -1;
        }
        cursor += len;
        sampleIdx++;
      }
    }

    if (validSamples === 0 || totalPayloadBytes === 0) continue;

    if (codecFormat === 'aac') {
      const out = new Uint8Array(totalPayloadBytes + validSamples * 7);
      // Use AAC-LC (profile=1) for SBR/PS (AOT 5/29) or out-of-range AOT so ADTS decoders always succeed
      const profile = audioObjectType >= 1 && audioObjectType <= 4 ? audioObjectType - 1 : 1;
      const safeFreqIdx = freqIdx >= 0 && freqIdx < ADTS_SAMPLE_RATES.length ? freqIdx : 4;
      const safeChannelCfg = channelCfg > 0 && channelCfg <= 7 ? channelCfg : Math.min(2, Math.max(1, channels));
      let w = 0;
      for (let i = 0; i < sampleIdx; i++) {
        const off = sampleOffsets[i];
        const len = sampleSizes[i];
        if (off < 0 || len <= 0) continue;
        const frameLen = len + 7;
        out[w++] = 0xff;
        out[w++] = 0xf1; // MPEG-4, Layer 0, no CRC
        out[w++] = ((profile & 0x03) << 6) | ((safeFreqIdx & 0x0f) << 2) | ((safeChannelCfg >> 2) & 0x01);
        out[w++] = ((safeChannelCfg & 0x03) << 6) | ((frameLen >> 11) & 0x03);
        out[w++] = (frameLen >> 3) & 0xff;
        out[w++] = ((frameLen & 0x07) << 5) | 0x1f;
        out[w++] = 0xfc;
        out.set(rawU8.subarray(off, off + len), w);
        w += len;
      }
      return {
        format: 'aac',
        bytes: w === out.byteLength ? out : out.subarray(0, w),
        sampleCount: validSamples,
        sampleRate,
        channels: safeChannelCfg,
        hasAudioTrack: true,
      };
    } else if (codecFormat === 'mp3') {
      const out = new Uint8Array(totalPayloadBytes);
      let w = 0;
      for (let i = 0; i < sampleIdx; i++) {
        const off = sampleOffsets[i];
        const len = sampleSizes[i];
        if (off < 0 || len <= 0) continue;
        out.set(rawU8.subarray(off, off + len), w);
        w += len;
      }
      return {
        format: 'mp3',
        bytes: w === out.byteLength ? out : out.subarray(0, w),
        sampleCount: validSamples,
        sampleRate,
        channels,
        hasAudioTrack: true,
      };
    }
  }

  if (foundAnyAudioTrack || isFragmented) {
    return { format: 'container', bytes: null, sampleCount: 0, sampleRate: 0, channels: 0, hasAudioTrack: true };
  }

  return { format: 'none', bytes: null, sampleCount: 0, sampleRate: 0, channels: 0, hasAudioTrack: false };
}

/**
 * Replaces custom VAP/YYEVA box tags (`vapc`, `yyev`, `yyeva`) with standard
 * ISO-BMFF `free` boxes while keeping chunk offsets byte-identical.
 */
export function sanitizeMp4ContainerBytes(rawU8: Uint8Array): Uint8Array {
  if (!rawU8 || rawU8.byteLength < 16) return rawU8;
  let u8 = rawU8;
  const fp = findAsciiSequence(u8, 'ftyp', 65536);
  if (fp >= 4) {
    u8 = u8.subarray(fp - 4);
  }
  const top = readIsoBoxes(u8, 0, u8.byteLength);
  if (top.length > 0 && top.some((b) => b.type === 'moov' || b.type === 'mdat')) {
    const lastEnd = top[top.length - 1].end;
    const copy = u8.slice(0, Math.min(u8.byteLength, lastEnd));
    for (const b of top) {
      if (b.type === 'vapc' || b.type === 'yyev' || b.type === 'yyeva') {
        if (b.start + 8 <= copy.byteLength) {
          copy[b.start + 4] = 0x66; // f
          copy[b.start + 5] = 0x72; // r
          copy[b.start + 6] = 0x65; // e
          copy[b.start + 7] = 0x65; // e
        }
      }
    }
    return copy;
  }
  return u8;
}

/**
 * Decodes audio from an MP4/MOV/WebM video File as fast as possible.
 */
export async function extractAudioFromVideoFile(
  file: File,
  getAudioContext: () => BaseAudioContext
): Promise<ExtractedVideoAudioResult> {
  const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const rawU8 = new Uint8Array(await file.arrayBuffer());
  if (rawU8.byteLength < 16) {
    throw new Error('ملف الفيديو غير صالح أو فارغ');
  }

  const OAC =
    typeof window !== 'undefined'
      ? ((window as any).OfflineAudioContext || (window as any).webkitOfflineAudioContext)
      : null;

  let cachedDecodeOac: BaseAudioContext | null = null;
  const getDecodeOac = (): BaseAudioContext => {
    if (!cachedDecodeOac && OAC) {
      cachedDecodeOac = new OAC(2, 48000, 48000);
    }
    return cachedDecodeOac || getAudioContext();
  };

  const decodeAudioBytes = async (u8: Uint8Array): Promise<AudioBuffer | null> => {
    if (!u8 || u8.byteLength < 16) return null;
    try {
      const ctx: BaseAudioContext = getDecodeOac();
      const copy = u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.byteLength) as ArrayBuffer;
      const decoded = await ctx.decodeAudioData(copy);
      if (decoded && decoded.length > 0) return decoded;
    } catch (_) {
      // fallback to live AudioContext
    }
    try {
      const ctx = getAudioContext();
      const copy = u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.byteLength) as ArrayBuffer;
      const decoded = await ctx.decodeAudioData(copy);
      if (decoded && decoded.length > 0) return decoded;
    } catch (_) {}
    return null;
  };

  const baseName = file.name.replace(/\.[^.]+$/, '') || 'video';

  // Fast Path 1: Pure-JS ISO-BMFF audio-only extraction (~10-50ms, skips video frames completely)
  const track = extractAudioTrackFromMp4(rawU8);
  if (track.format === 'none') {
    throw new Error('NO_AUDIO_TRACK');
  }

  if ((track.format === 'aac' || track.format === 'mp3') && track.bytes && track.bytes.byteLength > 16) {
    const decoded = await decodeAudioBytes(track.bytes);
    if (decoded && decoded.length > 0) {
      const elapsedMs = Math.max(1, Math.round((typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0));
      const isMp3Track = track.format === 'mp3';
      return {
        buffer: decoded,
        bytes: track.bytes,
        isMp3: isMp3Track,
        method: isMp3Track ? 'mp4-mp3' : 'mp4-aac-adts',
        elapsedMs,
        sourceName: `${baseName}.${isMp3Track ? 'mp3' : 'aac'} (MP4)`,
      };
    }
  }

  // Fast Path 2: Sanitized MP4/WebM container decode directly via browser native decoder
  const sanitized = sanitizeMp4ContainerBytes(rawU8);
  let containerDecoded = await decodeAudioBytes(sanitized);
  if (!containerDecoded && sanitized !== rawU8) {
    containerDecoded = await decodeAudioBytes(rawU8);
  }
  if (containerDecoded && containerDecoded.length > 0) {
    const elapsedMs = Math.max(1, Math.round((typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0));
    return {
      buffer: containerDecoded,
      bytes: null,
      isMp3: false,
      method: 'container-decode',
      elapsedMs,
      sourceName: `${baseName} (MP4 Audio)`,
    };
  }

  throw new Error('DECODE_FAILED');
}

/**
 * Mixes two AudioBuffers into a single combined AudioBuffer with linear resampling
 * and soft-peak protection so combining existing SVGA audio with MP4 audio stays clean.
 */
export function mixTwoAudioBuffers(
  ctx: BaseAudioContext,
  primary: AudioBuffer,
  secondary: AudioBuffer,
  primaryGain = 1,
  secondaryGain = 1
): AudioBuffer {
  const sr = Math.max(primary.sampleRate || 44100, secondary.sampleRate || 44100, 44100);
  const channels = Math.min(2, Math.max(primary.numberOfChannels || 1, secondary.numberOfChannels || 1));
  const duration = Math.max(primary.duration, secondary.duration);
  const totalSamples = Math.max(1, Math.ceil(duration * sr));
  const out = ctx.createBuffer(channels, totalSamples, sr);

  const accumulate = (src: AudioBuffer, gain: number) => {
    const srcSr = src.sampleRate || sr;
    const ratio = srcSr / sr;
    const srcLen = src.length;
    const dstLen = Math.min(totalSamples, Math.ceil((srcLen / srcSr) * sr));
    for (let ch = 0; ch < channels; ch++) {
      const srcData = src.getChannelData(Math.min(ch, src.numberOfChannels - 1));
      const dstData = out.getChannelData(ch);
      if (srcSr === sr) {
        const lim = Math.min(dstLen, srcLen);
        for (let i = 0; i < lim; i++) {
          dstData[i] += srcData[i] * gain;
        }
      } else {
        for (let i = 0; i < dstLen; i++) {
          const pos = i * ratio;
          const idx = Math.floor(pos);
          if (idx >= srcLen) break;
          const frac = pos - idx;
          const s0 = srcData[idx];
          const s1 = idx + 1 < srcLen ? srcData[idx + 1] : s0;
          dstData[i] += (s0 + (s1 - s0) * frac) * gain;
        }
      }
    }
  };

  accumulate(primary, primaryGain);
  accumulate(secondary, secondaryGain);

  // Normalize gently only if combined peaks exceed 0.99 to prevent harsh clipping
  let peak = 0;
  for (let ch = 0; ch < channels; ch++) {
    const d = out.getChannelData(ch);
    for (let i = 0; i < d.length; i++) {
      const a = Math.abs(d[i]);
      if (a > peak) peak = a;
    }
  }
  if (peak > 0.99) {
    const scale = 0.98 / peak;
    for (let ch = 0; ch < channels; ch++) {
      const d = out.getChannelData(ch);
      for (let i = 0; i < d.length; i++) {
        d[i] *= scale;
      }
    }
  }

  return out;
}

export interface AudioTrimWindow {
  startSec: number;
  endSec: number;
  durationSec: number;
  isTrimmed: boolean;
}

/**
 * Clamps requested [startSec, endSec] trim boundaries inside [0, durationSec]
 * while ensuring a valid minimum clip length.
 */
export function clampAudioTrimRange(
  durationSec: number,
  startSec: number,
  endSec: number,
  minClipSec = 0.05
): AudioTrimWindow {
  const safeDur = Number.isFinite(durationSec) && durationSec > 0 ? durationSec : 0;
  if (safeDur <= 0) {
    return { startSec: 0, endSec: 0, durationSec: 0, isTrimmed: false };
  }
  const minSpan = Math.min(safeDur, Math.max(0.01, minClipSec));
  let s = Number.isFinite(startSec) ? startSec : 0;
  let e = Number.isFinite(endSec) ? endSec : safeDur;
  s = Math.max(0, Math.min(safeDur - minSpan, s));
  e = Math.max(s + minSpan, Math.min(safeDur, e));
  const round3 = (v: number) => Math.round(v * 1000) / 1000;
  const rs = round3(s);
  const re = round3(e);
  const isTrimmed = rs > 0.005 || re < safeDur - 0.01;
  return {
    startSec: isTrimmed ? rs : 0,
    endSec: isTrimmed ? re : safeDur,
    durationSec: round3(Math.max(0, (isTrimmed ? re : safeDur) - (isTrimmed ? rs : 0))),
    isTrimmed,
  };
}

export function formatAudioSeconds(sec: number): string {
  const safe = Number.isFinite(sec) && sec > 0 ? sec : 0;
  if (safe >= 60) {
    const mins = Math.floor(safe / 60);
    const rem = safe - mins * 60;
    return `${mins}:${rem < 10 ? '0' : ''}${rem.toFixed(1)}`;
  }
  return `${safe.toFixed(2)}s`;
}

/**
 * Extracts a precise sub-segment [startSec, endSec] from an AudioBuffer with
 * smooth micro-fades (default 6ms) on cut boundaries to eliminate digital clicks.
 */
export function sliceAudioBuffer(
  ctx: BaseAudioContext,
  sourceBuffer: AudioBuffer,
  startSec: number,
  endSec: number,
  fadeSec = 0.006
): AudioBuffer {
  const sr = Math.max(8000, sourceBuffer.sampleRate || 44100);
  const totalLen = Math.max(1, sourceBuffer.length);
  const totalDur = sourceBuffer.duration > 0 ? sourceBuffer.duration : totalLen / sr;
  const win = clampAudioTrimRange(totalDur, startSec, endSec);
  if (!win.isTrimmed) {
    return sourceBuffer;
  }

  const startIdx = Math.max(0, Math.min(totalLen - 1, Math.round(win.startSec * sr)));
  const endIdx = Math.max(startIdx + 1, Math.min(totalLen, Math.round(win.endSec * sr)));
  const outLen = Math.max(1, endIdx - startIdx);
  const chCount = Math.max(1, sourceBuffer.numberOfChannels || 1);
  const out = ctx.createBuffer(chCount, outLen, sr);
  const fadeSamples = Math.min(Math.floor(outLen / 4), Math.max(0, Math.round(fadeSec * sr)));

  for (let ch = 0; ch < chCount; ch++) {
    const src = sourceBuffer.getChannelData(ch);
    const dst = out.getChannelData(ch);
    dst.set(src.subarray(startIdx, endIdx));

    if (fadeSamples > 4) {
      if (startIdx > 0) {
        for (let i = 0; i < fadeSamples; i++) {
          dst[i] *= i / fadeSamples;
        }
      }
      if (endIdx < totalLen) {
        for (let i = 0; i < fadeSamples; i++) {
          const idx = outLen - 1 - i;
          if (idx >= 0) {
            dst[idx] *= i / fadeSamples;
          }
        }
      }
    }
  }

  return out;
}
