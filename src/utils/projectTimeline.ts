export interface TimelineTimingInput {
  naturalFrames: number;
  naturalFps: number;
  naturalDurationSec: number;
  isStaticSource: boolean;
  targetFps: number;
  trimEnabled: boolean;
  trimStartSec: number;
  trimEndSec: number;
  projectDurationSec: number | null;
  activeControl?: 'duration' | 'trim' | 'fps' | 'init';
}

export interface TimelineTimingPlan {
  fps: number;
  startSec: number;
  endSec: number;
  durationSec: number;
  totalFrames: number;
  isStaticSource: boolean;
  isExtendedBeyondNatural: boolean;
  isTrimmedOrModified: boolean;
  isFpsOnlyChange: boolean;
}

export interface MappedTimelineFrame {
  sourceFrameIdx: number;
  sourceTimeSec: number;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export function resolveTimelineTimingPlan(input: TimelineTimingInput): TimelineTimingPlan {
  const natFps = Math.max(1, Math.min(120, Number(input.naturalFps) || 15));
  const natFrames = Math.max(1, Math.round(Number(input.naturalFrames) || 1));
  const natDurFallback = natFrames / natFps;
  const natDur =
    Number.isFinite(input.naturalDurationSec) && input.naturalDurationSec > 0
      ? input.naturalDurationSec
      : natDurFallback;
  const fps = clamp(Math.round(Number(input.targetFps) || natFps), 1, 120);
  const isStaticSource = Boolean(input.isStaticSource || (natFrames <= 1 && natDur <= 1 / natFps + 0.02));

  let startSec = 0;
  let endSec = natDur;
  let durationSec = natDur;

  if (input.trimEnabled) {
    startSec = clamp(Number.isFinite(input.trimStartSec) ? input.trimStartSec : 0, 0, 300);
    const fallbackEnd =
      input.projectDurationSec !== null &&
      Number.isFinite(input.projectDurationSec) &&
      input.projectDurationSec > 0
        ? startSec + input.projectDurationSec
        : Math.max(startSec + 0.05, natDur);
    const rawEnd =
      Number.isFinite(input.trimEndSec) && input.trimEndSec > startSec
        ? input.trimEndSec
        : fallbackEnd;
    endSec = clamp(Math.max(startSec + 0.05, rawEnd), startSec + 0.05, startSec + 300);
    durationSec = Math.max(0.05, endSec - startSec);
  } else {
    startSec = 0;
    const hasCustomDur =
      input.projectDurationSec !== null &&
      Number.isFinite(input.projectDurationSec) &&
      input.projectDurationSec > 0;
    const rawDur =
      hasCustomDur && Math.abs((input.projectDurationSec as number) - natDur) > 0.015
        ? (input.projectDurationSec as number)
        : natDur;
    durationSec = clamp(rawDur, 0.01, 300);
    endSec = durationSec;
  }

  const fpsChanged = Math.abs(fps - natFps) > 0.05;
  const durChanged = Math.abs(durationSec - natDur) > 0.015;
  const startChanged = startSec > 0.005;
  const isFpsOnlyChange = Boolean(!input.trimEnabled && !durChanged && !startChanged && fpsChanged);
  const isTrimmedOrModified = Boolean(input.trimEnabled || durChanged || fpsChanged || startChanged);
  const isExtendedBeyondNatural = endSec > natDur + 0.015;

  let totalFrames: number;
  if (isStaticSource && !input.trimEnabled && !durChanged) {
    // Untouched single-frame static image remains 1 frame unless user sets a duration
    totalFrames = 1;
    durationSec = 1 / fps;
    endSec = durationSec;
  } else {
    totalFrames = Math.max(1, Math.round(durationSec * fps));
  }

  return {
    fps,
    startSec,
    endSec,
    durationSec,
    totalFrames,
    isStaticSource,
    isExtendedBeyondNatural,
    isTrimmedOrModified,
    isFpsOnlyChange,
  };
}

export function mapTimelineFrameToSource(
  timelineFrameIdx: number,
  timelineFps: number,
  startSec: number,
  naturalFrames: number,
  naturalFps: number,
  naturalDurationSec: number,
  frameOffsetsSec?: number[]
): MappedTimelineFrame {
  const natFrames = Math.max(1, Math.round(naturalFrames || 1));
  if (natFrames <= 1) {
    return { sourceFrameIdx: 0, sourceTimeSec: 0 };
  }
  const tFps = Math.max(1, Number(timelineFps) || 15);
  const nFps = Math.max(1, Number(naturalFps) || tFps);
  const natDur =
    Number.isFinite(naturalDurationSec) && naturalDurationSec > 0
      ? naturalDurationSec
      : natFrames / nFps;

  const rawTime = Math.max(0, Number(startSec) || 0) + Math.max(0, timelineFrameIdx) / tFps;
  const wrappedTime =
    natDur > 0.0005 ? ((rawTime % natDur) + natDur) % natDur : 0;

  if (Array.isArray(frameOffsetsSec) && frameOffsetsSec.length === natFrames) {
    let lo = 0;
    let hi = natFrames - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if ((frameOffsetsSec[mid] || 0) <= wrappedTime + 1e-6) {
        lo = mid;
      } else {
        hi = mid - 1;
      }
    }
    return { sourceFrameIdx: lo, sourceTimeSec: wrappedTime };
  }

  const srcIdx = Math.min(natFrames - 1, Math.max(0, Math.floor((wrappedTime + 1e-6) * nFps)));
  return { sourceFrameIdx: srcIdx, sourceTimeSec: wrappedTime };
}

export function resampleSvgaMovieForTimeline<T extends { w: number; h: number; fps?: number; n?: number; sp?: any[] }>(
  baseMovie: T,
  startSec: number,
  targetTotalFrames: number,
  targetFps: number
): T {
  const srcFramesCount = Math.max(1, Math.round(baseMovie?.n || 1));
  const srcFps = Math.max(1, Number(baseMovie?.fps) || 20);
  const srcDur = srcFramesCount / srcFps;
  const outFps = Math.max(1, Math.round(targetFps || srcFps));
  const outTotal = Math.max(1, Math.round(targetTotalFrames || srcFramesCount));

  if (
    Math.abs(startSec) < 0.005 &&
    outTotal === srcFramesCount &&
    Math.abs(outFps - srcFps) < 0.05
  ) {
    return baseMovie;
  }

  const resampledSprites = (baseMovie.sp || []).map((sp: any) => {
    const srcFr = Array.isArray(sp?.fr) ? sp.fr : [];
    const frLen = srcFr.length;
    if (frLen === 0) return { ...sp, fr: [] };
    const newFr: any[] = [];
    for (let fi = 0; fi < outTotal; fi++) {
      const mapped = mapTimelineFrameToSource(
        fi,
        outFps,
        startSec,
        srcFramesCount,
        srcFps,
        srcDur
      );
      const idx = Math.min(frLen - 1, Math.max(0, mapped.sourceFrameIdx));
      newFr.push(srcFr[idx]);
    }
    return {
      ...sp,
      fr: newFr,
    };
  });

  return {
    ...baseMovie,
    fps: outFps,
    n: outTotal,
    sp: resampledSprites,
  };
}
