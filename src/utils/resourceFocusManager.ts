import { useEffect, useRef } from 'react';

export interface ViewResourceState {
  viewId: string;
  activeJobs: number;
  hasLoadedWork: boolean;
  lastActiveAt: number;
}

export interface EvictionPlanInput {
  currentMounted: Iterable<string>;
  activeView: string;
  extraProtectedViews?: Iterable<string>;
  statesByView: Record<string, ViewResourceState | undefined>;
  maxBackgroundLoadedViews?: number;
}

export interface EvictionPlanResult {
  nextMounted: Set<string>;
  evictedViews: string[];
}

export const CORE_RETAINED_VIEWS = new Set<string>(['home', 'convert']);
export const DEFAULT_MAX_BACKGROUND_LOADED_VIEWS = 3;

/**
 * Computes which mounted views should stay alive vs be evicted to free CPU/GPU/RAM.
 * Rules:
 * 1. The activeView, CORE_RETAINED_VIEWS, and extraProtectedViews (e.g. open AE modal, bg export) stay mounted.
 * 2. Any view with activeJobs > 0 (export, render, download, upload) is ALWAYS kept alive.
 * 3. Idle empty views (activeJobs === 0 && !hasLoadedWork) are evicted on switch.
 * 4. Views with loaded user files/projects (hasLoadedWork === true) stay mounted in low-power
 *    paused mode up to `maxBackgroundLoadedViews` (most recently active first).
 */
export function computeNextMountedViews(input: EvictionPlanInput): EvictionPlanResult {
  const {
    currentMounted,
    activeView,
    extraProtectedViews = [],
    statesByView,
    maxBackgroundLoadedViews = DEFAULT_MAX_BACKGROUND_LOADED_VIEWS,
  } = input;

  const prevSet = new Set<string>(currentMounted);
  const nextMounted = new Set<string>(CORE_RETAINED_VIEWS);
  if (activeView) nextMounted.add(activeView);
  for (const v of extraProtectedViews) {
    if (v) nextMounted.add(v);
  }

  const backgroundLoadedCandidates: Array<{ viewId: string; lastActiveAt: number }> = [];

  for (const viewId of prevSet) {
    if (nextMounted.has(viewId)) continue;
    const st = statesByView[viewId];
    if (st && st.activeJobs > 0) {
      nextMounted.add(viewId);
      continue;
    }
    if (st && st.hasLoadedWork) {
      backgroundLoadedCandidates.push({
        viewId,
        lastActiveAt: st.lastActiveAt || 0,
      });
    }
  }

  backgroundLoadedCandidates.sort((a, b) => b.lastActiveAt - a.lastActiveAt);
  const keepLimit = Math.max(0, maxBackgroundLoadedViews);
  for (let i = 0; i < Math.min(keepLimit, backgroundLoadedCandidates.length); i++) {
    nextMounted.add(backgroundLoadedCandidates[i].viewId);
  }

  const evictedViews: string[] = [];
  for (const viewId of prevSet) {
    if (!nextMounted.has(viewId)) {
      evictedViews.push(viewId);
    }
  }

  return { nextMounted, evictedViews };
}

type Listener = () => void;

class ResourceFocusStore {
  private activeView = 'convert';
  private states: Record<string, ViewResourceState> = {};
  private listeners = new Set<Listener>();

  getActiveView(): string {
    return this.activeView;
  }

  setActiveView(viewId: string): void {
    const clean = String(viewId || 'convert').trim() || 'convert';
    const prev = this.activeView;
    const now = Date.now();
    if (prev && this.states[prev]) {
      this.states[prev] = {
        ...this.states[prev],
        lastActiveAt: now,
      };
    }
    this.activeView = clean;
    this.states[clean] = {
      viewId: clean,
      activeJobs: this.states[clean]?.activeJobs || 0,
      hasLoadedWork: this.states[clean]?.hasLoadedWork || false,
      lastActiveAt: now,
    };
    this.emit();
  }

  reportViewState(
    viewId: string,
    patch: { activeJobs?: number; hasLoadedWork?: boolean }
  ): void {
    if (!viewId) return;
    const cur = this.states[viewId] || {
      viewId,
      activeJobs: 0,
      hasLoadedWork: false,
      lastActiveAt: viewId === this.activeView ? Date.now() : 0,
    };
    const nextJobs =
      typeof patch.activeJobs === 'number'
        ? Math.max(0, Math.floor(patch.activeJobs))
        : cur.activeJobs;
    const nextWork =
      typeof patch.hasLoadedWork === 'boolean' ? patch.hasLoadedWork : cur.hasLoadedWork;

    if (cur.activeJobs === nextJobs && cur.hasLoadedWork === nextWork) {
      return;
    }

    this.states[viewId] = {
      ...cur,
      activeJobs: nextJobs,
      hasLoadedWork: nextWork,
      lastActiveAt: viewId === this.activeView ? Date.now() : cur.lastActiveAt,
    };
    this.emit();
  }

