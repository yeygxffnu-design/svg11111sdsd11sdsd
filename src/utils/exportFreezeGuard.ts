export interface ExportFreezeFlags {
  __exportUiFrozen?: boolean;
  __vapExportingFrames?: boolean;
  __busy?: number | boolean;
  __silentBatchMode?: boolean;
}

export interface PreviewLoopStepInput {
  convertVisible: boolean;
  documentHidden: boolean;
  frozen: boolean;
  paused: boolean;
  hasAnimatedContent?: boolean;
}

export interface PreviewLoopStepResult {
  shouldRender: boolean;
  useRaf: boolean;
  sleepMs: number;
}

export interface StageBackdropStyleInput {
  background?: string;
  backgroundColor?: string;
  backgroundImage?: string;
  backgroundSize?: string;
  backgroundPosition?: string;
  backgroundRepeat?: string;
}

export interface FrozenSnapshotBackdropStyle {
  background: string;
  backgroundColor: string;
  backgroundImage: string;
  backgroundSize: string;
  backgroundPosition: string;
  backgroundRepeat: string;
}

export function isStageExportFrozen(flags?: ExportFreezeFlags | null): boolean {
  if (!flags) return false;
  return Boolean(
    flags.__exportUiFrozen ||
      flags.__vapExportingFrames ||
      flags.__busy ||
      flags.__silentBatchMode
  );
}

export function resolvePreviewLoopStep(input: PreviewLoopStepInput): PreviewLoopStepResult {
  if (input.frozen || input.documentHidden || !input.convertVisible) {
    return {
      shouldRender: false,
      useRaf: false,
      sleepMs: 350,
    };
  }
  if (input.paused) {
    return {
      shouldRender: input.hasAnimatedContent === false ? false : true,
      useRaf: false,
      sleepMs: 160,
    };
  }
  return {
    shouldRender: true,
    useRaf: true,
    sleepMs: 0,
  };
}

function isTransparentCssBg(val: string | undefined): boolean {
  const s = String(val || '').trim().toLowerCase();
  if (!s || s === 'transparent' || s === 'none') return true;
  if (/^rgba\([^)]*,\s*0(?:\.0+)?\s*\)$/.test(s)) return true;
  return false;
}

export function computeFrozenSnapshotBackdropStyle(
  viewStyle: StageBackdropStyleInput | null | undefined,
  fallbackBg: string
): FrozenSnapshotBackdropStyle {
  const safeFallback = !isTransparentCssBg(fallbackBg) ? fallbackBg : '#0c0d14';
  const bgImage = String(viewStyle?.backgroundImage || '').trim();
  const hasBgImage = Boolean(bgImage && bgImage !== 'none');

  if (hasBgImage) {
    const rawColor = String(viewStyle?.backgroundColor || '').trim();
    return {
      background: '',
      backgroundColor: !isTransparentCssBg(rawColor) ? rawColor : '#0c0d14',
      backgroundImage: bgImage,
      backgroundSize: String(viewStyle?.backgroundSize || '').trim() || '100% 100%',
      backgroundPosition: String(viewStyle?.backgroundPosition || '').trim() || 'center',
      backgroundRepeat: String(viewStyle?.backgroundRepeat || '').trim() || 'no-repeat',
    };
  }

  const rawBg = String(viewStyle?.background || '').trim();
  const rawBgColor = String(viewStyle?.backgroundColor || '').trim();
  const chosenBg = !isTransparentCssBg(rawBg)
    ? rawBg
    : !isTransparentCssBg(rawBgColor)
      ? rawBgColor
      : safeFallback;

  return {
    background: chosenBg,
    backgroundColor: '',
    backgroundImage: '',
    backgroundSize: '',
    backgroundPosition: '',
    backgroundRepeat: '',
  };
}