  clearViewState(viewId: string): void {
    if (this.states[viewId]) {
      delete this.states[viewId];
      this.emit();
    }
  }

  getStatesSnapshot(): Record<string, ViewResourceState> {
    return { ...this.states };
  }

  getTotalActiveJobs(): number {
    let total = 0;
    for (const key of Object.keys(this.states)) {
      total += this.states[key]?.activeJobs || 0;
    }
    return total;
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit(): void {
    this.listeners.forEach((fn) => {
      try {
        fn();
      } catch {}
    });
  }
}

export const resourceFocusStore = new ResourceFocusStore();

export function reportViewResourceState(
  viewId: string,
  patch: { activeJobs?: number; hasLoadedWork?: boolean }
): void {
  resourceFocusStore.reportViewState(viewId, patch);
}

/**
 * Hook for React feature components so they automatically report whether they
 * have an active background export/download (`activeJobs > 0`) or loaded user files (`hasLoadedWork`).
 */
export function useViewResourceFocus(
  viewId: string,
  activeJobs: number,
  hasLoadedWork: boolean
): void {
  const viewIdRef = useRef(viewId);
  viewIdRef.current = viewId;

  useEffect(() => {
    reportViewResourceState(viewId, { activeJobs, hasLoadedWork });
  }, [viewId, activeJobs, hasLoadedWork]);

  useEffect(() => {
    return () => {
      reportViewResourceState(viewIdRef.current, { activeJobs: 0, hasLoadedWork: false });
    };
  }, []);
}

/**
 * Pauses HTML5 <video> and <audio> elements inside inactive sections (unless bg-export-alive)
 * so offscreen tabs spend 0% media decode CPU/GPU.
 */
export function pauseInactiveMediaElements(): void {
  if (typeof document === 'undefined') return;
  const inactiveViews = document.querySelectorAll('.view:not(.on):not(.bg-export-alive)');
  inactiveViews.forEach((section) => {
    const mediaEls = section.querySelectorAll('video, audio');
    mediaEls.forEach((el) => {
      const m = el as HTMLMediaElement;
      if (!m.paused) {
        try {
          m.dataset.mtPausedByFocus = '1';
          m.pause();
        } catch {}
      }
    });
  });
}

/**
 * Sends focus/active notifications to any mounted standalone iframe portals.
 */
export function notifyPortalIframesFocus(activeViewId: string, bgExportActive = false): void {
  if (typeof document === 'undefined') return;
  const portalFrames: Array<{ elementId: string; viewId: string }> = [
    { elementId: 'svgaStudioProPortalFrame', viewId: 'svga-studio-pro' },
    { elementId: 'svgaGeniusPortalFrame', viewId: 'genius' },
    { elementId: 'smartAssetCutterPortalFrame', viewId: 'smart-asset-cutter' },
    { elementId: 'giftsStudioFrame', viewId: 'gifts' },
  ];

  for (const { elementId, viewId } of portalFrames) {
    const frame = document.getElementById(elementId) as HTMLIFrameElement | null;
    if (!frame?.contentWindow) continue;
    const isViewActive = activeViewId === viewId || (viewId === 'gifts' && bgExportActive);
    try {
      frame.contentWindow.postMessage(
        {
          type: 'MOTIONTOOLS_VIEW_ACTIVE',
          viewId,
          active: isViewActive,
        },
        '*'
      );
    } catch {}
  }
}

export interface DesktopFocusPayload {
  featureId: string;
  activeJobs: number;
  evictedCount: number;
}

/**
 * Notifies the Windows Desktop (Electron) runtime to prioritize the active feature
 * and trim Chromium RAM caches after evicting idle tabs.
 */
export function notifyDesktopFeatureFocus(payload: DesktopFocusPayload): void {
  if (typeof window === 'undefined') return;
  const bridge = (window as unknown as {
    __DESKTOP_APP__?: {
      isElectron?: boolean;
      focusFeature?: (p: DesktopFocusPayload) => Promise<unknown>;
      trimMemoryCache?: () => void;
    };
  }).__DESKTOP_APP__;

  if (!bridge?.isElectron) return;
  try {
    if (payload.evictedCount > 0 && typeof bridge.trimMemoryCache === 'function') {
      bridge.trimMemoryCache();
    }
  } catch {}
  try {
    if (typeof bridge.focusFeature === 'function') {
      void bridge.focusFeature(payload).catch(() => {});
    }
  } catch {}
}
