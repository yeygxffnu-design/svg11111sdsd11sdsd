import React, { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import JSZip from 'jszip';
import {
  AgentConnectionState,
  AgentStatusResponse,
  AuthorizedFolderEntry,
  LocalDesktopAgentClient,
  LocalGiftSearchResult,
  ReferenceQueryPayload,
  VideoSceneSample,
  decodeSvgaRawBytesToMovie,
  detectUnboxedVapMetaFromSource,
  extractReferenceVisualFeatures,
  filterRequiredGiftMatches,
  generateWindowsBatchInstaller,
  generateWindowsPowerShellAgentScript,
  getSavedAgentToken,
  isAnimatedGiftFormat,
  matchesGiftFormatFilter,
  saveAgentToken,
  summarizeBatchMatchResults,
} from '../utils/aiGiftFinderEngine';
import {
  BrowserAuthorizedFolder,
  BrowserLocalGiftEntry,
  FEATURE_INDEX_VERSION,
  GiftFinderCacheStats,
  IMPORT_FORMAT_GROUPS,
  MultiRefSearchQuerySpec,
  buildAcceptAttributeForFormats,
  clearAllBrowserLocalIndex,
  clearGiftFinderCacheOnly,
  collectEntriesFromDirectoryHandle,
  collectFilesFromDataTransfer,
  expandCollectionExtsForFormats,
  expandImportFormatKeysToExts,
  expandZipArchivesIntoEntries,
  filterEntriesForSelectedFormats,
  getGiftFinderCacheStats,
  isVisualIndexableExtension,
  loadBrowserLocalIndexState,
  onGiftFinderCacheCleared,
  persistSingleFileBlobToDb,
  persistSmallLibraryBlobsInBackground,
  probeVideoContainerKindFromFile,
  registerFileListInstantly,
  registerFilesInstantly,
  removeBrowserFolderFromDb,
  resolveBrowserLocalFile,
  saveInitialLinkedItemsInChunks,
  saveStoredDirectoryHandle,
  scanVisualFeaturesInParallel,
  searchBrowserLocalItems,
  searchBrowserLocalItemsAsync,
  searchBrowserLocalItemsMultiRefAsync,
  verifyCandidatesWithLiveFileOpen,
} from '../utils/browserLocalGiftIndex';
import { readMeta, SvgaMovie } from '../utils/codecs';
import { decodePagWithLibpagFallback } from '../utils/pagEngine';
import { decodeUniversalFileToSvgaMovie } from '../utils/svgaUniversalFormats';
import { useViewResourceFocus } from '../utils/resourceFocusManager';

interface AiGiftFinderStudioProps {
  isAr: boolean;
  active?: boolean;
}

type EnrichedSearchResult = LocalGiftSearchResult & {
  source: 'browser' | 'agent';
  matchedRefName?: string;
  matchedRefPreview?: string;
};

interface MatchedReferencePair {
  refPayload: ReferenceQueryPayload;
  match: EnrichedSearchResult | null;
}

function getRefUniqueKey(rp: ReferenceQueryPayload, idx?: number): string {
  return rp.refId || (typeof idx === 'number' ? `${rp.fileName}::${idx}` : rp.fileName);
}

function browserEntryToEnrichedResult(entry: BrowserLocalGiftEntry): EnrichedSearchResult {
  return {
    id: entry.id,
    name: entry.name,
    path: entry.path || entry.relativePath || entry.name,
    folder: entry.folder || '',
    format: entry.format,
    sizeBytes: entry.sizeBytes,
    modifiedAt: entry.modifiedAt,
    width: entry.width,
    height: entry.height,
    thumbnailDataUrl: entry.thumbnailDataUrl || '',
    score: 0,
    isExactMatch: false,
    source: 'browser',
    matchBreakdown: {
      visualHashScore: 0,
      spatialColorScore: 0,
      histogramScore: 0,
      aspectScore: 0,
      textScore: 0,
    },
  };
}

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function downloadTextFile(filename: string, content: string, mime = 'text/plain;charset=utf-8') {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export const AiGiftFinderStudio: React.FC<AiGiftFinderStudioProps> = ({ isAr, active = true }) => {
  // Persisted Local Gift Library in Browser IndexedDB (instant zero-copy registration + cached visual hashes)
  const [browserFolders, setBrowserFolders] = useState<BrowserAuthorizedFolder[]>([]);
  const [browserItems, setBrowserItems] = useState<BrowserLocalGiftEntry[]>([]);
  const [indexingProgress, setIndexingProgress] = useState<{
    done: number;
    total: number;
    fileName: string;
  } | null>(null);
  const [folderDiscoveryProgress, setFolderDiscoveryProgress] = useState<{
    scanned: number;
    matched: number;
  } | null>(null);
  const [selectedImportFormats, setSelectedImportFormats] = useState<string[]>([]);
  const [folderStatusMsg, setFolderStatusMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [isLibraryDragOver, setIsLibraryDragOver] = useState(false);

  const stopVisualScanRef = useRef(false);
  const activeScanRunIdRef = useRef(0);
  const searchRunIdRef = useRef(0);
  const isScanningVisualRef = useRef(false);
  const selectedImportFormatsRef = useRef<string[]>([]);
  const startBackgroundVisualScanRef = useRef<
    ((itemsPool: BrowserLocalGiftEntry[], foldersPool: BrowserAuthorizedFolder[], forceIncludeAll?: boolean) => Promise<void>) | null
  >(null);

  // Optional Windows Desktop Agent state (for Explorer reveal + background disk index)
  const [agentDrawerOpen, setAgentDrawerOpen] = useState(false);
  const [connState, setConnState] = useState<AgentConnectionState>('disconnected');
  const [agentStatus, setAgentStatus] = useState<AgentStatusResponse | null>(null);
  const [token, setToken] = useState<string>(() => getSavedAgentToken());
  const [pairingInput, setPairingInput] = useState('');
  const [pairingBusy, setPairingBusy] = useState(false);
  const [pairingError, setPairingError] = useState('');
  const [agentFolders, setAgentFolders] = useState<AuthorizedFolderEntry[]>([]);
  const [manualFolderInput, setManualFolderInput] = useState('');
  const [agentFolderBusy, setAgentFolderBusy] = useState(false);

  // Multi-file Reference Queue (supports uploading 1 video scanned end-to-end OR multiple images/videos at once!)
  const [refPayloads, setRefPayloads] = useState<ReferenceQueryPayload[]>([]);
  const [selectedRefIndex, setSelectedRefIndex] = useState<number | 'ALL'>('ALL');
  const [refExtractProgress, setRefExtractProgress] = useState<{
    done: number;
    total: number;
    currentName: string;
    isVideoScan: boolean;
  } | null>(null);
  const [textQuery, setTextQuery] = useState('');
  const [formatFilter, setFormatFilter] = useState('ALL');
  const [strictRequiredOnly, setStrictRequiredOnly] = useState(true);
  const [isRefDragOver, setIsRefDragOver] = useState(false);
  const [showAllRefChips, setShowAllRefChips] = useState(false);
  const [visiblePairsLimit, setVisiblePairsLimit] = useState(24);
  const [visibleResultsLimit, setVisibleResultsLimit] = useState(36);
  const [visibleRemainingLimit, setVisibleRemainingLimit] = useState(24);
  const [pairStatusFilter, setPairStatusFilter] = useState<'ALL' | 'MATCHED' | 'UNMATCHED'>('ALL');
  const [remainingFilterText, setRemainingFilterText] = useState('');
  const [remainingFormatFilter, setRemainingFormatFilter] = useState('ALL');
  const [showAllUploadedInBottom, setShowAllUploadedInBottom] = useState(false);
  const [deselectedGiftIds, setDeselectedGiftIds] = useState<Set<string>>(() => new Set());
  const [manualSelectedGiftIds, setManualSelectedGiftIds] = useState<Set<string>>(() => new Set());
  const [refVideoUrls, setRefVideoUrls] = useState<Record<string, string>>({});
  const refVideoUrlsRef = useRef<Record<string, string>>({});
  const refVideoElRef = useRef<HTMLVideoElement | null>(null);

  const [previewModal, setPreviewModal] = useState<{
    item: EnrichedSearchResult;
    file: File;
    url: string;
    vapMeta: ReturnType<typeof readMeta>;
    movie?: SvgaMovie | null;
    comparisonRef?: {
      name: string;
      fileType: ReferenceQueryPayload['fileType'];
      previewDataUrl: string;
      videoUrl?: string;
      refTimestampSec?: number;
      libTimestampSec?: number;
      libFrameDataUrl?: string;
    };
  } | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);

  const [searchBusy, setSearchBusy] = useState(false);
  const [searchProgress, setSearchProgress] = useState<{ done: number; total: number } | null>(null);
  const [matchedPairs, setMatchedPairs] = useState<MatchedReferencePair[]>([]);
  const [searchResults, setSearchResults] = useState<EnrichedSearchResult[]>([]);
  const [searchMeta, setSearchMeta] = useState<{ searchedCount: number; durationMs: number } | null>(
    null
  );
  const [searchError, setSearchError] = useState('');
  const [actionMsg, setActionMsg] = useState('');

  // Dedicated, completely isolated Gift Finder cache stats & clear feedback
  const [giftFinderCacheStats, setGiftFinderCacheStats] = useState<GiftFinderCacheStats | null>(null);
  const [giftFinderCacheBusy, setGiftFinderCacheBusy] = useState(false);
  const [giftFinderCacheMsg, setGiftFinderCacheMsg] = useState('');

  const activeRefPayloadsRef = useRef<ReferenceQueryPayload[]>([]);
  const activeSelectedRefIndexRef = useRef<number | 'ALL'>('ALL');
  const activeTextQueryRef = useRef<string>('');
  const activeFormatFilterRef = useRef<string>('ALL');
  const activeStrictOnlyRef = useRef<boolean>(true);
  const tokenRef = useRef<string>(token);
  const lastSearchProgressEmitRef = useRef(0);
  const lastIndexProgressEmitRef = useRef(0);

  useEffect(() => {
    activeRefPayloadsRef.current = refPayloads;
  }, [refPayloads]);
  useEffect(() => {
    activeSelectedRefIndexRef.current = selectedRefIndex;
  }, [selectedRefIndex]);
  useEffect(() => {
    activeTextQueryRef.current = textQuery;
  }, [textQuery]);
  useEffect(() => {
    activeFormatFilterRef.current = formatFilter;
  }, [formatFilter]);
  useEffect(() => {
    activeStrictOnlyRef.current = strictRequiredOnly;
  }, [strictRequiredOnly]);
  useEffect(() => {
    tokenRef.current = token;
  }, [token]);
  useEffect(() => {
    selectedImportFormatsRef.current = selectedImportFormats;
  }, [selectedImportFormats]);
  useEffect(() => {
    refVideoUrlsRef.current = refVideoUrls;
  }, [refVideoUrls]);
  useEffect(() => {
    return () => {
      Object.values(refVideoUrlsRef.current).forEach((u) => {
        try {
          URL.revokeObjectURL(u);
        } catch {}
      });
    };
  }, []);

  const activeFinderJobs =
    (indexingProgress ? 1 : 0) +
    (folderDiscoveryProgress ? 1 : 0) +
    (refExtractProgress ? 1 : 0) +
    (searchBusy ? 1 : 0);
  const hasFinderLoadedWork =
    browserItems.length > 0 ||
    refPayloads.length > 0 ||
    searchResults.length > 0 ||
    matchedPairs.length > 0;
  useViewResourceFocus('gift-finder', activeFinderJobs, hasFinderLoadedWork);

  useEffect(() => {
    if (!active && refVideoElRef.current && !refVideoElRef.current.paused) {
      try {
        refVideoElRef.current.pause();
      } catch {}
    }
  }, [active]);

  const refreshGiftFinderCacheStats = useCallback(async () => {
    const stats = await getGiftFinderCacheStats();
    setGiftFinderCacheStats(stats);
  }, []);

  const totalIndexedCount =
    browserItems.length + (connState === 'connected' ? agentStatus?.indexedCount ?? 0 : 0);
  const hasAnyIndex = browserItems.length > 0 || connState === 'connected';

  // Defer saved local browser index boot load by 60ms so tab navigation renders smoothly first
  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(() => {
      loadBrowserLocalIndexState().then(({ folders, items }) => {
        if (!active) return;
        setBrowserFolders(folders);
        setBrowserItems(items);
        void refreshGiftFinderCacheStats();
      });
    }, 60);
    const unsubClear = onGiftFinderCacheCleared(() => {
      if (active) {
        void refreshGiftFinderCacheStats();
      }
    });
    return () => {
      active = false;
      window.clearTimeout(timer);
      unsubClear();
    };
  }, [refreshGiftFinderCacheStats]);

  // Probe optional local Windows Desktop Agent quietly
  const refreshAgentState = useCallback(async (overrideToken?: string) => {
    const activeToken = overrideToken ?? getSavedAgentToken();
    const status = await LocalDesktopAgentClient.checkStatus(activeToken);
    if (!status) {
      setAgentStatus(null);
      setConnState('disconnected');
      setAgentFolders([]);
      return;
    }
    setAgentStatus(status);
    if (!status.paired) {
      setConnState('needs_pairing');
      setAgentFolders([]);
      return;
    }
    setConnState('connected');
    try {
      const folderList = await LocalDesktopAgentClient.getFolders(activeToken);
      setAgentFolders(folderList);
    } catch {}
  }, []);

  useEffect(() => {
    refreshAgentState();
  }, [refreshAgentState]);

  const searchSingleReference = useCallback(
    async (
      refItem: ReferenceQueryPayload | null,
      queryTextToUse: string,
      fmtToUse: string,
      activeBrowserItems: BrowserLocalGiftEntry[],
      canSearchAgent: boolean,
      strictMode = true,
      sceneOverride?: VideoSceneSample,
      resultLimit = 60,
      searchedCountOverride?: number
    ): Promise<{ results: EnrichedSearchResult[]; searchedCount: number; durationMs: number }> => {
      const merged: EnrichedSearchResult[] = [];
      let searchedCount = 0;
      let durationMs = 1;
      const framesToSearch = sceneOverride ? sceneOverride.frames : refItem?.frames || [];
      const hasVisual = framesToSearch.length > 0;
      const minThreshold = strictMode ? (hasVisual ? 80 : 45) : 0;
      const preferOriginal = fmtToUse === 'ALL' || fmtToUse === 'GIFT_ONLY';

      if (activeBrowserItems.length > 0) {
        const bRes = await searchBrowserLocalItemsAsync(framesToSearch, activeBrowserItems, {
          textQuery: queryTextToUse.trim() || refItem?.textQuery || '',
          formatFilter: fmtToUse,
          limit: resultLimit,
          minScore: minThreshold,
          preferOriginalGiftFormats: preferOriginal,
        });
        searchedCount += searchedCountOverride ?? bRes.searchedCount;
        durationMs = Math.max(durationMs, bRes.durationMs);
        for (const r of bRes.results) {
          merged.push({
            ...r,
            matchedTimestampSec: sceneOverride?.timestampSec ?? r.matchedTimestampSec,
            source: 'browser',
            matchedRefName: refItem?.fileName,
            matchedRefPreview: sceneOverride?.previewDataUrl || refItem?.previewDataUrl,
          });
        }
      }

      if (canSearchAgent) {
        const aRes = await LocalDesktopAgentClient.search(token, {
          queryFrames: framesToSearch,
          textQuery: queryTextToUse.trim() || refItem?.textQuery || '',
          formatFilter: fmtToUse === 'GIFT_ONLY' ? 'ALL' : fmtToUse,
          limit: Math.max(40, resultLimit),
        });
        searchedCount += aRes.searchedCount;
        durationMs = Math.max(durationMs, aRes.durationMs);
        const seenNames = new Set(merged.map((x) => `${x.name}::${x.sizeBytes}`));
        for (const r of aRes.results || []) {
          if (r.score < minThreshold) continue;
          if (fmtToUse === 'GIFT_ONLY' && !isAnimatedGiftFormat(r.format)) continue;
          if (!seenNames.has(`${r.name}::${r.sizeBytes}`)) {
            merged.push({
              ...r,
              matchedTimestampSec: sceneOverride?.timestampSec ?? r.matchedTimestampSec,
              source: 'agent',
              matchedRefName: refItem?.fileName,
              matchedRefPreview: sceneOverride?.previewDataUrl || refItem?.previewDataUrl,
            });
          }
        }
      }

      const filtered = filterRequiredGiftMatches(merged, {
        strictOnly: strictMode,
        hasVisualQuery: hasVisual,
        preferOriginalGiftFormats: preferOriginal,
        limit: resultLimit,
      });
      return { results: filtered, searchedCount, durationMs };
    },
    [token]
  );

  const executeUnifiedSearch = useCallback(
    async (
      payloadsToUse: ReferenceQueryPayload[],
      refIdxFilter: number | 'ALL',
      queryTextToUse: string,
      fmtToUse: string,
      overrideBrowserItems?: BrowserLocalGiftEntry[],
      strictOverride?: boolean
    ) => {
      const activeBrowserItems = overrideBrowserItems ?? browserItems;
      const canSearchBrowser = activeBrowserItems.length > 0;
      const canSearchAgent = connState === 'connected' && Boolean(token);
      const strictMode = strictOverride ?? activeStrictOnlyRef.current;

      if (!canSearchBrowser && !canSearchAgent) {
        return;
      }
      if (payloadsToUse.length === 0 && !queryTextToUse.trim()) {
        searchRunIdRef.current++;
        setMatchedPairs([]);
        setSearchResults([]);
        setSearchMeta(null);
        return;
      }

      const mySearchRunId = ++searchRunIdRef.current;
      setSearchBusy(true);
      setSearchProgress(null);
      setSearchError('');
      setVisiblePairsLimit(24);
      setVisibleResultsLimit(36);
      setVisibleRemainingLimit(24);
      setDeselectedGiftIds(new Set());
      try {
        if (payloadsToUse.length > 0) {
          activeRefPayloadsRef.current = payloadsToUse;
          activeSelectedRefIndexRef.current = refIdxFilter;
        }
        const preferOriginal = fmtToUse === 'ALL' || fmtToUse === 'GIFT_ONLY';
        if (payloadsToUse.length === 0) {
          const single = await searchSingleReference(
            null,
            queryTextToUse,
            fmtToUse,
            activeBrowserItems,
            canSearchAgent,
            strictMode,
            undefined,
            60
          );
          if (searchRunIdRef.current !== mySearchRunId) return;
          setMatchedPairs([]);
          setSearchResults(single.results.slice(0, 60));
          setSearchMeta({ searchedCount: single.searchedCount, durationMs: single.durationMs });
          return;
        }

        const activeList =
          refIdxFilter === 'ALL'
            ? payloadsToUse
            : payloadsToUse[refIdxFilter]
              ? [payloadsToUse[refIdxFilter]]
              : payloadsToUse;

        const dynamicLimit = Math.max(120, activeList.length * 6);
        const hasManualText = Boolean(queryTextToUse.trim());
        const anyVisualRef = activeList.some((r) => r.frames.length > 0);
        const allVisualOnly =
          anyVisualRef &&
          !hasManualText &&
          strictMode &&
          activeList.every((r) => r.frames.length > 0 && !r.textQuery);
        const visualReadyItems =
          allVisualOnly && activeBrowserItems.length > 500
            ? activeBrowserItems.filter((it) => it.frames && it.frames.length > 0)
            : activeBrowserItems;

        const nextPairs: MatchedReferencePair[] = [];
        const bestResultByItemId = new Map<string, EnrichedSearchResult>();
        let totalSearched = activeBrowserItems.length;
        let maxDuration = 1;

        // Build flat list of ALL reference queries + ALL video scene queries for a single-pass sweep!
        const multiQueries: MultiRefSearchQuerySpec[] = [];
        const refQueryIds: Array<{
          refItem: ReferenceQueryPayload;
          mainQueryId: string;
          sceneQueries: Array<{ queryId: string; sc: VideoSceneSample }>;
        }> = [];

        for (let rIdx = 0; rIdx < activeList.length; rIdx++) {
          const refItem = activeList[rIdx];
          const refKey = getRefUniqueKey(refItem, rIdx);
          const manualOrRefText = queryTextToUse.trim() || refItem.textQuery || '';
          const mainQueryId = `main::${rIdx}`;
          multiQueries.push({
            queryId: mainQueryId,
            refKey,
            refName: refItem.fileName,
            previewDataUrl: refItem.previewDataUrl,
            frames: refItem.frames || [],
            textQuery: manualOrRefText,
          });
          const sceneQueries: Array<{ queryId: string; sc: VideoSceneSample }> = [];
          if (refItem.fileType === 'video' && refItem.videoScenes && refItem.videoScenes.length > 1) {
            for (let sIdx = 0; sIdx < refItem.videoScenes.length; sIdx++) {
              const sc = refItem.videoScenes[sIdx];
              const qid = `sc::${rIdx}::${sIdx}`;
              sceneQueries.push({ queryId: qid, sc });
              multiQueries.push({
                queryId: qid,
                refKey,
                refName: refItem.fileName,
                previewDataUrl: sc.previewDataUrl || refItem.previewDataUrl,
                frames: sc.frames || [],
                textQuery: manualOrRefText,
                timestampSec: sc.timestampSec,
              });
            }
          }
          refQueryIds.push({ refItem, mainQueryId, sceneQueries });
        }

        let browserHitsByQueryId = new Map<string, EnrichedSearchResult>();
        if (canSearchBrowser && multiQueries.length > 0) {
          const batchMinScore = strictMode ? (allVisualOnly ? 52 : 38) : 0;
          const bBatch = await searchBrowserLocalItemsMultiRefAsync(multiQueries, visualReadyItems, {
            formatFilter: fmtToUse,
            limit: Math.max(120, dynamicLimit),
            minScore: batchMinScore,
            preferOriginalGiftFormats: preferOriginal,
            topPerQueryLimit: 10,
            onProgress:
              visualReadyItems.length > 1000
                ? (done, total) => {
                    const now = performance.now();
                    if (
                      searchRunIdRef.current === mySearchRunId &&
                      (done === total || now - lastSearchProgressEmitRef.current >= 180)
                    ) {
                      lastSearchProgressEmitRef.current = now;
                      setSearchProgress({ done, total });
                    }
                  }
                : undefined,
          });
          if (searchRunIdRef.current !== mySearchRunId) return;
          // Stage 2: Open candidate files directly and scrub full timeline with 48x48 alpha/foreground contour + luminance + chroma verification
          const verified = await verifyCandidatesWithLiveFileOpen(multiQueries, bBatch, {
            strictOnly: strictMode,
            preferOriginalGiftFormats: preferOriginal,
            formatFilter: fmtToUse,
            maxFilesToOpen: Math.min(Math.max(36, activeList.length * 5), 160),
            resultLimit: dynamicLimit,
            onProgress: (done, total) => {
              const now = performance.now();
              if (
                searchRunIdRef.current === mySearchRunId &&
                (done === total || now - lastSearchProgressEmitRef.current >= 180)
              ) {
                lastSearchProgressEmitRef.current = now;
                setSearchProgress({ done, total });
              }
            },
          });
          if (searchRunIdRef.current !== mySearchRunId) return;
          totalSearched = Math.max(totalSearched, activeBrowserItems.length);
          maxDuration = Math.max(maxDuration, bBatch.durationMs);
          for (const [qid, hit] of verified.hitsByQueryId.entries()) {
            const enriched: EnrichedSearchResult = {
              ...hit,
              source: 'browser',
              matchedRefName: hit.matchedRefName,
              matchedRefPreview: hit.matchedRefPreview,
            };
            browserHitsByQueryId.set(qid, enriched);
          }
          for (const r of verified.results) {
            const key = `browser::${r.id}`;
            const enriched: EnrichedSearchResult = {
              ...r,
              source: 'browser',
              matchedRefName: r.matchedRefName,
              matchedRefPreview: r.matchedRefPreview,
            };
            const prev = bestResultByItemId.get(key);
            if (!prev || enriched.score > prev.score) {
              bestResultByItemId.set(key, enriched);
            }
          }
        }

        // Optional Windows Desktop Agent search path
        for (let rIdx = 0; rIdx < refQueryIds.length; rIdx++) {
          const { refItem, mainQueryId, sceneQueries } = refQueryIds[rIdx];
          let mainHit = browserHitsByQueryId.get(mainQueryId) || null;
          if (canSearchAgent) {
            const agentMain = await searchSingleReference(
              refItem,
              queryTextToUse,
              fmtToUse,
              [],
              true,
              strictMode,
              undefined,
              24,
              0
            );
            totalSearched = Math.max(totalSearched, activeBrowserItems.length + agentMain.searchedCount);
            maxDuration = Math.max(maxDuration, agentMain.durationMs);
            for (const candidate of agentMain.results) {
              const key = `${candidate.source}::${candidate.id}`;
              const prev = bestResultByItemId.get(key);
              if (!prev || candidate.score > prev.score) {
                bestResultByItemId.set(key, candidate);
              }
            }
            if (!mainHit && agentMain.results[0]) {
              mainHit = agentMain.results[0];
            } else if (mainHit && agentMain.results[0] && agentMain.results[0].score > mainHit.score) {
              mainHit = agentMain.results[0];
            }
          }

          if (sceneQueries.length > 0) {
            const rawSceneHits: Array<{ sc: VideoSceneSample; match: EnrichedSearchResult }> = [];
            for (const { queryId, sc } of sceneQueries) {
              let scHit = browserHitsByQueryId.get(queryId) || null;
              if (canSearchAgent) {
                const scAgent = await searchSingleReference(
                  refItem,
                  queryTextToUse,
                  fmtToUse,
                  [],
                  true,
                  strictMode,
                  sc,
                  8,
                  0
                );
                if (scAgent.results[0] && (!scHit || scAgent.results[0].score > scHit.score)) {
                  scHit = scAgent.results[0];
                }
              }
              if (scHit && scHit.score >= (strictMode ? 84 : 55)) {
                rawSceneHits.push({ sc, match: scHit });
              }
            }
            const maxSceneScore = rawSceneHits.reduce((m, h) => Math.max(m, h.match.score), 0);
            const sceneFloor = strictMode && maxSceneScore >= 94 ? 88 : 0;
            const seenSceneFiles = new Set<string>();
            for (const { sc, match: topSc } of rawSceneHits) {
              if (topSc.score < sceneFloor) continue;
              const cKey = `${topSc.source}::${topSc.id}`;
              const prev = bestResultByItemId.get(cKey);
              if (!prev || topSc.score > prev.score) {
                bestResultByItemId.set(cKey, topSc);
              }
              if (!seenSceneFiles.has(cKey)) {
                seenSceneFiles.add(cKey);
                nextPairs.push({
                  refPayload: {
                    ...refItem,
                    previewDataUrl: sc.previewDataUrl || refItem.previewDataUrl,
                  },
                  match: topSc,
                });
              }
            }
            if (seenSceneFiles.size === 0 && mainHit) {
              nextPairs.push({ refPayload: refItem, match: mainHit });
            }
          } else {
            nextPairs.push({ refPayload: refItem, match: mainHit });
          }
        }

        if (searchRunIdRef.current !== mySearchRunId) return;
        const combinedList = filterRequiredGiftMatches(Array.from(bestResultByItemId.values()), {
          strictOnly: strictMode,
          hasVisualQuery: anyVisualRef,
          preferOriginalGiftFormats: preferOriginal,
          minScore: strictMode ? (anyVisualRef ? 84 : 45) : 0,
          limit: dynamicLimit,
        });

        setMatchedPairs(nextPairs);
        setSearchResults(combinedList);
        setSearchMeta({ searchedCount: totalSearched, durationMs: maxDuration });

        // Persist matched original gift blobs cleanly in background without delaying search UI
        let persisted = 0;
        for (const pair of nextPairs) {
          if (persisted >= 150) break;
          if (pair.match && pair.match.source === 'browser') {
            persisted++;
            resolveBrowserLocalFile(pair.match.id).then((matchedFile) => {
              if (matchedFile) {
                void persistSingleFileBlobToDb(pair.match!.id, matchedFile).then(() => {
                  void refreshGiftFinderCacheStats();
                });
              }
            });
          }
        }

        // Start gentle background visual scanning ONLY AFTER immediate search settles, so live search never lags
        if (payloadsToUse.length > 0 && canSearchBrowser && !isScanningVisualRef.current) {
          const hasUnscanned = activeBrowserItems.some(
            (it) => !it.visualReady && (!it.frames || it.frames.length === 0)
          );
          if (hasUnscanned) {
            window.setTimeout(() => {
              if (searchRunIdRef.current === mySearchRunId && !isScanningVisualRef.current) {
                void startBackgroundVisualScanRef.current?.(activeBrowserItems, browserFolders);
              }
            }, 80);
          }
        }
      } catch (err: any) {
        if (searchRunIdRef.current === mySearchRunId) {
          setSearchError(err?.message || (isAr ? 'تعذر إتمام البحث المحلي' : 'Local search failed'));
        }
      } finally {
        if (searchRunIdRef.current === mySearchRunId) {
          setSearchBusy(false);
          setSearchProgress(null);
        }
      }
    },
    [browserFolders, browserItems, connState, token, isAr, searchSingleReference, refreshGiftFinderCacheStats]
  );

  const isMergingBatchRef = useRef(false);
  const queuedMergeBatchesRef = useRef<{
    items: BrowserLocalGiftEntry[];
    totalCount: number;
  } | null>(null);

  // Fast single-pass time-sliced O(batchSize) incremental matcher used during background parallel scanning
  const mergeIncrementalBatchMatches = useCallback(
    async (
      updatedBatch: BrowserLocalGiftEntry[],
      totalItemsCount: number
    ) => {
      if (isMergingBatchRef.current) {
        const q = queuedMergeBatchesRef.current;
        if (q) {
          for (let i = 0; i < updatedBatch.length; i++) q.items.push(updatedBatch[i]);
          q.totalCount = totalItemsCount;
        } else {
          queuedMergeBatchesRef.current = {
            items: [...updatedBatch],
            totalCount: totalItemsCount,
          };
        }
        return;
      }

      isMergingBatchRef.current = true;
      let currentBatch = updatedBatch;
      let currentTotalCount = totalItemsCount;

      try {
        while (currentBatch.length > 0) {
          const payloadsToUse = activeRefPayloadsRef.current;
          const queryTextToUse = activeTextQueryRef.current;
          const fmtToUse = activeFormatFilterRef.current;
          const strictMode = activeStrictOnlyRef.current;
          if (payloadsToUse.length === 0 && !queryTextToUse.trim()) break;

          const activeList =
            activeSelectedRefIndexRef.current === 'ALL'
              ? payloadsToUse
              : payloadsToUse[activeSelectedRefIndexRef.current]
                ? [payloadsToUse[activeSelectedRefIndexRef.current]]
                : payloadsToUse;

          const preferOriginal = fmtToUse === 'ALL' || fmtToUse === 'GIFT_ONLY';
          const dynamicLimit = Math.max(120, activeList.length * 6);
          const batchHits: EnrichedSearchResult[] = [];
          const bestHitByRefKey = new Map<string, EnrichedSearchResult>();

          if (activeList.length === 0) {
            const res = searchBrowserLocalItems([], currentBatch, {
              textQuery: queryTextToUse,
              formatFilter: fmtToUse,
              minScore: strictMode ? 45 : 0,
              limit: 32,
              preferOriginalGiftFormats: preferOriginal,
            });
            for (const r of res.results) {
              batchHits.push({ ...r, source: 'browser' });
            }
          } else {
            const multiQueries: MultiRefSearchQuerySpec[] = [];
            for (let rIdx = 0; rIdx < activeList.length; rIdx++) {
              const refItem = activeList[rIdx];
              const refKey = getRefUniqueKey(refItem, rIdx);
              const txt = queryTextToUse.trim() || refItem.textQuery || '';
              multiQueries.push({
                queryId: `main::${rIdx}`,
                refKey,
                refName: refItem.fileName,
                previewDataUrl: refItem.previewDataUrl,
                frames: refItem.frames || [],
                textQuery: txt,
              });
              if (refItem.fileType === 'video' && refItem.videoScenes && refItem.videoScenes.length > 1) {
                for (let sIdx = 0; sIdx < refItem.videoScenes.length; sIdx++) {
                  const sc = refItem.videoScenes[sIdx];
                  multiQueries.push({
                    queryId: `sc::${rIdx}::${sIdx}`,
                    refKey,
                    refName: refItem.fileName,
                    previewDataUrl: sc.previewDataUrl || refItem.previewDataUrl,
                    frames: sc.frames || [],
                    textQuery: txt,
                    timestampSec: sc.timestampSec,
                  });
                }
              }
            }
            const hasManualText = Boolean(queryTextToUse.trim());
            const allVisOnly =
              !hasManualText && strictMode && activeList.every((r) => r.frames.length > 0 && !r.textQuery);
            const pool = allVisOnly
              ? currentBatch.filter((it) => it.frames && it.frames.length > 0)
              : currentBatch;
            if (pool.length > 0 && multiQueries.length > 0) {
              // Fast Stage-1 visual/metadata scoring only during background batch indexing;
              // Stage-2 deep live file opening runs cleanly once scanning completes.
              const bBatch = await searchBrowserLocalItemsMultiRefAsync(multiQueries, pool, {
                formatFilter: fmtToUse,
                minScore: strictMode ? (allVisOnly ? 52 : 38) : 0,
                limit: Math.max(64, dynamicLimit),
                preferOriginalGiftFormats: preferOriginal,
                topPerQueryLimit: 4,
              });
              for (const r of bBatch.results) {
                batchHits.push({
                  ...r,
                  source: 'browser',
                  matchedRefName: r.matchedRefName,
                  matchedRefPreview: r.matchedRefPreview,
                });
              }
              for (const hit of bBatch.hitsByQueryId.values()) {
                const enriched: EnrichedSearchResult = {
                  ...hit,
                  source: 'browser',
                  matchedRefName: hit.matchedRefName,
                  matchedRefPreview: hit.matchedRefPreview,
                };
                const prevBest = bestHitByRefKey.get(hit.matchedRefKey);
                if (!prevBest || enriched.score > prevBest.score) {
                  bestHitByRefKey.set(hit.matchedRefKey, enriched);
                }
              }
            }
          }

          if (batchHits.length > 0) {
            const hasVis = activeList.some((r) => r.frames.length > 0);
            setSearchResults((prev) =>
              filterRequiredGiftMatches([...prev, ...batchHits], {
                strictOnly: strictMode,
                hasVisualQuery: hasVis,
                preferOriginalGiftFormats: preferOriginal,
                minScore: strictMode ? (hasVis ? 84 : 45) : 0,
                limit: dynamicLimit,
              })
            );
            for (const hit of batchHits.slice(0, 24)) {
              if (hit.source === 'browser' && hit.score >= 85) {
                resolveBrowserLocalFile(hit.id).then((matchedFile) => {
                  if (matchedFile) {
                    persistSingleFileBlobToDb(hit.id, matchedFile);
                  }
                });
              }
            }
          }

          if (activeList.length > 0) {
            setMatchedPairs((prev) => {
              const nextMap = new Map<string, MatchedReferencePair>();
              prev.forEach((p, pIdx) => {
                nextMap.set(getRefUniqueKey(p.refPayload, pIdx), p);
              });
              for (let rIdx = 0; rIdx < activeList.length; rIdx++) {
                const refItem = activeList[rIdx];
                const rKey = getRefUniqueKey(refItem, rIdx);
                const newBest = bestHitByRefKey.get(rKey) || null;
                const existing = nextMap.get(rKey);
                if (!existing) {
                  nextMap.set(rKey, { refPayload: refItem, match: newBest });
                } else if (newBest) {
                  const filteredWinner = filterRequiredGiftMatches(
                    existing.match ? [existing.match, newBest] : [newBest],
                    {
                      strictOnly: strictMode,
                      hasVisualQuery: refItem.frames.length > 0,
                      preferOriginalGiftFormats: preferOriginal,
                      minScore: strictMode ? (refItem.frames.length > 0 ? 84 : 45) : 0,
                      limit: 1,
                    }
                  )[0];
                  if (filteredWinner) {
                    nextMap.set(rKey, { refPayload: refItem, match: filteredWinner });
                  }
                }
              }
              return Array.from(nextMap.values());
            });
          }

          setSearchMeta((prev) => ({
            searchedCount: currentTotalCount,
            durationMs: prev?.durationMs || 1,
          }));

          const nextQueued = queuedMergeBatchesRef.current;
          queuedMergeBatchesRef.current = null;
          if (!nextQueued || nextQueued.items.length === 0) break;
          currentBatch = nextQueued.items;
          currentTotalCount = nextQueued.totalCount;
        }
      } finally {
        isMergingBatchRef.current = false;
      }
    },
    []
  );

  // Re-run search automatically if selected reference tab, format filter, or strict filter changes
  useEffect(() => {
    if (
      (refPayloads.length > 0 || textQuery.trim()) &&
      (browserItems.length > 0 || connState === 'connected')
    ) {
      executeUnifiedSearch(refPayloads, selectedRefIndex, textQuery, formatFilter, undefined, strictRequiredOnly);
    }
  }, [formatFilter, selectedRefIndex, strictRequiredOnly]); // eslint-disable-line react-hooks/exhaustive-deps

  const toggleImportFormat = (formatKey: string) => {
    if (formatKey === 'ALL') {
      setSelectedImportFormats([]);
      return;
    }
    setSelectedImportFormats((prev) =>
      prev.includes(formatKey) ? prev.filter((k) => k !== formatKey) : [...prev, formatKey]
    );
  };

  const startBackgroundVisualScanIfNeeded = useCallback(
    async (
      itemsPool: BrowserLocalGiftEntry[],
      foldersPool: BrowserAuthorizedFolder[],
      forceIncludeAll = false
    ) => {
      if (isScanningVisualRef.current || itemsPool.length === 0) return;

      const activeFmt = activeFormatFilterRef.current.toUpperCase();
      const bucketExactFmt: BrowserLocalGiftEntry[] = [];
      const bucketAnimated: BrowserLocalGiftEntry[] = [];
      const bucketRest: BrowserLocalGiftEntry[] = [];

      for (let i = 0; i < itemsPool.length; i++) {
        const it = itemsPool[i];
        const upToDate = (it.featureVersion || 0) >= FEATURE_INDEX_VERSION;
        if (upToDate && (it.visualReady || (it.frames && it.frames.length > 0))) continue;
        const dotIdx = it.name.lastIndexOf('.');
        const extLow = dotIdx >= 0 ? it.name.slice(dotIdx + 1).toLowerCase() : '';
        if (!isVisualIndexableExtension(extLow)) continue;

        const fmt = (it.format || '').toUpperCase();
        const isPotentialVapContainer =
          (activeFmt === 'VAP' || activeFmt === 'YYEVA') && (fmt === 'MP4' || fmt === 'MOV' || fmt === 'M4V');
        if (
          !forceIncludeAll &&
          activeFmt !== 'ALL' &&
          !matchesGiftFormatFilter(fmt, activeFmt) &&
          !isPotentialVapContainer
        ) {
          continue;
        }

        if (activeFmt !== 'ALL' && activeFmt !== 'GIFT_ONLY' && matchesGiftFormatFilter(fmt, activeFmt)) {
          bucketExactFmt.push(it);
        } else if (fmt === 'SVGA' || fmt === 'PAG' || fmt === 'VAP' || fmt === 'YYEVA') {
          bucketAnimated.push(it);
        } else {
          bucketRest.push(it);
        }
      }

      const orderedScanQueue = [...bucketExactFmt, ...bucketAnimated, ...bucketRest];
      if (orderedScanQueue.length === 0) return;

      const primaryFolder = foldersPool[0] || {
        id: orderedScanQueue[0].folderId || 'saved_gift_files_library',
        name: isAr ? 'مكتبة الهدايا' : 'Gift Library',
        fileCount: itemsPool.length,
        indexedAt: new Date().toISOString(),
        hasPersistentHandle: false,
      };

      const runId = ++activeScanRunIdRef.current;
      stopVisualScanRef.current = false;
      isScanningVisualRef.current = true;
      lastIndexProgressEmitRef.current = 0;
      setIndexingProgress({
        done: 0,
        total: orderedScanQueue.length,
        fileName: orderedScanQueue[0].name,
      });

      try {
        await scanVisualFeaturesInParallel(primaryFolder, orderedScanQueue, {
          concurrency: 3,
          shouldStop: () => stopVisualScanRef.current || activeScanRunIdRef.current !== runId,
          onProgress: (done, total, fileName) => {
            if (activeScanRunIdRef.current === runId) {
              const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
              if (done === total || done === 0 || now - lastIndexProgressEmitRef.current >= 180) {
                lastIndexProgressEmitRef.current = now;
                setIndexingProgress({ done, total, fileName });
              }
            }
          },
          onBatchCompleted: async (updatedBatch) => {
            if (activeScanRunIdRef.current === runId) {
              await mergeIncrementalBatchMatches(updatedBatch, itemsPool.length);
            }
          },
        });
        if (!stopVisualScanRef.current && activeScanRunIdRef.current === runId) {
          void persistSmallLibraryBlobsInBackground(itemsPool, {
            shouldAbort: () => stopVisualScanRef.current || activeScanRunIdRef.current !== runId,
            onComplete: () => {
              void refreshGiftFinderCacheStats();
            },
          });
        }
      } finally {
        if (activeScanRunIdRef.current === runId) {
          isScanningVisualRef.current = false;
          setIndexingProgress(null);
          void refreshGiftFinderCacheStats();
        }
      }

      if (
        !stopVisualScanRef.current &&
        activeScanRunIdRef.current === runId &&
        (activeRefPayloadsRef.current.length > 0 || activeTextQueryRef.current.trim())
      ) {
        await executeUnifiedSearch(
          activeRefPayloadsRef.current,
          activeSelectedRefIndexRef.current,
          activeTextQueryRef.current,
          activeFormatFilterRef.current,
          itemsPool
        );
      }
    },
    [executeUnifiedSearch, isAr, mergeIncrementalBatchMatches, refreshGiftFinderCacheStats]
  );

  useEffect(() => {
    startBackgroundVisualScanRef.current = startBackgroundVisualScanIfNeeded;
  }, [startBackgroundVisualScanIfNeeded]);

  // INSTANT < 1s ZERO-COPY REGISTRATION + SELECTIVE VAP/YYEVA CONTAINER PROBING
  const ingestSelectedGiftEntries = async (
    source: Array<{ file: File; relativePath: string; fileHandle?: any; detectedFormat?: string }> | FileList,
    collectionLabel?: string,
    isDirectMultiFilesFlag?: boolean,
    dirHandle?: any
  ) => {
    const isFileList = !Array.isArray(source);
    const totalRaw = source?.length || 0;
    if (totalRaw === 0) return;

    setFolderStatusMsg(null);
    setSearchError('');
    stopVisualScanRef.current = true;
    activeScanRunIdRef.current++;
    isScanningVisualRef.current = false;
    setIndexingProgress(null);

    const t0 = performance.now();
    const firstItem = source[0];
    const firstFile = isFileList ? (firstItem as File) : (firstItem as { file: File }).file;
    const firstRel = isFileList
      ? isDirectMultiFilesFlag
        ? `SelectedGifts/${firstFile.name}`
        : ((firstFile as any).webkitRelativePath as string) || firstFile.name
      : (firstItem as { file: File; relativePath: string }).relativePath || firstFile.name;

    const inferredFolderName =
      collectionLabel ||
      (firstRel.includes('/') ? firstRel.split('/')[0] : isAr ? 'مكتبة هدايا جهازي' : 'My Local Gifts');

    const isDirectMultiFiles =
      Boolean(isDirectMultiFilesFlag) ||
      !firstRel.includes('/') ||
      firstRel.startsWith('SelectedGifts/');
    const targetFolderId = isDirectMultiFiles ? 'saved_gift_files_library' : undefined;
    const existingInTarget = targetFolderId
      ? browserItems.filter((it) => it.folderId === targetFolderId)
      : browserItems;
    const selectedFormats = selectedImportFormatsRef.current;
    const allowedExts = expandImportFormatKeysToExts(selectedFormats);
    const collectionExts = expandCollectionExtsForFormats(selectedFormats);
    const hasSelectedFormatFilter =
      selectedFormats.length > 0 && !selectedFormats.includes('ALL');
    const hasAsyncBoxProbing =
      hasSelectedFormatFilter &&
      selectedFormats.some((k) => {
        const up = k.toUpperCase();
        return up === 'VAP' || up === 'YYEVA' || up === 'GIFT_ONLY' || up === 'LOTTIE';
      });

    let effectiveSource = source;
    let effectiveIsFileList = isFileList;
    let skippedByProbingCount = 0;

    // Unpack any `.zip` closed folders in the selection seamlessly
    const rawHasZip = isFileList
      ? Array.from(source as FileList).some((f) => f.name.toLowerCase().endsWith('.zip'))
      : (source as Array<{ file: File }>).some((e) => e.file.name.toLowerCase().endsWith('.zip'));

    if (rawHasZip) {
      const zipCandidateArr: Array<{ file: File; relativePath: string; fileHandle?: any; detectedFormat?: string }> =
        isFileList
          ? Array.from(source as FileList).map((f) => ({
              file: f,
              relativePath: isDirectMultiFiles
                ? `SelectedGifts/${f.name}`
                : ((f as any).webkitRelativePath as string) || `${inferredFolderName}/${f.name}`,
            }))
          : (source as Array<{ file: File; relativePath: string; fileHandle?: any; detectedFormat?: string }>);

      let lastZipDiscEmit = 0;
      setFolderDiscoveryProgress({ scanned: 0, matched: 0 });
      effectiveSource = await expandZipArchivesIntoEntries(
        zipCandidateArr,
        collectionExts,
        (doneZ, totalZ, extracted) => {
          const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
          if (doneZ === totalZ || now - lastZipDiscEmit >= 180) {
            lastZipDiscEmit = now;
            setFolderDiscoveryProgress({ scanned: doneZ || totalZ, matched: extracted });
          }
        }
      );
      effectiveIsFileList = false;
      if (!hasAsyncBoxProbing) {
        setFolderDiscoveryProgress(null);
      }
    }

    if (hasSelectedFormatFilter) {
      const candidateArr: Array<{ file: File; relativePath: string; fileHandle?: any; detectedFormat?: string }> =
        effectiveIsFileList
          ? Array.from(effectiveSource as FileList).map((f) => ({
              file: f,
              relativePath: isDirectMultiFiles
                ? `SelectedGifts/${f.name}`
                : ((f as any).webkitRelativePath as string) || `${inferredFolderName}/${f.name}`,
            }))
          : (effectiveSource as Array<{ file: File; relativePath: string; fileHandle?: any; detectedFormat?: string }>);

      if (hasAsyncBoxProbing) {
        setFolderDiscoveryProgress({ scanned: 0, matched: 0 });
      }
      let lastProbeDiscEmit = 0;
      const probed = await filterEntriesForSelectedFormats(
        candidateArr,
        selectedFormats,
        hasAsyncBoxProbing
          ? (done, total, matched) => {
              const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
              if (done === total || now - lastProbeDiscEmit >= 180) {
                lastProbeDiscEmit = now;
                setFolderDiscoveryProgress({ scanned: done || total, matched });
              }
            }
          : undefined
      );
      if (hasAsyncBoxProbing) {
        setFolderDiscoveryProgress(null);
      }
      skippedByProbingCount = Math.max(0, candidateArr.length - probed.length);
      effectiveSource = probed;
      effectiveIsFileList = false;
    }

    if (!effectiveSource || effectiveSource.length === 0) {
      const selectedLabel =
        selectedFormats.length > 0
          ? selectedFormats.join(' / ')
          : isAr
            ? 'الهدايا'
            : 'supported gift';
      setFolderStatusMsg({
        type: 'err',
        text: isAr
          ? `لم يتم العثور على ملفات بصيغة (${selectedLabel}) ضمن الاختيار.`
          : `No matching (${selectedLabel}) files found in selection.`,
      });
      return;
    }

    // PHASE 1: Instant zero-copy registration & format-aware definition (< 1s even for 100,000 files!)
    const replaceFolderContents = !isDirectMultiFiles;
    const {
      folder,
      allFolderItems,
      reusedCachedCount,
      skippedByFilterCount,
      formatCounts,
    } = effectiveIsFileList
      ? registerFileListInstantly(inferredFolderName, effectiveSource as FileList, {
          folderId: targetFolderId,
          existingItems: existingInTarget,
          isDirectMultiFiles,
          allowedExts,
          replaceFolderContents,
        })
      : registerFilesInstantly(
          inferredFolderName,
          effectiveSource as Array<{ file: File; relativePath: string; fileHandle?: any; detectedFormat?: string }>,
          {
            folderId: targetFolderId,
            existingItems: existingInTarget,
            allowedExts,
            replaceFolderContents,
          }
        );

    if (allFolderItems.length === 0) {
      const selectedLabel =
        selectedImportFormatsRef.current.length > 0
          ? selectedImportFormatsRef.current.join(' / ')
          : isAr
            ? 'الهدايا'
            : 'supported gift';
      setFolderStatusMsg({
        type: 'err',
        text: isAr
          ? `لم يتم العثور على ملفات بصيغة (${selectedLabel}) ضمن الاختيار.`
          : `No matching (${selectedLabel}) files found in selection.`,
      });
      return;
    }

    if (dirHandle) {
      folder.hasPersistentHandle = true;
      void saveStoredDirectoryHandle(folder.id, dirHandle);
    }

    const regMs = Math.max(1, Math.round(performance.now() - t0));
    const nextFolders = [folder, ...browserFolders.filter((f) => f.id !== folder.id)];
    const nextItems = [...allFolderItems, ...browserItems.filter((it) => it.folderId !== folder.id)];
    setBrowserFolders(nextFolders);
    setBrowserItems(nextItems);

    const topFormatsText = Object.entries(formatCounts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 12)
      .map(([fmt, cnt]) => `${fmt}: ${cnt.toLocaleString()}`)
      .join(' · ');

    const totalSkipped = skippedByProbingCount + skippedByFilterCount;
    const skippedNotice =
      totalSkipped > 0
        ? isAr
          ? ` • تم تجاهل ${totalSkipped.toLocaleString()} ملف من صيغ أخرى`
          : ` • skipped ${totalSkipped.toLocaleString()} other files`
        : '';

    const statusTail =
      reusedCachedCount > 0
        ? isAr
          ? `${reusedCachedCount.toLocaleString()} مفحوص مسبقاً`
          : `${reusedCachedCount.toLocaleString()} cached`
        : isAr
          ? 'تم تعريف جميع الملفات وجاهزة للبحث الفوري'
          : 'all files defined & ready for instant search';

    setFolderStatusMsg({
      type: 'ok',
      text: isAr
        ? `⚡ تم تعريف وربط ${folder.fileCount.toLocaleString()} ملف فوراً في ${regMs}ms بدون تحميل${topFormatsText ? ` (${topFormatsText})` : ''}${skippedNotice} — ${statusTail}!`
        : `⚡ Defined & linked ${folder.fileCount.toLocaleString()} files in ${regMs}ms without uploading${topFormatsText ? ` (${topFormatsText})` : ''}${skippedNotice}!`,
    });

    // Yield one animation frame so the instant < 1s badge paints cleanly
    await new Promise<void>((resolve) => {
      if (typeof requestAnimationFrame === 'function') {
        requestAnimationFrame(() => resolve());
      } else {
        setTimeout(resolve, 0);
      }
    });

    // Persist linked item metadata silently in background IndexedDB chunks
    stopVisualScanRef.current = false;
    void saveInitialLinkedItemsInChunks(folder, allFolderItems, {
      shouldAbort: () => stopVisualScanRef.current,
      replaceExistingFolderItems: replaceFolderContents,
    }).then(() => {
      void refreshGiftFinderCacheStats();
      if (!stopVisualScanRef.current) {
        void persistSmallLibraryBlobsInBackground(allFolderItems, {
          shouldAbort: () => stopVisualScanRef.current,
          onComplete: () => {
            void refreshGiftFinderCacheStats();
          },
        });
      }
    });

    // Only start visual scanning if a search reference is ALREADY loaded!
    // Otherwise 100,000 files stay 100% instant & idle until user picks/drops the gift to search for.
    const hasActiveVisualRef = activeRefPayloadsRef.current.length > 0;
    const hasActiveText = Boolean(activeTextQueryRef.current.trim());
    if (hasActiveVisualRef || hasActiveText) {
      await executeUnifiedSearch(
        activeRefPayloadsRef.current,
        activeSelectedRefIndexRef.current,
        activeTextQueryRef.current,
        activeFormatFilterRef.current,
        nextItems
      );
      if (hasActiveVisualRef) {
        void startBackgroundVisualScanIfNeeded(nextItems, nextFolders);
      }
    }
  };

  // Handler for Multi-File Selection (Ctrl+A inside any folder — direct zero-copy FileList!)
  const handleMultiFilesInputSelected = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    await ingestSelectedGiftEntries(
      fileList,
      isAr ? 'ملفات الهدايا المحفوظة' : 'Saved Gift Files',
      true
    );
  };

  // Handler for Full Directory Selection (webkitdirectory — direct zero-copy FileList!)
  const handleFolderInputSelected = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const firstRel = (fileList[0] as any).webkitRelativePath || fileList[0].name;
    const rootFolderName = firstRel.includes('/') ? firstRel.split('/')[0] : 'LocalGifts';
    await ingestSelectedGiftEntries(fileList, rootFolderName, false);
  };

  // Fast Directory Handle Picker when running top-level (skips unwanted formats BEFORE getFile() & avoids upload prompt!)
  const handlePickEntireFolder = async (e: React.MouseEvent<HTMLLabelElement>) => {
    if (
      typeof window === 'undefined' ||
      window.top !== window.self ||
      typeof (window as any).showDirectoryPicker !== 'function'
    ) {
      return;
    }
    e.preventDefault();
    try {
      const dirHandle = await (window as any).showDirectoryPicker({ mode: 'read' });
      const allowedExts = expandCollectionExtsForFormats(selectedImportFormatsRef.current);
      setFolderDiscoveryProgress({ scanned: 0, matched: 0 });
      let lastDirDiscEmit = 0;
      const entries = await collectEntriesFromDirectoryHandle(dirHandle, dirHandle.name, {
        allowedExts,
        onProgress: (scanned, matched) => {
          const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
          if (now - lastDirDiscEmit >= 180) {
            lastDirDiscEmit = now;
            setFolderDiscoveryProgress({ scanned, matched });
          }
        },
      });
      setFolderDiscoveryProgress(null);
      if (entries.length === 0) {
        const selectedLabel =
          selectedImportFormatsRef.current.length > 0
            ? selectedImportFormatsRef.current.join(' / ')
            : isAr
              ? 'الهدايا'
              : 'supported';
        setFolderStatusMsg({
          type: 'err',
          text: isAr
            ? `لم يتم العثور على ملفات (${selectedLabel}) داخل المجلد "${dirHandle.name}".`
            : `No matching (${selectedLabel}) files found in "${dirHandle.name}".`,
        });
        return;
      }
      await ingestSelectedGiftEntries(entries, dirHandle.name, false, dirHandle);
    } catch (err: any) {
      setFolderDiscoveryProgress(null);
      if (err?.name === 'AbortError') return;
      document.getElementById('giftFolderMultiPicker')?.click();
    }
  };

  const handleRemoveBrowserFolder = async (folderId: string) => {
    stopVisualScanRef.current = true;
    activeScanRunIdRef.current++;
    isScanningVisualRef.current = false;
    setIndexingProgress(null);
    await removeBrowserFolderFromDb(folderId);
    const nextFolders = browserFolders.filter((f) => f.id !== folderId);
    const nextItems = browserItems.filter((it) => it.folderId !== folderId);
    setBrowserFolders(nextFolders);
    setBrowserItems(nextItems);
    setSearchResults((prev) =>
      prev.filter((r) => nextItems.some((it) => it.id === r.id) || r.source === 'agent')
    );
    void refreshGiftFinderCacheStats();
  };

  const handleClearAllSavedFiles = async () => {
    stopVisualScanRef.current = true;
    activeScanRunIdRef.current++;
    isScanningVisualRef.current = false;
    setIndexingProgress(null);
    await clearAllBrowserLocalIndex();
    setBrowserFolders([]);
    setBrowserItems([]);
    setMatchedPairs([]);
    setSearchResults((prev) => prev.filter((r) => r.source === 'agent'));
    setDeselectedGiftIds(new Set());
    setManualSelectedGiftIds(new Set());
    setFolderStatusMsg({
      type: 'ok',
      text: isAr ? 'تم مسح قائمة الملفات المحفوظة.' : 'Cleared saved local files.',
    });
    void refreshGiftFinderCacheStats();
  };

  const handleClearGiftFinderCacheOnly = async () => {
    if (giftFinderCacheBusy) return;
    setGiftFinderCacheBusy(true);
    setGiftFinderCacheMsg('');
    try {
      stopVisualScanRef.current = true;
      activeScanRunIdRef.current++;
      searchRunIdRef.current++;
      isScanningVisualRef.current = false;
      setIndexingProgress(null);
      setSearchBusy(false);
      setSearchProgress(null);
      const res = await clearGiftFinderCacheOnly();
      setBrowserFolders([]);
      setBrowserItems([]);
      setMatchedPairs([]);
      setSearchResults((prev) => prev.filter((r) => r.source === 'agent'));
      setSearchMeta(null);
      setDeselectedGiftIds(new Set());
      setManualSelectedGiftIds(new Set());
      await refreshGiftFinderCacheStats();
      setGiftFinderCacheMsg(
        isAr
          ? `✓ تم حذف كاش باحث الهدايا فقط (${formatBytes(res.freedBytes)}) بدون المساس بباقي التطبيق`
          : `✓ Cleared Gift Finder cache only (${formatBytes(res.freedBytes)}) without affecting main app cache`
      );
      window.setTimeout(() => setGiftFinderCacheMsg(''), 4500);
    } finally {
      setGiftFinderCacheBusy(false);
    }
  };

  // Upload ANY NUMBER (1 to 1,000+) of Reference Images/Videos/Gifts simultaneously with cooperative yielding
  const handleReferenceFiles = async (fileList: FileList | File[], appendMode = false) => {
    const filesArr = Array.from(fileList);
    if (filesArr.length === 0) return;
    setSearchError('');

    const total = filesArr.length;
    const newlyExtracted: Array<ReferenceQueryPayload | null> = new Array(total).fill(null);
    const newVideoUrlEntries: Record<string, string> = {};
    let cursor = 0;
    let doneCount = 0;
    let lastProgressMs = 0;
    let sliceStartMs = typeof performance !== 'undefined' ? performance.now() : 0;
    const concurrency = Math.min(2, Math.max(1, total));

    setRefExtractProgress({
      done: 0,
      total,
      currentName: filesArr[0].name,
      isVideoScan:
        filesArr[0].type.startsWith('video/') ||
        /\.(mp4|webm|mov|m4v|mkv|vap|yyeva)$/i.test(filesArr[0].name),
    });

    // Yield 1 paint frame so the progress feedback renders smoothly before worker decode starts
    await new Promise<void>((resolve) => {
      if (typeof requestAnimationFrame === 'function') {
        requestAnimationFrame(() => setTimeout(resolve, 0));
      } else {
        setTimeout(resolve, 0);
      }
    });

    const worker = async () => {
      while (cursor < total) {
        const idx = cursor++;
        const file = filesArr[idx];
        const isVid =
          file.type.startsWith('video/') || /\.(mp4|webm|mov|m4v|mkv|vap|yyeva)$/i.test(file.name);
        try {
          const refUid = `${file.name}::${file.size}::${file.lastModified}::${appendMode ? `${Date.now()}_${idx}` : idx}`;
          const extracted = await extractReferenceVisualFeatures(file);
          newlyExtracted[idx] = { ...extracted, refId: refUid };
          if (isVid && total <= 40) {
            const mediaBlob = /\.(vap|yyeva)$/i.test(file.name)
              ? file.slice(0, file.size, 'video/mp4')
              : file;
            newVideoUrlEntries[refUid] = URL.createObjectURL(mediaBlob);
          }
        } catch (err: any) {
          if (total <= 10) {
            setSearchError(
              err?.message ||
                (isAr
                  ? `تعذر قراءة الملف المرجعي "${file.name}".`
                  : `Could not read reference file "${file.name}".`)
            );
          }
        } finally {
          doneCount++;
          const now = performance.now();
          if (doneCount === total || now - lastProgressMs >= 180) {
            lastProgressMs = now;
            setRefExtractProgress({
              done: doneCount,
              total,
              currentName: file.name,
              isVideoScan: isVid,
            });
          }
          if (now - sliceStartMs >= 6) {
            await new Promise<void>((resolve) => setTimeout(resolve, 0));
            sliceStartMs = performance.now();
          }
        }
      }
    };

    await Promise.all(Array.from({ length: concurrency }, () => worker()));
    setRefExtractProgress(null);

    const validExtracted = newlyExtracted.filter((x): x is ReferenceQueryPayload => Boolean(x));
    if (validExtracted.length === 0) {
      Object.values(newVideoUrlEntries).forEach((u) => URL.revokeObjectURL(u));
      return;
    }

    setRefVideoUrls((prev) => {
      if (!appendMode) {
        Object.values(prev).forEach((u) => {
          try {
            URL.revokeObjectURL(u);
          } catch {}
        });
        return newVideoUrlEntries;
      }
      const next = { ...prev };
      for (const [k, u] of Object.entries(newVideoUrlEntries)) {
        if (next[k]) {
          try {
            URL.revokeObjectURL(next[k]);
          } catch {}
        }
        next[k] = u;
      }
      return next;
    });

    const getRefSig = (rp: ReferenceQueryPayload) => {
      if (rp.refId) {
        const parts = rp.refId.split('::');
        if (parts.length >= 3) return `${parts[0]}::${parts[1]}::${parts[2]}`;
      }
      return rp.fileName;
    };
    const newSigSet = new Set(validExtracted.map(getRefSig));
    const mergedRefs = appendMode
      ? [...refPayloads.filter((old) => !newSigSet.has(getRefSig(old))), ...validExtracted]
      : validExtracted;

    activeRefPayloadsRef.current = mergedRefs;
    activeSelectedRefIndexRef.current = 'ALL';
    setRefPayloads(mergedRefs);
    setSelectedRefIndex('ALL');
    setPairStatusFilter('ALL');
    if (mergedRefs.length <= 24) setShowAllRefChips(false);

    if (browserItems.length > 0 || connState === 'connected') {
      await executeUnifiedSearch(mergedRefs, 'ALL', textQuery, formatFilter);
    }
  };

  const handleRemoveSingleReference = async (idxToRemove: number) => {
    const removed = refPayloads[idxToRemove];
    const removedUrlKey = removed ? removed.refId || removed.fileName : '';
    if (removed && (refVideoUrls[removedUrlKey] || refVideoUrls[removed.fileName])) {
      try {
        URL.revokeObjectURL(refVideoUrls[removedUrlKey] || refVideoUrls[removed.fileName]);
      } catch {}
      setRefVideoUrls((prev) => {
        const next = { ...prev };
        if (removedUrlKey) delete next[removedUrlKey];
        delete next[removed.fileName];
        return next;
      });
    }
    const remaining = refPayloads.filter((_, i) => i !== idxToRemove);
    setRefPayloads(remaining);
    const nextIdx = 'ALL';
    setSelectedRefIndex(nextIdx);
    if (remaining.length > 0 || textQuery.trim()) {
      await executeUnifiedSearch(remaining, nextIdx, textQuery, formatFilter);
    } else {
      setMatchedPairs([]);
      setSearchResults([]);
      setSearchMeta(null);
    }
  };

  const seekReferenceVideoTo = useCallback((sec?: number) => {
    const vid = refVideoElRef.current;
    if (!vid || typeof sec !== 'number') return;
    try {
      vid.currentTime = Math.max(0, sec);
      vid.play().catch(() => {});
      vid.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    } catch {}
  }, []);

  // Result File Actions
  const getResultFile = useCallback(
    async (item: EnrichedSearchResult): Promise<File | null> => {
      if (item.source === 'browser') {
        const f = await resolveBrowserLocalFile(item.id);
        if (f) {
          void persistSingleFileBlobToDb(item.id, f);
          return f;
        }
        setSearchError(
          isAr
            ? 'هذا المجلد تم تعريفه قبل التحديث الجديد للكاش الدائم — أعد اختيار المجلد مرة واحدة فقط ليظل مكيشاً ومحفوظاً تلقائياً حتى بعد إغلاق وإعادة تشغيل الجهاز.'
            : 'This folder was indexed before the persistent cache upgrade — re-select the folder once so it stays permanently cached across app restarts and reboots.'
        );
        return null;
      }
      return await LocalDesktopAgentClient.fetchLocalFile(tokenRef.current, item.path, item.name);
    },
    [isAr]
  );

  const checkAndConsumeGiftFinderExport = useCallback((): boolean => {
    if (typeof (window as any).__checkFeatureProAccess === 'function') {
      const access = (window as any).__checkFeatureProAccess('gift_finder', 'export');
      if (access && !access.allowed) {
        (window as any).__openProModal?.('gift_finder');
        return false;
      }
      if (access && access.usesFreeAttempt) {
        (window as any).__consumeFeatureAttempt?.('gift_finder');
      }
    }
    return true;
  }, []);

  const handleLoadIntoConverter = useCallback(
    async (item: EnrichedSearchResult) => {
      if (!checkAndConsumeGiftFinderExport()) return;
      try {
        const file = await getResultFile(item);
        if (file && typeof (window as any).MotionTools?.load === 'function') {
          (window as any).MotionTools.load(file);
        }
      } catch (err: any) {
        setSearchError(err?.message || 'Failed to open file');
      }
    },
    [checkAndConsumeGiftFinderExport, getResultFile]
  );

  const handleLoadIntoSvgaEditor = useCallback(
    async (item: EnrichedSearchResult) => {
      if (!checkAndConsumeGiftFinderExport()) return;
      try {
        const file = await getResultFile(item);
        if (file && typeof (window as any).__openInSvgaEditor === 'function') {
          (window as any).__openInSvgaEditor(file);
        }
      } catch (err: any) {
        setSearchError(err?.message || 'Failed to open in SVGA Editor');
      }
    },
    [checkAndConsumeGiftFinderExport, getResultFile]
  );

  const handleOpenInExplorer = useCallback(
    async (item: LocalGiftSearchResult) => {
      if (!checkAndConsumeGiftFinderExport()) return;
      try {
        await LocalDesktopAgentClient.openLocationInExplorer(tokenRef.current, item.path);
        setActionMsg(
          isAr ? `📂 تم فتح مكان الملف في ويندوز: ${item.name}` : `📂 Revealed in Explorer: ${item.name}`
        );
        setTimeout(() => setActionMsg(''), 3500);
      } catch (err: any) {
        setSearchError(err?.message || 'Failed to open Explorer');
      }
    },
    [checkAndConsumeGiftFinderExport, isAr]
  );

  const handleDownloadCopy = useCallback(
    async (item: EnrichedSearchResult) => {
      if (!checkAndConsumeGiftFinderExport()) return;
      const file = await getResultFile(item);
      if (!file) return;
      const url = URL.createObjectURL(file);
      const a = document.createElement('a');
      a.href = url;
      a.download = item.name;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 1500);
      setActionMsg(
        isAr ? `⬇️ جاري تحميل الملف الأصلي: ${item.name}` : `⬇️ Downloading original file: ${item.name}`
      );
      setTimeout(() => setActionMsg(''), 3500);
    },
    [checkAndConsumeGiftFinderExport, getResultFile, isAr]
  );

  const downloadItemsAsZip = async (itemsToZip: EnrichedSearchResult[], zipPrefix = 'Required-Gifts') => {
    if (itemsToZip.length === 0) return;
    if (!checkAndConsumeGiftFinderExport()) return;
    try {
      const zip = new JSZip();
      let added = 0;
      const usedNames = new Set<string>();
      for (let i = 0; i < itemsToZip.length; i++) {
        const item = itemsToZip[i];
        const file = await getResultFile(item);
        if (!file) continue;
        let name = item.name;
        let idx = 2;
        while (usedNames.has(name.toLowerCase())) {
          const dot = item.name.lastIndexOf('.');
          name = dot > 0 ? `${item.name.slice(0, dot)}_${idx}${item.name.slice(dot)}` : `${item.name}_${idx}`;
          idx++;
        }
        usedNames.add(name.toLowerCase());
        zip.file(name, file);
        added++;
        if (i % 8 === 7) {
          await new Promise<void>((r) => setTimeout(r, 0));
        }
      }
      if (added === 0) return;
      const blob = await zip.generateAsync({ type: 'blob', compression: 'STORE' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${zipPrefix}-${added}.zip`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 2000);
      setActionMsg(
        isAr
          ? `📦 تم تنزيل ${added} ملفات في ملف ZIP واحد!`
          : `📦 Downloaded ${added} files in one ZIP!`
      );
      setTimeout(() => setActionMsg(''), 4000);
    } catch (err: any) {
      setSearchError(err?.message || (isAr ? 'تعذر إنشاء ملف ZIP' : 'Failed to create ZIP'));
    }
  };

  const handleDownloadAllMatchedZip = async () => {
    const filesToZip =
      finalBatchSummary.uniqueMatchedFiles.length > 0
        ? finalBatchSummary.uniqueMatchedFiles
        : searchResults;
    await downloadItemsAsZip(filesToZip, 'Required-Gifts');
  };

  const handleOpenPreviewModal = useCallback(
    async (item: EnrichedSearchResult, refPayloadOverride?: ReferenceQueryPayload) => {
      setPreviewLoading(true);
      try {
        const file = await getResultFile(item);
        if (!file) return;
        const ext = (file.name.split('.').pop() || '').toLowerCase();
        let vapMeta: ReturnType<typeof readMeta> = null;
        let movie: SvgaMovie | null = null;
        if (ext === 'vap' || ext === 'yyeva' || ext === 'mp4' || ext === 'mov' || ext === 'm4v') {
          try {
            const probed = await probeVideoContainerKindFromFile(file);
            vapMeta = probed.meta;
          } catch {}
        } else if (
          ext === 'svga' ||
          ext === 'pag' ||
          ext === 'lottie' ||
          ext === 'dotlottie' ||
          ext === 'tgs' ||
          ext === 'json'
        ) {
          try {
            const buf = await file.arrayBuffer();
            if (ext === 'svga') {
              movie = await decodeSvgaRawBytesToMovie(new Uint8Array(buf));
            } else if (ext === 'pag') {
              movie = (await decodePagWithLibpagFallback(new Uint8Array(buf))).svgaMovie;
            } else {
              movie = (await decodeUniversalFileToSvgaMovie(buf, file.name)).movie;
            }
          } catch {}
        }
        const mediaBlob =
          ext === 'vap' || ext === 'yyeva' ? new File([file], file.name, { type: 'video/mp4' }) : file;
        const url = URL.createObjectURL(mediaBlob);

        const activeRefs = activeRefPayloadsRef.current;
        const activeVideoUrls = refVideoUrlsRef.current;
        const matchedRef =
          refPayloadOverride ||
          activeRefs.find((rp) => rp.fileName === item.matchedRefName) ||
          (activeRefs.length === 1 && item.score > 0 ? activeRefs[0] : undefined);
        const refVideoUrl = matchedRef
          ? activeVideoUrls[matchedRef.refId || matchedRef.fileName] || activeVideoUrls[matchedRef.fileName]
          : undefined;
        const comparisonRef = matchedRef
          ? {
              name: matchedRef.fileName,
              fileType: matchedRef.fileType,
              previewDataUrl: item.matchedRefPreview || matchedRef.previewDataUrl,
              ...(refVideoUrl ? { videoUrl: refVideoUrl } : {}),
              ...(typeof item.matchedTimestampSec === 'number'
                ? { refTimestampSec: item.matchedTimestampSec }
                : {}),
              ...(typeof item.matchedLibraryTimestampSec === 'number'
                ? { libTimestampSec: item.matchedLibraryTimestampSec }
                : {}),
              ...(item.matchedLibraryFrameDataUrl || item.thumbnailDataUrl
                ? { libFrameDataUrl: item.matchedLibraryFrameDataUrl || item.thumbnailDataUrl }
                : {}),
            }
          : undefined;

        setPreviewModal((prev) => {
          if (prev?.url) {
            try {
              URL.revokeObjectURL(prev.url);
            } catch {}
          }
          return { item, file, url, vapMeta, movie, comparisonRef };
        });
      } catch (err: any) {
        setSearchError(err?.message || (isAr ? 'تعذر فتح معاينة الملف' : 'Failed to preview file'));
      } finally {
        setPreviewLoading(false);
      }
    },
    [getResultFile, isAr]
  );

  const closePreviewModal = () => {
    setPreviewModal((prev) => {
      if (prev?.url) {
        try {
          URL.revokeObjectURL(prev.url);
        } catch {}
      }
      return null;
    });
  };

  // Optional Desktop Agent handlers
  const handlePairSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pairingInput.trim()) return;
    setPairingBusy(true);
    setPairingError('');
    try {
      const { token: newToken } = await LocalDesktopAgentClient.pair(pairingInput.trim());
      setToken(newToken);
      setPairingInput('');
      await refreshAgentState(newToken);
    } catch (err: any) {
      setPairingError(err?.message || (isAr ? 'كود الربط غير صحيح.' : 'Invalid pairing PIN.'));
    } finally {
      setPairingBusy(false);
    }
  };

  const handlePickAgentFolder = async () => {
    setAgentFolderBusy(true);
    try {
      const res = await LocalDesktopAgentClient.pickFolderNative(token);
      setAgentFolders(res.folders || []);
      await refreshAgentState(token);
    } finally {
      setAgentFolderBusy(false);
    }
  };

  const handleAddAgentFolderPath = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualFolderInput.trim()) return;
    setAgentFolderBusy(true);
    try {
      const res = await LocalDesktopAgentClient.addFolderPath(token, manualFolderInput.trim());
      setAgentFolders(res.folders || []);
      setManualFolderInput('');
      await refreshAgentState(token);
    } finally {
      setAgentFolderBusy(false);
    }
  };

  const dir = isAr ? 'rtl' : 'ltr';
  const deferredRemainingFilterText = useDeferredValue(remainingFilterText);

  const finalBatchSummary = useMemo(
    () => summarizeBatchMatchResults(matchedPairs, searchResults),
    [matchedPairs, searchResults]
  );

  const matchedByRefKey = useMemo(() => {
    const map = new Map<string, MatchedReferencePair>();
    matchedPairs.forEach((mp, idx) => {
      map.set(getRefUniqueKey(mp.refPayload, idx), mp);
    });
    return map;
  }, [matchedPairs]);

  const highlightedIds = useMemo(
    () =>
      new Set(
        matchedPairs
          .filter((p) => p.match && (p.match.isExactMatch || p.match.score >= 88))
          .map((p) => `${p.match!.source}::${p.match!.id}`)
      ),
    [matchedPairs]
  );

  // Track which browser library files are matched 100% required gifts vs remaining uploaded files
  const matchedBrowserIdSet = useMemo(() => {
    const set = new Set<string>();
    for (const r of searchResults) {
      if (r.source === 'browser') set.add(r.id);
    }
    for (const p of matchedPairs) {
      if (p.match && p.match.source === 'browser') set.add(p.match.id);
    }
    return set;
  }, [searchResults, matchedPairs]);

  const baseBottomPool = useMemo(
    () =>
      showAllUploadedInBottom || matchedBrowserIdSet.size === 0
        ? browserItems
        : browserItems.filter((it) => !matchedBrowserIdSet.has(it.id)),
    [showAllUploadedInBottom, matchedBrowserIdSet, browserItems]
  );

  const remainingFormatsAvailable = useMemo(
    () =>
      Array.from(
        new Set(browserItems.map((it) => (it.format || '').toUpperCase()).filter(Boolean))
      ).sort(),
    [browserItems]
  );

  const remainingQueryLower = deferredRemainingFilterText.trim().toLowerCase();
  const filteredRemainingItems = useMemo(
    () =>
      baseBottomPool.filter((it) => {
        if (remainingFormatFilter !== 'ALL' && (it.format || '').toUpperCase() !== remainingFormatFilter) {
          return false;
        }
        if (remainingQueryLower) {
          return (
            it.name.toLowerCase().includes(remainingQueryLower) ||
            (it.path || '').toLowerCase().includes(remainingQueryLower)
          );
        }
        return true;
      }),
    [baseBottomPool, remainingFormatFilter, remainingQueryLower]
  );

  // Collect all 100%-selected matched gifts + any manually checked remaining files
  const selectedExportItems: EnrichedSearchResult[] = useMemo(() => {
    const map = new Map<string, EnrichedSearchResult>();
    const matchedPool =
      finalBatchSummary.uniqueMatchedFiles.length > 0
        ? finalBatchSummary.uniqueMatchedFiles
        : searchResults;
    for (const r of matchedPool) {
      const k = `${r.source}::${r.id}`;
      if (!deselectedGiftIds.has(k)) {
        map.set(k, r);
      }
    }
    for (const r of searchResults) {
      const k = `${r.source}::${r.id}`;
      if (!deselectedGiftIds.has(k) && !map.has(k)) {
        map.set(k, r);
      }
    }
    if (manualSelectedGiftIds.size > 0) {
      for (const entry of browserItems) {
        const k = `browser::${entry.id}`;
        if (manualSelectedGiftIds.has(k) && !map.has(k)) {
          map.set(k, browserEntryToEnrichedResult(entry));
        }
      }
    }
    return Array.from(map.values());
  }, [finalBatchSummary, searchResults, deselectedGiftIds, manualSelectedGiftIds, browserItems]);

  const toggleMatchedSelection = useCallback((item: EnrichedSearchResult) => {
    const k = `${item.source}::${item.id}`;
    setDeselectedGiftIds((prev) => {
      const next = new Set(prev);
      if (next.has(k)) next.delete(k);
      else next.add(k);
      return next;
    });
  }, []);

  const toggleRemainingSelection = useCallback((entry: BrowserLocalGiftEntry) => {
    const k = `browser::${entry.id}`;
    setManualSelectedGiftIds((prev) => {
      const next = new Set(prev);
      if (next.has(k)) next.delete(k);
      else next.add(k);
      return next;
    });
  }, []);

  const topBannerSummaryData = useMemo(() => {
    if (matchedPairs.length === 0 && !(searchMeta !== null && refPayloads.length > 0)) {
      return null;
    }
    const allDisplayPairs: MatchedReferencePair[] =
      matchedPairs.length > 0
        ? matchedPairs
        : (selectedRefIndex === 'ALL'
            ? refPayloads
            : refPayloads[selectedRefIndex]
              ? [refPayloads[selectedRefIndex]]
              : refPayloads
          ).map((rp) => ({ refPayload: rp, match: null }));
    const summaryData = summarizeBatchMatchResults(allDisplayPairs, searchResults);
    const matchedOnlyPairs = allDisplayPairs.filter((p) => Boolean(p.match));
    const unmatchedOnlyPairs = allDisplayPairs.filter((p) => !p.match);
    const filteredPairs =
      pairStatusFilter === 'MATCHED'
        ? matchedOnlyPairs
        : pairStatusFilter === 'UNMATCHED'
          ? unmatchedOnlyPairs
          : allDisplayPairs;
    const visiblePairs = filteredPairs.slice(0, visiblePairsLimit);
    const totalSearchedDisplay = searchMeta?.searchedCount ?? browserItems.length;
    return {
      allDisplayPairs,
      summaryData,
      matchedOnlyPairs,
      unmatchedOnlyPairs,
      filteredPairs,
      visiblePairs,
      totalSearchedDisplay,
    };
  }, [
    matchedPairs,
    searchMeta,
    refPayloads,
    selectedRefIndex,
    searchResults,
    pairStatusFilter,
    visiblePairsLimit,
    browserItems.length,
  ]);

  return (
    <div
      id="aiGiftFinderContainer"
      dir={dir}
      style={{
        height: '100%',
        overflowY: 'auto',
        background:
          'radial-gradient(ellipse at 50% 0%, rgba(124, 92, 255, 0.14) 0%, #090a12 52%, #07080d 100%)',
        color: '#f1f5f9',
        padding: '18px 24px 48px',
        fontFamily: 'inherit',
      }}
    >
      {/* Native Multi-File Reference Input (supports selecting ANY count & ANY format!) */}
      <input
        id="referenceFileInput"
        type="file"
        multiple
        style={{ display: 'none' }}
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            handleReferenceFiles(e.target.files, false);
          }
          e.target.value = '';
        }}
      />

      {/* Native Multi-File Append Input to add ANY extra reference files */}
      <input
        id="referenceFileAppendInput"
        type="file"
        multiple
        style={{ display: 'none' }}
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            handleReferenceFiles(e.target.files, true);
          }
          e.target.value = '';
        }}
      />

      <input
        id="giftFilesMultiPicker"
        type="file"
        multiple
        accept={(() => {
          const base = buildAcceptAttributeForFormats(selectedImportFormats);
          return base ? `${base},.zip` : undefined;
        })()}
        style={{ display: 'none' }}
        onChange={(e) => {
          handleMultiFilesInputSelected(e.target.files);
          e.target.value = '';
        }}
      />

      <input
        id="giftFolderMultiPicker"
        type="file"
        multiple
        style={{ display: 'none' }}
        webkitdirectory=""
        onChange={(e) => {
          handleFolderInputSelected(e.target.files);
          e.target.value = '';
        }}
      />

      <div
        style={{
          maxWidth: '1240px',
          margin: '0 auto',
          display: 'flex',
          flexDirection: 'column',
          gap: '16px',
        }}
      >
        {/* Top Header */}
        <header
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '12px',
            background: 'rgba(18, 19, 30, 0.92)',
            border: '1px solid rgba(124, 92, 255, 0.3)',
            borderRadius: '16px',
            padding: '14px 18px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <div
              style={{
                width: '44px',
                height: '44px',
                borderRadius: '12px',
                background: 'linear-gradient(135deg, #7c5cff, #4f46e5)',
                display: 'grid',
                placeItems: 'center',
                fontSize: '20px',
                flexShrink: 0,
              }}
            >
              🔍
            </div>
            <div>
              <h1 style={{ margin: 0, fontSize: '18.5px', fontWeight: 900, color: '#ffffff' }}>
                {isAr
                  ? 'باحث الهدايا الذكي 100%: مسح شامل للفيديو وبحث متعدد الملفات'
                  : 'AI Gift Finder 100%: Full Video Timeline Scan & Multi-Reference Match'}
              </h1>
              <p style={{ margin: '3px 0 0', fontSize: '12.5px', color: '#94a3b8' }}>
                {isAr
                  ? 'ارفع صورة أو عدة صور أو فيديو (يتم مسح الفيديو من أوله لآخره بدقة 100%)، وحدد ملفات جهازك (حتى 100,000 ملف في ثانية) ليتم تمييز هديتك المطلوبة فوراً بعلامة 100%!'
                  : 'Upload 1 or multiple images/videos (videos scanned start-to-finish), select your local files (<1s zero-copy), and spot your exact 100% matched gift instantly.'}
              </p>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            <span
              data-testid="agent-connection-badge"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                padding: '6px 12px',
                borderRadius: '99px',
                fontSize: '12px',
                fontWeight: 800,
                background: hasAnyIndex ? 'rgba(16, 185, 129, 0.15)' : 'rgba(245, 158, 11, 0.15)',
                border: hasAnyIndex
                  ? '1px solid rgba(16, 185, 129, 0.5)'
                  : '1px solid rgba(245, 158, 11, 0.5)',
                color: hasAnyIndex ? '#6ee7b7' : '#fde047',
              }}
            >
              <span>{hasAnyIndex ? '⚡' : '📁'}</span>
              <span>
                {hasAnyIndex
                  ? isAr
                    ? `جاهز • ${totalIndexedCount.toLocaleString()} ملف مربوط`
                    : `Ready • ${totalIndexedCount.toLocaleString()} linked files`
                  : isAr
                    ? 'حدد ملفات الهدايا للبحث الفوري'
                    : 'Select local gift files'}
              </span>
            </span>

            {/* Isolated Gift Finder Dedicated Cache Bar & Clear Button */}
            <div
              id="giftFinderCacheControl"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                padding: '4px 8px',
                borderRadius: '10px',
                background: 'rgba(15, 23, 42, 0.85)',
                border: '1px solid rgba(148, 163, 184, 0.25)',
              }}
            >
              <span
                style={{
                  fontSize: '11px',
                  fontWeight: 800,
                  color: '#93c5fd',
                  fontVariantNumeric: 'tabular-nums',
                }}
                title={
                  isAr
                    ? 'مساحة الكاش الخاصة بباحث الهدايا فقط (معزولة تماماً عن باقي الموقع)'
                    : 'Isolated Gift Finder cache size (separate from main app cache)'
                }
              >
                💾{' '}
                {isAr
                  ? `كاش الباحث: ${formatBytes(giftFinderCacheStats?.totalBytes || 0)}`
                  : `Finder Cache: ${formatBytes(giftFinderCacheStats?.totalBytes || 0)}`}
              </span>
              <button
                type="button"
                id="clearGiftFinderOnlyCacheBtn"
                disabled={giftFinderCacheBusy}
                onClick={handleClearGiftFinderCacheOnly}
                title={
                  isAr
                    ? 'يمسح كاش باحث الهدايا فقط بدون التأثير على كاش الفيديوهات والمعرض والتطبيق'
                    : 'Clears ONLY Gift Finder cache without touching main app/gallery cache'
                }
                style={{
                  padding: '4px 9px',
                  borderRadius: '7px',
                  border: '1px solid rgba(239, 68, 68, 0.45)',
                  background: 'rgba(239, 68, 68, 0.14)',
                  color: '#fca5a5',
                  fontSize: '11px',
                  fontWeight: 800,
                  cursor: giftFinderCacheBusy ? 'wait' : 'pointer',
                  opacity: giftFinderCacheBusy ? 0.65 : 1,
                }}
              >
                🗑️{' '}
                {giftFinderCacheBusy
                  ? isAr
                    ? 'جاري الحذف...'
                    : 'Clearing...'
                  : isAr
                    ? 'حذف كاش باحث الهدايا فقط'
                    : 'Clear Finder Cache Only'}
              </button>
            </div>

            <button
              type="button"
              id="toggleDesktopAgentDrawerBtn"
              onClick={() => setAgentDrawerOpen((p) => !p)}
              style={{
                padding: '6px 12px',
                borderRadius: '10px',
                border:
                  connState === 'connected'
                    ? '1px solid rgba(16, 185, 129, 0.5)'
                    : '1px solid #334155',
                background:
                  connState === 'connected' ? 'rgba(16, 185, 129, 0.12)' : '#141522',
                color: connState === 'connected' ? '#6ee7b7' : '#cbd5e1',
                fontSize: '11.5px',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              🪟{' '}
              {connState === 'connected'
                ? isAr
                  ? 'برنامج ويندوز متصل'
                  : 'Windows Agent Connected'
                : isAr
                  ? 'برنامج ويندوز المساعد (اختياري)'
                  : 'Windows Agent (Optional)'}
            </button>
          </div>
          {giftFinderCacheMsg && (
            <div
              role="status"
              style={{
                width: '100%',
                marginTop: '4px',
                padding: '7px 12px',
                borderRadius: '9px',
                background: 'rgba(16, 185, 129, 0.14)',
                border: '1px solid rgba(16, 185, 129, 0.45)',
                color: '#6ee7b7',
                fontSize: '11.5px',
                fontWeight: 800,
              }}
            >
              {giftFinderCacheMsg}
            </div>
          )}
        </header>

        {/* Two-Step Workspace */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(min(340px, 100%), 1fr))',
            gap: '16px',
            alignItems: 'stretch',
          }}
        >
          {/* STEP 1: Multi-Reference Image / Full-Video Upload */}
          <section
            id="step2ReferenceSearchCard"
            style={{
              background: 'rgba(18, 19, 30, 0.92)',
              border:
                refPayloads.length > 0
                  ? '1px solid rgba(16, 185, 129, 0.5)'
                  : '1px solid rgba(124, 92, 255, 0.45)',
              borderRadius: '16px',
              padding: '18px',
              display: 'flex',
              flexDirection: 'column',
              gap: '12px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span
                  style={{
                    width: '26px',
                    height: '26px',
                    borderRadius: '99px',
                    background: 'linear-gradient(135deg, #7c5cff, #5b21b6)',
                    color: '#fff',
                    display: 'grid',
                    placeItems: 'center',
                    fontSize: '12px',
                    fontWeight: 900,
                  }}
                >
                  1
                </span>
                <h2 style={{ margin: 0, fontSize: '15px', fontWeight: 900, color: '#fff' }}>
                  {isAr
                    ? 'ارفع صورة أو عدة صور أو فيديو الهدية المطلوبة'
                    : 'Upload Reference Image(s) or Full Video'}
                </h2>
              </div>
              {refPayloads.length > 0 && (
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <span
                    style={{
                      padding: '3px 9px',
                      borderRadius: '99px',
                      background: 'rgba(16, 185, 129, 0.16)',
                      border: '1px solid rgba(16, 185, 129, 0.4)',
                      color: '#6ee7b7',
                      fontSize: '11px',
                      fontWeight: 800,
                    }}
                  >
                    ✓ {refPayloads.length} {isAr ? 'ملف للبحث' : 'ref(s)'}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      Object.values(refVideoUrlsRef.current).forEach((u) => {
                        try {
                          URL.revokeObjectURL(u);
                        } catch {}
                      });
                      setRefVideoUrls({});
                      setRefPayloads([]);
                      setSelectedRefIndex('ALL');
                      setPairStatusFilter('ALL');
                      setMatchedPairs([]);
                      setSearchResults([]);
                      setSearchMeta(null);
                    }}
                    style={{
                      padding: '3px 8px',
                      borderRadius: '7px',
                      border: '1px solid rgba(239, 68, 68, 0.35)',
                      background: 'rgba(239, 68, 68, 0.1)',
                      color: '#fca5a5',
                      fontSize: '11px',
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    {isAr ? 'مسح' : 'Clear'}
                  </button>
                </div>
              )}
            </div>

            <div
              id="referenceDropZone"
              onDragOver={(e) => {
                e.preventDefault();
                e.stopPropagation();
                setIsRefDragOver(true);
              }}
              onDragLeave={(e) => {
                e.preventDefault();
                e.stopPropagation();
                setIsRefDragOver(false);
              }}
              onDrop={async (e) => {
                e.preventDefault();
                e.stopPropagation();
                setIsRefDragOver(false);
                if (e.dataTransfer) {
                  const collected = await collectFilesFromDataTransfer(e.dataTransfer);
                  if (collected.length > 0) {
                    handleReferenceFiles(
                      collected.map((c) => c.file),
                      refPayloads.length > 0
                    );
                    return;
                  }
                  if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
                    handleReferenceFiles(e.dataTransfer.files, refPayloads.length > 0);
                  }
                }
              }}
              style={{
                border: isRefDragOver
                  ? '2px dashed #a78bfa'
                  : '2px dashed rgba(124, 92, 255, 0.45)',
                borderRadius: '12px',
                background: isRefDragOver
                  ? 'rgba(124, 92, 255, 0.14)'
                  : 'rgba(11, 14, 26, 0.78)',
                padding: '12px',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                textAlign: 'center',
                gap: '10px',
                minHeight: '132px',
              }}
            >
              {refExtractProgress ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', width: '100%' }}>
                  <div style={{ fontSize: '22px' }}>🎬🔍</div>
                  <div style={{ fontSize: '12.5px', fontWeight: 800, color: '#ddd6fe' }}>
                    {refExtractProgress.isVideoScan
                      ? isAr
                        ? `جاري فحص الفيديو من أوله لآخره بدقة عالية (${refExtractProgress.done + 1}/${refExtractProgress.total})...`
                        : `Scanning full video timeline (${refExtractProgress.done + 1}/${refExtractProgress.total})...`
                      : isAr
                        ? `جاري تحليل الملف المرجعي (${refExtractProgress.done + 1}/${refExtractProgress.total})...`
                        : `Analyzing reference (${refExtractProgress.done + 1}/${refExtractProgress.total})...`}
                  </div>
                  <div style={{ fontSize: '11px', color: '#94a3b8' }}>
                    {refExtractProgress.currentName}
                  </div>
                </div>
              ) : refPayloads.length > 0 ? (
                <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  {/* Filter pills when multiple reference files are uploaded together */}
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', alignItems: 'center' }}>
                    {refPayloads.length > 1 && (
                      <button
                        type="button"
                        onClick={() => setSelectedRefIndex('ALL')}
                        style={{
                          padding: '5px 10px',
                          borderRadius: '8px',
                          border:
                            selectedRefIndex === 'ALL'
                              ? '1px solid #10b981'
                              : '1px solid #334155',
                          background:
                            selectedRefIndex === 'ALL' ? 'rgba(16, 185, 129, 0.2)' : '#141625',
                          color: selectedRefIndex === 'ALL' ? '#6ee7b7' : '#cbd5e1',
                          fontSize: '11px',
                          fontWeight: 800,
                          cursor: 'pointer',
                        }}
                      >
                        🌟 {isAr ? `الكل (${refPayloads.length})` : `All (${refPayloads.length})`}
                      </button>
                    )}

                    {(showAllRefChips ? refPayloads : refPayloads.slice(0, 24)).map((rp, rIdx) => {
                      const rKey = getRefUniqueKey(rp, rIdx);
                      const pairForThis =
                        matchedByRefKey.get(rKey) ||
                        matchedPairs.find((mp) => mp.refPayload.fileName === rp.fileName);
                      const isFound = Boolean(pairForThis?.match && pairForThis.match.score >= 85);
                      const isSelected = selectedRefIndex === rIdx;
                      return (
                        <div
                          key={rKey}
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '6px',
                            padding: '4px 8px',
                            borderRadius: '9px',
                            border: isSelected
                              ? '1px solid #a78bfa'
                              : isFound
                                ? '1px solid rgba(16, 185, 129, 0.55)'
                                : '1px solid #2b2d42',
                            background: isSelected ? 'rgba(124, 92, 255, 0.2)' : '#121422',
                            maxWidth: '220px',
                          }}
                        >
                          <button
                            type="button"
                            onClick={() => setSelectedRefIndex(rIdx)}
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '6px',
                              border: 0,
                              background: 'transparent',
                              color: '#fff',
                              padding: 0,
                              cursor: 'pointer',
                              minWidth: 0,
                            }}
                          >
                            {rp.previewDataUrl && (
                              <img
                                src={rp.previewDataUrl}
                                alt={rp.fileName}
                                loading="lazy"
                                decoding="async"
                                style={{
                                  width: '26px',
                                  height: '26px',
                                  objectFit: 'cover',
                                  borderRadius: '5px',
                                  flexShrink: 0,
                                }}
                              />
                            )}
                            <div style={{ textAlign: isAr ? 'right' : 'left', minWidth: 0 }}>
                              <div
                                style={{
                                  fontSize: '11px',
                                  fontWeight: 800,
                                  overflow: 'hidden',
                                  textOverflow: 'ellipsis',
                                  whiteSpace: 'nowrap',
                                  maxWidth: '125px',
                                }}
                              >
                                {rp.fileName}
                              </div>
                              <div style={{ fontSize: '9.5px', color: isFound ? '#6ee7b7' : '#a78bfa' }}>
                                {rp.fileType === 'video'
                                  ? `🎬 ${rp.sampledFrameCount || rp.frames.length} ${isAr ? 'لقطة كاملة' : 'frames'}`
                                  : `${rp.width}×${rp.height}`}
                                {isFound ? ' • 100% ✓' : ''}
                              </div>
                            </div>
                          </button>
                          <button
                            type="button"
                            aria-label={`Remove reference ${rp.fileName}`}
                            onClick={() => handleRemoveSingleReference(rIdx)}
                            style={{
                              border: 0,
                              background: 'transparent',
                              color: '#94a3b8',
                              fontSize: '13px',
                              fontWeight: 900,
                              cursor: 'pointer',
                              padding: '0 2px',
                            }}
                          >
                            ×
                          </button>
                        </div>
                      );
                    })}
                    {refPayloads.length > 24 && (
                      <button
                        type="button"
                        onClick={() => setShowAllRefChips((v) => !v)}
                        style={{
                          padding: '5px 10px',
                          borderRadius: '8px',
                          border: '1px solid rgba(124, 92, 255, 0.45)',
                          background: 'rgba(124, 92, 255, 0.14)',
                          color: '#ddd6fe',
                          fontSize: '11px',
                          fontWeight: 800,
                          cursor: 'pointer',
                        }}
                      >
                        {showAllRefChips
                          ? isAr
                            ? 'طي القائمة'
                            : 'Show Fewer'
                          : isAr
                            ? `+${(refPayloads.length - 24).toLocaleString()} ملفات إضافية (عرض الكل)`
                            : `+${refPayloads.length - 24} More (Show All)`}
                      </button>
                    )}
                  </div>

                  {/* Embedded Video Player + Multi-Scene Detection Strip (for Screen Recordings / Videos) */}
                  {(() => {
                    const getVidUrl = (r: ReferenceQueryPayload) =>
                      refVideoUrls[r.refId || r.fileName] || refVideoUrls[r.fileName];
                    const activeVidRef =
                      selectedRefIndex !== 'ALL' &&
                      refPayloads[selectedRefIndex]?.fileType === 'video' &&
                      getVidUrl(refPayloads[selectedRefIndex])
                        ? refPayloads[selectedRefIndex]
                        : refPayloads.find((r) => r.fileType === 'video' && getVidUrl(r));
                    if (!activeVidRef) return null;
                    const vidUrl = getVidUrl(activeVidRef);
                    const scenes = activeVidRef.videoScenes || [];
                    return (
                      <div
                        data-testid="reference-video-player-panel"
                        style={{
                          width: '100%',
                          background: '#070912',
                          border: '1px solid rgba(124, 92, 255, 0.4)',
                          borderRadius: '11px',
                          padding: '10px',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: '8px',
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
                          <span style={{ fontSize: '11.5px', fontWeight: 800, color: '#ddd6fe' }}>
                            🎬 {isAr ? `معاينة الفيديو المرجعي: ${activeVidRef.fileName}` : `Reference Video: ${activeVidRef.fileName}`}
                          </span>
                          <span style={{ fontSize: '10.5px', color: '#6ee7b7', fontWeight: 700 }}>
                            {scenes.length > 0
                              ? isAr
                                ? `تم رصد ${scenes.length} مشاهد هدايا بالفيديو`
                                : `${scenes.length} gift scenes detected`
                              : isAr
                                ? `${activeVidRef.sampledFrameCount || activeVidRef.frames.length} لقطة مفحوصة`
                                : `${activeVidRef.sampledFrameCount || activeVidRef.frames.length} frames scanned`}
                          </span>
                        </div>
                        <video
                          ref={refVideoElRef}
                          src={vidUrl}
                          controls
                          playsInline
                          preload="metadata"
                          style={{
                            width: '100%',
                            maxHeight: '210px',
                            borderRadius: '8px',
                            background: '#000',
                            objectFit: 'contain',
                          }}
                        />
                        {scenes.length > 0 && (
                          <div style={{ display: 'flex', gap: '6px', overflowX: 'auto', paddingBottom: '2px' }}>
                            {scenes.map((sc, sIdx) => (
                              <button
                                key={`${sc.timestampSec}-${sIdx}`}
                                type="button"
                                onClick={() => seekReferenceVideoTo(sc.timestampSec)}
                                style={{
                                  flex: '0 0 auto',
                                  display: 'flex',
                                  flexDirection: 'column',
                                  alignItems: 'center',
                                  gap: '3px',
                                  padding: '4px',
                                  borderRadius: '7px',
                                  border: '1px solid rgba(124, 92, 255, 0.45)',
                                  background: '#121526',
                                  color: '#e2e8f0',
                                  fontSize: '10px',
                                  fontWeight: 800,
                                  cursor: 'pointer',
                                }}
                              >
                                <img
                                  src={sc.previewDataUrl}
                                  alt={`${sc.timestampSec}s`}
                                  style={{
                                    width: '54px',
                                    height: '38px',
                                    objectFit: 'contain',
                                    borderRadius: '4px',
                                    background: '#05060c',
                                  }}
                                />
                                <span>⏱️ {sc.timestampSec.toFixed(1)}s</span>
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })()}

                  {/* Action row for adding more files together or replacing */}
                  <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', justifyContent: 'center' }}>
                    <label
                      htmlFor="referenceFileAppendInput"
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '5px',
                        padding: '6px 12px',
                        borderRadius: '8px',
                        border: '1px solid rgba(16, 185, 129, 0.5)',
                        background: 'rgba(16, 185, 129, 0.15)',
                        color: '#6ee7b7',
                        fontSize: '11.5px',
                        fontWeight: 800,
                        cursor: 'pointer',
                      }}
                    >
                      ➕ {isAr ? 'إضافة صور / فيديوهات أخرى للبحث معاً' : 'Add More References'}
                    </label>
                    <label
                      htmlFor="referenceFileInput"
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '5px',
                        padding: '6px 12px',
                        borderRadius: '8px',
                        border: '1px solid rgba(124, 92, 255, 0.5)',
                        background: 'rgba(124, 92, 255, 0.16)',
                        color: '#ddd6fe',
                        fontSize: '11.5px',
                        fontWeight: 800,
                        cursor: 'pointer',
                      }}
                    >
                      🔄 {isAr ? 'استبدال بمجموعة جديدة' : 'Replace Selection'}
                    </label>
                  </div>
                </div>
              ) : (
                <>
                  <div style={{ fontSize: '26px' }}>🖼️🎬</div>
                  <div style={{ fontSize: '12.5px', fontWeight: 700, color: '#e2e8f0' }}>
                    {isAr
                      ? 'ارفع صورة أو عدة صور أو فيديو للهدية (يفحص الفيديو بالكامل من أوله لآخره)'
                      : 'Upload 1 or multiple images/videos (scans full video start-to-finish)'}
                  </div>
                  <label
                    id="selectReferenceFileBtn"
                    htmlFor="referenceFileInput"
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '6px',
                      padding: '8px 18px',
                      borderRadius: '10px',
                      border: '1px solid rgba(124, 92, 255, 0.7)',
                      background: 'linear-gradient(135deg, #7c5cff, #5b21b6)',
                      color: '#fff',
                      fontSize: '12.5px',
                      fontWeight: 800,
                      cursor: 'pointer',
                      boxShadow: '0 4px 14px rgba(124, 92, 255, 0.35)',
                    }}
                  >
                    📤 {isAr ? 'رفع صورة / عدة ملفات / فيديو الهدية' : 'Upload Image(s) or Video'}
                  </label>
                </>
              )}
            </div>

            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
              <input
                id="localGiftTextQueryInput"
                type="text"
                value={textQuery}
                onChange={(e) => setTextQuery(e.target.value)}
                placeholder={isAr ? 'أو اكتب اسم الهدية (اختياري)...' : 'Or type gift name (optional)...'}
                style={{
                  flex: 1,
                  minWidth: '150px',
                  padding: '9px 12px',
                  borderRadius: '9px',
                  border: '1px solid #2b2d42',
                  background: '#0b0e1a',
                  color: '#fff',
                  fontSize: '12px',
                }}
              />
              <select
                id="localGiftFormatFilter"
                aria-label={isAr ? 'تصفية الصيغة' : 'Format filter'}
                value={formatFilter}
                onChange={(e) => setFormatFilter(e.target.value)}
                style={{
                  flex: '0 0 auto',
                  width: 'auto',
                  padding: '9px 12px',
                  borderRadius: '9px',
                  border: '1px solid #2b2d42',
                  background: '#0b0e1a',
                  color: '#e2e8f0',
                  fontSize: '12px',
                  fontWeight: 700,
                }}
              >
                <option value="ALL">
                  {isAr ? '🌐 كل الصيغ (إظهار أي صيغة مطابقة)' : 'All Formats (Show Any Matching Format)'}
                </option>
                <option value="GIFT_ONLY">
                  {isAr
                    ? '✨ ملفات الهدايا المتحركة فقط (SVGA / PAG / VAP / MP4)'
                    : 'Animated Gift Files Only (SVGA/PAG/VAP/MP4)'}
                </option>
                <option value="SVGA">SVGA</option>
                <option value="PAG">PAG</option>
                <option value="VAP">VAP</option>
                <option value="YYEVA">YYEVA</option>
                <option value="MP4">MP4</option>
                <option value="MOV">MOV</option>
                <option value="WEBM">WebM</option>
                <option value="GIF">GIF</option>
                <option value="WEBP">WebP</option>
                <option value="PNG">PNG</option>
                <option value="JPG">JPG</option>
                <option value="LOTTIE">Lottie</option>
              </select>
              <button
                type="button"
                id="toggleStrictRequiredOnlyBtn"
                onClick={() => setStrictRequiredOnly((v) => !v)}
                style={{
                  padding: '9px 12px',
                  borderRadius: '9px',
                  border: strictRequiredOnly
                    ? '1px solid rgba(16, 185, 129, 0.65)'
                    : '1px solid #334155',
                  background: strictRequiredOnly
                    ? 'rgba(16, 185, 129, 0.16)'
                    : '#141625',
                  color: strictRequiredOnly ? '#6ee7b7' : '#cbd5e1',
                  fontSize: '11.5px',
                  fontWeight: 800,
                  cursor: 'pointer',
                }}
              >
                {strictRequiredOnly
                  ? isAr
                    ? '🎯 المطلوبة فقط (منع الملفات العشوائية)'
                    : '🎯 Exact/Required Only'
                  : isAr
                    ? '📋 عرض كل الاحتمالات'
                    : '📋 All Candidates'}
              </button>
              <button
                type="button"
                id="runLocalGiftSearchBtn"
                disabled={searchBusy || !hasAnyIndex || (refPayloads.length === 0 && !textQuery.trim())}
                onClick={() =>
                  executeUnifiedSearch(refPayloads, selectedRefIndex, textQuery, formatFilter)
                }
                style={{
                  padding: '9px 16px',
                  borderRadius: '9px',
                  border: 0,
                  background:
                    searchBusy || !hasAnyIndex || (refPayloads.length === 0 && !textQuery.trim())
                      ? '#26273b'
                      : 'linear-gradient(135deg, #7c5cff, #5b21b6)',
                  color: '#fff',
                  fontSize: '12.5px',
                  fontWeight: 800,
                  cursor:
                    searchBusy || !hasAnyIndex || (refPayloads.length === 0 && !textQuery.trim())
                      ? 'not-allowed'
                      : 'pointer',
                }}
              >
                {searchBusy
                  ? searchProgress
                    ? isAr
                      ? `🔍 فحص (${searchProgress.done}/${searchProgress.total})...`
                      : `🔍 Scanning (${searchProgress.done}/${searchProgress.total})...`
                    : isAr
                      ? 'جاري البحث...'
                      : 'Scanning...'
                  : isAr
                    ? '🔍 فحص الآن'
                    : '🔍 Scan Now'}
              </button>
            </div>
          </section>

          {/* STEP 2: Select All Your Gift Files (Ctrl+A) or Full Folder -> Instant Zero-Copy Link */}
          <section
            id="step1LocalFolderCard"
            onDragOver={(e) => {
              e.preventDefault();
              e.stopPropagation();
              setIsLibraryDragOver(true);
            }}
            onDragLeave={(e) => {
              e.preventDefault();
              e.stopPropagation();
              setIsLibraryDragOver(false);
            }}
            onDrop={async (e) => {
              e.preventDefault();
              e.stopPropagation();
              setIsLibraryDragOver(false);
              if (e.dataTransfer) {
                const allowedExts = expandCollectionExtsForFormats(selectedImportFormatsRef.current);
                setFolderDiscoveryProgress({ scanned: 0, matched: 0 });
                let lastDropDiscEmit = 0;
                const collected = await collectFilesFromDataTransfer(e.dataTransfer, {
                  allowedExts,
                  onProgress: (scanned, matched) => {
                    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
                    if (now - lastDropDiscEmit >= 180) {
                      lastDropDiscEmit = now;
                      setFolderDiscoveryProgress({ scanned, matched });
                    }
                  },
                });
                setFolderDiscoveryProgress(null);
                if (collected.length > 0) {
                  await ingestSelectedGiftEntries(collected);
                } else {
                  const selectedLabel =
                    selectedImportFormatsRef.current.length > 0
                      ? selectedImportFormatsRef.current.join(' / ')
                      : isAr
                        ? 'الهدايا'
                        : 'supported';
                  setFolderStatusMsg({
                    type: 'err',
                    text: isAr
                      ? `لم يتم العثور على ملفات (${selectedLabel}) ضمن الملفات المسحوبة.`
                      : `No matching (${selectedLabel}) files found in dropped items.`,
                  });
                }
              }
            }}
            style={{
              background: isLibraryDragOver
                ? 'rgba(124, 92, 255, 0.14)'
                : 'rgba(18, 19, 30, 0.92)',
              border:
                browserItems.length > 0
                  ? '1px solid rgba(16, 185, 129, 0.45)'
                  : '1px solid rgba(124, 92, 255, 0.45)',
              borderRadius: '16px',
              padding: '18px',
              display: 'flex',
              flexDirection: 'column',
              gap: '12px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px', flexWrap: 'wrap' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span
                  style={{
                    width: '26px',
                    height: '26px',
                    borderRadius: '99px',
                    background: 'linear-gradient(135deg, #7c5cff, #5b21b6)',
                    color: '#fff',
                    display: 'grid',
                    placeItems: 'center',
                    fontSize: '12px',
                    fontWeight: 900,
                  }}
                >
                  2
                </span>
                <h2 style={{ margin: 0, fontSize: '15px', fontWeight: 900, color: '#fff' }}>
                  {isAr
                    ? 'حدد ملفات الهدايا من جهازك (تعريف فوري حتى 100,000 ملف)'
                    : 'Select Your Gift Files (Instant 100,000+ Definition)'}
                </h2>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                {browserItems.length > 0 && !indexingProgress && refPayloads.length === 0 && (
                  <button
                    type="button"
                    id="preScanVisualIndexBtn"
                    onClick={() => void startBackgroundVisualScanIfNeeded(browserItems, browserFolders, true)}
                    style={{
                      padding: '4px 10px',
                      borderRadius: '8px',
                      border: '1px solid rgba(124, 92, 255, 0.45)',
                      background: 'rgba(124, 92, 255, 0.14)',
                      color: '#ddd6fe',
                      fontSize: '11px',
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    ⚡ {isAr ? 'تجهيز بصري مسبق (اختياري)' : 'Pre-Index Visuals'}
                  </button>
                )}
                {browserItems.length > 0 && (
                  <button
                    type="button"
                    onClick={handleClearAllSavedFiles}
                    style={{
                      padding: '4px 10px',
                      borderRadius: '8px',
                      border: '1px solid rgba(239, 68, 68, 0.35)',
                      background: 'rgba(239, 68, 68, 0.1)',
                      color: '#fca5a5',
                      fontSize: '11px',
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    🗑️ {isAr ? 'مسح المحفوظ' : 'Clear Saved'}
                  </button>
                )}
              </div>
            </div>

            {/* Selective Import Format Controls BEFORE selecting/dropping files */}
            <div
              id="importFormatFilterBar"
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: '7px',
                padding: '10px 12px',
                borderRadius: '10px',
                background: 'rgba(11, 14, 26, 0.78)',
                border: '1px solid rgba(148, 163, 184, 0.18)',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
                <span style={{ fontSize: '11.5px', fontWeight: 800, color: '#cbd5e1' }}>
                  {isAr
                    ? '🎯 حدد الصيغ المطلوب استدعاؤها فقط أثناء الرفع (لتجاهل الباقي والحصول على أقصى سرعة):'
                    : '🎯 Choose formats to import exclusively before selecting (skips unwanted files):'}
                </span>
                <span style={{ fontSize: '11px', fontWeight: 700, color: selectedImportFormats.length > 0 ? '#6ee7b7' : '#94a3b8' }}>
                  {selectedImportFormats.length === 0
                    ? isAr
                      ? 'المفعّل: كل الصيغ'
                      : 'Active: All Formats'
                    : isAr
                      ? `المفعّل فقط: ${selectedImportFormats.join(' + ')}`
                      : `Active Only: ${selectedImportFormats.join(' + ')}`}
                </span>
              </div>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                <button
                  type="button"
                  data-import-format="ALL"
                  onClick={() => toggleImportFormat('ALL')}
                  style={{
                    padding: '5px 10px',
                    borderRadius: '8px',
                    border:
                      selectedImportFormats.length === 0
                        ? '1px solid rgba(16, 185, 129, 0.65)'
                        : '1px solid #2b2d42',
                    background:
                      selectedImportFormats.length === 0
                        ? 'rgba(16, 185, 129, 0.18)'
                        : '#121524',
                    color: selectedImportFormats.length === 0 ? '#6ee7b7' : '#cbd5e1',
                    fontSize: '11px',
                    fontWeight: 800,
                    cursor: 'pointer',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {isAr ? 'كل الصيغ' : 'All'}
                </button>
                {IMPORT_FORMAT_GROUPS.map((fmt) => {
                  const active = selectedImportFormats.includes(fmt.key);
                  return (
                    <button
                      key={fmt.key}
                      type="button"
                      data-import-format={fmt.key}
                      onClick={() => toggleImportFormat(fmt.key)}
                      style={{
                        padding: '5px 10px',
                        borderRadius: '8px',
                        border: active
                          ? '1px solid rgba(124, 92, 255, 0.85)'
                          : '1px solid #2b2d42',
                        background: active
                          ? 'rgba(124, 92, 255, 0.28)'
                          : '#121524',
                        color: active ? '#ffffff' : '#94a3b8',
                        fontSize: '11px',
                        fontWeight: 800,
                        cursor: 'pointer',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {isAr ? fmt.labelAr : fmt.labelEn}
                    </button>
                  );
                })}
              </div>
              {selectedImportFormats.length > 0 && (
                <div style={{ fontSize: '10.5px', color: '#94a3b8' }}>
                  {isAr
                    ? `💡 لأقصى سرعة داخل مجلد فيه آلاف الملفات: اضغط "تحديد ملفات (${selectedImportFormats.join(' / ')})" ثم Ctrl+A ليقوم نظام الجهاز بإظهار الصيغ المحددة فقط فوراً.`
                    : `💡 Fastest tip for huge folders: click "Select (${selectedImportFormats.join(' / ')}) Files" then Ctrl+A so your OS dialog filters out unwanted files before browser import.`}
                </div>
              )}
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '10px' }}>
              <label
                id="pickMultiGiftFilesLabel"
                htmlFor="giftFilesMultiPicker"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '8px',
                  padding: '11px 14px',
                  borderRadius: '11px',
                  background: 'linear-gradient(135deg, #7c5cff, #5b21b6)',
                  color: '#fff',
                  fontSize: '12.5px',
                  fontWeight: 900,
                  cursor: 'pointer',
                  boxShadow: '0 4px 14px rgba(124, 92, 255, 0.35)',
                  textAlign: 'center',
                }}
              >
                <span>📄</span>
                <span>
                  {selectedImportFormats.length > 0
                    ? isAr
                      ? `تحديد ملفات (${selectedImportFormats.join(' / ')})`
                      : `Select (${selectedImportFormats.join(' / ')}) Files`
                    : isAr
                      ? 'تحديد ملفات الهدايا (Ctrl+A لكل الصيغ)'
                      : 'Select Gift Files (Ctrl+A All Formats)'}
                </span>
              </label>

              <label
                id="pickBrowserLocalFolderBtn"
                htmlFor="giftFolderMultiPicker"
                onClick={handlePickEntireFolder}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '8px',
                  padding: '11px 14px',
                  borderRadius: '11px',
                  border: '1px solid rgba(124, 92, 255, 0.55)',
                  background: 'rgba(124, 92, 255, 0.16)',
                  color: '#e2e8f0',
                  fontSize: '12.5px',
                  fontWeight: 800,
                  cursor: 'pointer',
                  textAlign: 'center',
                }}
              >
                <span>📁</span>
                <span>
                  {selectedImportFormats.length > 0
                    ? isAr
                      ? `استدعاء (${selectedImportFormats.join(' / ')}) من مجلد كامل`
                      : `Pick (${selectedImportFormats.join(' / ')}) Folder`
                    : isAr
                      ? 'أو اختيار مجلد هدايا كامل'
                      : 'Or Select Entire Gifts Folder'}
                </span>
              </label>
            </div>

            {folderDiscoveryProgress && (
              <div
                style={{
                  background: '#0d0f1a',
                  border: '1px solid rgba(124, 92, 255, 0.4)',
                  borderRadius: '10px',
                  padding: '9px 12px',
                  fontSize: '12px',
                  fontWeight: 700,
                  color: '#ddd6fe',
                }}
              >
                {isAr
                  ? `⚡ جاري قراءة وتعريف المسارات... تم رصد ${folderDiscoveryProgress.matched.toLocaleString()} ملف مطابق (من أصل ${folderDiscoveryProgress.scanned.toLocaleString()} عنصر)`
                  : `⚡ Discovering files... ${folderDiscoveryProgress.matched.toLocaleString()} matched (${folderDiscoveryProgress.scanned.toLocaleString()} scanned)`}
              </div>
            )}

            {indexingProgress && (
              <div
                style={{
                  background: '#0d0f1a',
                  border: '1px solid rgba(124, 92, 255, 0.45)',
                  borderRadius: '10px',
                  padding: '10px 12px',
                  fontSize: '12px',
                  color: '#c4b5fd',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '6px',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                  <span>
                    🚀 {isAr ? 'الفحص البصري المتوازي السريع:' : 'Parallel visual scan:'}{' '}
                    <b>
                      {indexingProgress.done.toLocaleString()}/{indexingProgress.total.toLocaleString()}
                    </b>
                  </span>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <span style={{ color: '#94a3b8', fontSize: '11px' }}>{indexingProgress.fileName}</span>
                    <button
                      type="button"
                      onClick={() => {
                        stopVisualScanRef.current = true;
                        activeScanRunIdRef.current++;
                        isScanningVisualRef.current = false;
                        setIndexingProgress(null);
                      }}
                      style={{
                        padding: '2px 8px',
                        borderRadius: '6px',
                        border: '1px solid rgba(245, 158, 11, 0.5)',
                        background: 'rgba(245, 158, 11, 0.15)',
                        color: '#fde047',
                        fontSize: '10.5px',
                        fontWeight: 800,
                        cursor: 'pointer',
                      }}
                    >
                      ⏹️ {isAr ? 'اكتفاء بالنتائج الحالية' : 'Stop Scan'}
                    </button>
                  </div>
                </div>
                <div
                  style={{
                    height: '6px',
                    borderRadius: '99px',
                    background: '#1e2030',
                    overflow: 'hidden',
                  }}
                >
                  <div
                    style={{
                      width: `${Math.min(100, Math.round((indexingProgress.done / Math.max(1, indexingProgress.total)) * 100))}%`,
                      height: '100%',
                      background: 'linear-gradient(90deg, #7c5cff, #10b981)',
                    }}
                  />
                </div>
              </div>
            )}

            {folderStatusMsg && (
              <div
                style={{
                  fontSize: '12px',
                  fontWeight: 700,
                  color: folderStatusMsg.type === 'ok' ? '#6ee7b7' : '#fca5a5',
                  background:
                    folderStatusMsg.type === 'ok'
                      ? 'rgba(16, 185, 129, 0.12)'
                      : 'rgba(239, 68, 68, 0.12)',
                  border:
                    folderStatusMsg.type === 'ok'
                      ? '1px solid rgba(16, 185, 129, 0.4)'
                      : '1px solid rgba(239, 68, 68, 0.4)',
                  borderRadius: '8px',
                  padding: '8px 10px',
                }}
              >
                {folderStatusMsg.text}
              </div>
            )}

            {browserFolders.length === 0 ? (
              <div
                style={{
                  flex: 1,
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'center',
                  alignItems: 'center',
                  textAlign: 'center',
                  gap: '6px',
                  border: '1px dashed #334155',
                  borderRadius: '12px',
                  padding: '14px',
                  background: 'rgba(11, 14, 26, 0.6)',
                }}
              >
                <div style={{ fontSize: '22px' }}>🎁</div>
                <div style={{ fontSize: '12px', color: '#cbd5e1', lineHeight: 1.6 }}>
                  {isAr
                    ? 'اختر الصيغ المطلوبة أعلاه ثم اضغط "تحديد ملفات الهدايا" أو اسحب المجلد هنا — يتم تعريف 100,000 ملف في ثانية بدون رفع!'
                    : 'Pick formats above then click "Select Gift Files" or drop folders here — defines 100,000+ files in <1s without uploading!'}
                </div>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {browserFolders.map((f) => {
                  const fmtSummary = f.formatCounts
                    ? Object.entries(f.formatCounts)
                        .sort((a, b) => b[1] - a[1])
                        .slice(0, 12)
                        .map(([fmt, cnt]) => `${fmt}: ${cnt.toLocaleString()}`)
                        .join(' · ')
                    : '';
                  return (
                    <div
                      key={f.id}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '8px',
                        padding: '8px 12px',
                        borderRadius: '10px',
                        background: '#111320',
                        border: '1px solid rgba(16, 185, 129, 0.35)',
                        fontSize: '12px',
                      }}
                    >
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', minWidth: 0 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
                          <span>💾</span>
                          <span
                            style={{
                              fontWeight: 800,
                              color: '#fff',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              whiteSpace: 'nowrap',
                            }}
                          >
                            {f.name}
                          </span>
                          <span
                            style={{
                              color: '#6ee7b7',
                              fontSize: '11.5px',
                              fontWeight: 800,
                              fontVariantNumeric: 'tabular-nums',
                              whiteSpace: 'nowrap',
                            }}
                          >
                            · {f.fileCount.toLocaleString()} {isAr ? 'ملف معرّف' : 'files defined'}
                          </span>
                        </div>
                        {fmtSummary && (
                          <div style={{ fontSize: '10.5px', color: '#94a3b8', fontVariantNumeric: 'tabular-nums' }}>
                            {fmtSummary}
                          </div>
                        )}
                      </div>
                      <button
                        type="button"
                        aria-label={`Remove ${f.name}`}
                        onClick={() => handleRemoveBrowserFolder(f.id)}
                        style={{
                          padding: '3px 8px',
                          borderRadius: '7px',
                          border: '1px solid rgba(239, 68, 68, 0.35)',
                          background: 'rgba(239, 68, 68, 0.1)',
                          color: '#fca5a5',
                          fontSize: '12px',
                          fontWeight: 900,
                          cursor: 'pointer',
                        }}
                      >
                        ×
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>

        {/* Optional Windows Desktop Agent Collapsible Drawer */}
        {agentDrawerOpen && (
          <section
            id="optionalDesktopAgentDrawer"
            style={{
              background: 'rgba(16, 17, 29, 0.96)',
              border: '1px solid rgba(124, 92, 255, 0.35)',
              borderRadius: '16px',
              padding: '18px',
              display: 'flex',
              flexDirection: 'column',
              gap: '12px',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
              <div>
                <h3 style={{ margin: 0, fontSize: '14.5px', fontWeight: 900, color: '#fff' }}>
                  🪟 {isAr ? 'برنامج ويندوز المساعد (اختياري لفتح المجلد في Explorer تلقائياً)' : 'Optional Windows 10/11 Desktop Agent'}
                </h3>
                <p style={{ margin: '4px 0 0', fontSize: '12px', color: '#94a3b8' }}>
                  {isAr
                    ? 'البحث المباشر يعمل في المتصفح بدون أي برامج. هذا البرنامج اختياري فقط إذا أردت فتح موقع الملف داخل Windows Explorer بضغطة زر.'
                    : 'Browser search works directly without any install. This optional helper lets you reveal files directly in Windows Explorer.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => refreshAgentState()}
                style={{
                  padding: '6px 12px',
                  borderRadius: '8px',
                  border: '1px solid #334155',
                  background: '#161826',
                  color: '#cbd5e1',
                  fontSize: '11.5px',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                🔄 {isAr ? 'فحص الاتصال' : 'Check Status'}
              </button>
            </div>

            {connState === 'disconnected' && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center' }}>
                <button
                  type="button"
                  id="downloadWindowsBatchInstallerBtn"
                  onClick={() =>
                    downloadTextFile(
                      'Install-SVGA520-LocalAgent.bat',
                      generateWindowsBatchInstaller(),
                      'application/bat;charset=utf-8'
                    )
                  }
                  style={{
                    padding: '8px 14px',
                    borderRadius: '9px',
                    border: '1px solid rgba(124, 92, 255, 0.5)',
                    background: 'rgba(124, 92, 255, 0.16)',
                    color: '#ddd6fe',
                    fontSize: '12px',
                    fontWeight: 800,
                    cursor: 'pointer',
                  }}
                >
                  ⬇️ {isAr ? 'تحميل مثبّت ويندوز (.bat)' : 'Download Windows Installer (.bat)'}
                </button>
                <button
                  type="button"
                  id="downloadPowerShellAgentScriptBtn"
                  onClick={() =>
                    downloadTextFile(
                      'SVGA520Agent.ps1',
                      generateWindowsPowerShellAgentScript(),
                      'text/plain;charset=utf-8'
                    )
                  }
                  style={{
                    padding: '8px 14px',
                    borderRadius: '9px',
                    border: '1px solid #334155',
                    background: '#141522',
                    color: '#cbd5e1',
                    fontSize: '12px',
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  📄 {isAr ? 'تحميل ملف PowerShell (.ps1)' : 'Download (.ps1)'}
                </button>
              </div>
            )}

            {connState === 'needs_pairing' && (
              <form
                onSubmit={handlePairSubmit}
                style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}
              >
                <input
                  id="agentPairingPinInput"
                  type="text"
                  value={pairingInput}
                  onChange={(e) => setPairingInput(e.target.value)}
                  placeholder={isAr ? 'أدخل كود الربط (6 أرقام)' : 'Enter 6-digit Pairing PIN'}
                  style={{
                    padding: '8px 12px',
                    borderRadius: '9px',
                    border: '1px solid #334155',
                    background: '#0b0e1a',
                    color: '#fff',
                    fontSize: '12.5px',
                  }}
                />
                <button
                  type="submit"
                  id="submitAgentPairingBtn"
                  disabled={pairingBusy}
                  style={{
                    padding: '8px 16px',
                    borderRadius: '9px',
                    border: 0,
                    background: 'linear-gradient(135deg, #7c5cff, #5b21b6)',
                    color: '#fff',
                    fontSize: '12px',
                    fontWeight: 800,
                    cursor: 'pointer',
                  }}
                >
                  {isAr ? 'تأكيد الربط' : 'Pair'}
                </button>
                {pairingError && <span style={{ color: '#fca5a5', fontSize: '12px' }}>{pairingError}</span>}
              </form>
            )}

            {connState === 'connected' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
                  <button
                    type="button"
                    id="pickNativeFolderBtn"
                    disabled={agentFolderBusy}
                    onClick={handlePickAgentFolder}
                    style={{
                      padding: '7px 14px',
                      borderRadius: '9px',
                      border: 0,
                      background: 'linear-gradient(135deg, #7c5cff, #5b21b6)',
                      color: '#fff',
                      fontSize: '12px',
                      fontWeight: 800,
                      cursor: 'pointer',
                    }}
                  >
                    📁 {isAr ? '+ اختيار مجلد في ويندوز' : '+ Pick Windows Folder'}
                  </button>
                  <form onSubmit={handleAddAgentFolderPath} style={{ display: 'flex', gap: '6px', flex: 1, minWidth: '220px' }}>
                    <input
                      id="manualFolderPathInput"
                      type="text"
                      value={manualFolderInput}
                      onChange={(e) => setManualFolderInput(e.target.value)}
                      placeholder="D:\Gifts\SVGA"
                      style={{
                        flex: 1,
                        padding: '7px 10px',
                        borderRadius: '8px',
                        border: '1px solid #2b2d42',
                        background: '#0b0e1a',
                        color: '#fff',
                        fontSize: '12px',
                      }}
                    />
                    <button
                      type="submit"
                      id="addFolderPathBtn"
                      style={{
                        padding: '7px 12px',
                        borderRadius: '8px',
                        border: '1px solid rgba(16, 185, 129, 0.5)',
                        background: 'rgba(16, 185, 129, 0.14)',
                        color: '#6ee7b7',
                        fontSize: '11.5px',
                        fontWeight: 800,
                        cursor: 'pointer',
                      }}
                    >
                      + {isAr ? 'إضافة' : 'Add'}
                    </button>
                  </form>
                  <button
                    type="button"
                    onClick={() => {
                      saveAgentToken('');
                      setToken('');
                      refreshAgentState('');
                    }}
                    style={{
                      padding: '7px 10px',
                      borderRadius: '8px',
                      border: '1px solid rgba(239, 68, 68, 0.35)',
                      background: 'rgba(239, 68, 68, 0.1)',
                      color: '#fca5a5',
                      fontSize: '11.5px',
                      cursor: 'pointer',
                    }}
                  >
                    {isAr ? 'فصل' : 'Disconnect'}
                  </button>
                </div>
                {agentFolders.length > 0 && (
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                    {agentFolders.map((af) => (
                      <span
                        key={af.path}
                        dir="ltr"
                        style={{
                          padding: '4px 10px',
                          borderRadius: '8px',
                          background: '#0b0e1a',
                          border: '1px solid #2b2d42',
                          fontSize: '11.5px',
                          color: '#cbd5e1',
                        }}
                      >
                        📁 {af.path} ({af.fileCount})
                      </span>
                    ))}
                  </div>
                )}
              </div>
            )}
          </section>
        )}

        {searchError && (
          <div style={{ color: '#fca5a5', fontSize: '12.5px', fontWeight: 700 }}>⚠️ {searchError}</div>
        )}
        {actionMsg && (
          <div style={{ color: '#6ee7b7', fontSize: '12.5px', fontWeight: 700 }}>{actionMsg}</div>
        )}

        {/* FINAL INSPECTION RESULT SUMMARY & VERIFIED 100% EXACT MATCH SPOTLIGHT */}
        {topBannerSummaryData && (() => {
          const {
            allDisplayPairs,
            summaryData,
            matchedOnlyPairs,
            unmatchedOnlyPairs,
            filteredPairs,
            visiblePairs,
            totalSearchedDisplay,
          } = topBannerSummaryData;
          return (
          <section
            data-testid="top-gift-match-banner"
            style={{
              background:
                summaryData.matchedRefsCount > 0
                  ? 'linear-gradient(135deg, rgba(16, 185, 129, 0.16) 0%, rgba(245, 158, 11, 0.14) 50%, rgba(124, 92, 255, 0.18) 100%)'
                  : 'linear-gradient(135deg, rgba(124, 92, 255, 0.14) 0%, rgba(245, 158, 11, 0.12) 100%)',
              border:
                summaryData.matchedRefsCount > 0
                  ? '2px solid rgba(250, 204, 21, 0.72)'
                  : '2px solid rgba(124, 92, 255, 0.5)',
              borderRadius: '18px',
              padding: '16px 20px',
              display: 'flex',
              flexDirection: 'column',
              gap: '14px',
              boxShadow: '0 12px 34px rgba(16, 185, 129, 0.18)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span style={{ fontSize: '20px' }}>{summaryData.matchedRefsCount > 0 ? '👑' : '📊'}</span>
                <h3 style={{ margin: 0, fontSize: '16px', fontWeight: 900, color: '#fef08a' }}>
                  {isAr
                    ? `النتيجة النهائية للفحص: ${summaryData.matchedRefsCount} ملف صحيح مطابق من أصل ${summaryData.totalUploadedRefs}`
                    : `Final Scan Result: ${summaryData.matchedRefsCount} Matched Gift Files out of ${summaryData.totalUploadedRefs}`}
                </h3>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                {summaryData.uniqueMatchedFiles.length > 0 && (
                  <button
                    type="button"
                    onClick={handleDownloadAllMatchedZip}
                    style={{
                      padding: '5px 12px',
                      borderRadius: '99px',
                      border: 0,
                      background: 'linear-gradient(135deg, #f59e0b, #d97706)',
                      color: '#052e16',
                      fontSize: '11.5px',
                      fontWeight: 900,
                      cursor: 'pointer',
                    }}
                  >
                    📦{' '}
                    {isAr
                      ? `تنزيل كل الملفات الصحيحة ZIP (${summaryData.uniqueMatchedFiles.length})`
                      : `Download All Matched ZIP (${summaryData.uniqueMatchedFiles.length})`}
                  </button>
                )}
                <span
                  style={{
                    padding: '4px 11px',
                    borderRadius: '99px',
                    background:
                      summaryData.matchedRefsCount > 0
                        ? 'linear-gradient(135deg, #10b981, #059669)'
                        : 'rgba(245, 158, 11, 0.25)',
                    color: '#fff',
                    fontSize: '11.5px',
                    fontWeight: 900,
                  }}
                >
                  {summaryData.matchedRefsCount > 0
                    ? `✓ ${isAr ? 'علامة التطابق المؤكد' : 'Verified Match Seal'}`
                    : isAr
                      ? 'اكتمل الفحص'
                      : 'Scan Complete'}
                </span>
              </div>
            </div>

            {/* 4 Final Inspection Result Metric Cards */}
            <div
              data-testid="final-batch-summary-metrics"
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
                gap: '10px',
              }}
            >
              <div
                style={{
                  background: 'rgba(11, 13, 24, 0.82)',
                  border: '1px solid rgba(124, 92, 255, 0.4)',
                  borderRadius: '12px',
                  padding: '10px 12px',
                }}
              >
                <div style={{ fontSize: '11px', color: '#94a3b8', fontWeight: 700 }}>
                  {isAr ? 'إجمالي الصور المرفوعة' : 'Uploaded References'}
                </div>
                <div style={{ fontSize: '20px', fontWeight: 900, color: '#ffffff', marginTop: '2px' }}>
                  {summaryData.totalUploadedRefs.toLocaleString()}
                </div>
              </div>

              <div
                style={{
                  background: 'rgba(16, 185, 129, 0.14)',
                  border: '1px solid rgba(16, 185, 129, 0.55)',
                  borderRadius: '12px',
                  padding: '10px 12px',
                }}
              >
                <div style={{ fontSize: '11px', color: '#6ee7b7', fontWeight: 800 }}>
                  {isAr ? 'عدد الملفات الصحيحة المطابقة' : 'Correct Matched Files'}
                </div>
                <div style={{ fontSize: '20px', fontWeight: 900, color: '#a7f3d0', marginTop: '2px' }}>
                  {summaryData.matchedRefsCount.toLocaleString()}{' '}
                  <span style={{ fontSize: '11px', fontWeight: 700, color: '#6ee7b7' }}>
                    {isAr
                      ? `(تطابق 100%: ${summaryData.exactRefsCount} • فريدة: ${summaryData.uniqueMatchedFiles.length})`
                      : `(Exact: ${summaryData.exactRefsCount} • Unique: ${summaryData.uniqueMatchedFiles.length})`}
                  </span>
                </div>
              </div>

              <div
                style={{
                  background:
                    summaryData.unmatchedRefsCount > 0
                      ? 'rgba(245, 158, 11, 0.12)'
                      : 'rgba(11, 13, 24, 0.82)',
                  border:
                    summaryData.unmatchedRefsCount > 0
                      ? '1px solid rgba(245, 158, 11, 0.45)'
                      : '1px solid #2b2d42',
                  borderRadius: '12px',
                  padding: '10px 12px',
                }}
              >
                <div style={{ fontSize: '11px', color: '#fde047', fontWeight: 700 }}>
                  {isAr ? 'غير مطابقة / لم يُعثر عليها' : 'Unmatched References'}
                </div>
                <div style={{ fontSize: '20px', fontWeight: 900, color: '#fef08a', marginTop: '2px' }}>
                  {summaryData.unmatchedRefsCount.toLocaleString()}
                </div>
              </div>

              <div
                style={{
                  background: 'rgba(11, 13, 24, 0.82)',
                  border: '1px solid #2b2d42',
                  borderRadius: '12px',
                  padding: '10px 12px',
                }}
              >
                <div style={{ fontSize: '11px', color: '#94a3b8', fontWeight: 700 }}>
                  {isAr ? 'ملفات المكتبة المفحوصة' : 'Library Files Scanned'}
                </div>
                <div style={{ fontSize: '20px', fontWeight: 900, color: '#ddd6fe', marginTop: '2px' }}>
                  {totalSearchedDisplay.toLocaleString()}
                </div>
              </div>
            </div>

            {/* Filter Tabs: All / Correct Matches / Unmatched */}
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
              {(
                [
                  {
                    id: 'ALL' as const,
                    label: isAr
                      ? `الكل (${allDisplayPairs.length})`
                      : `All (${allDisplayPairs.length})`,
                  },
                  {
                    id: 'MATCHED' as const,
                    label: isAr
                      ? `✓ المطابقة الصحيحة (${matchedOnlyPairs.length})`
                      : `✓ Matched (${matchedOnlyPairs.length})`,
                  },
                  {
                    id: 'UNMATCHED' as const,
                    label: isAr
                      ? `⚠️ لم يُعثر عليها (${unmatchedOnlyPairs.length})`
                      : `⚠️ Unmatched (${unmatchedOnlyPairs.length})`,
                  },
                ]
              ).map((tab) => {
                const active = pairStatusFilter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      setPairStatusFilter(tab.id);
                      setVisiblePairsLimit(40);
                    }}
                    style={{
                      padding: '5px 12px',
                      borderRadius: '8px',
                      border: active
                        ? '1px solid #10b981'
                        : '1px solid rgba(148, 163, 184, 0.25)',
                      background: active ? 'rgba(16, 185, 129, 0.22)' : 'rgba(11, 13, 24, 0.72)',
                      color: active ? '#6ee7b7' : '#cbd5e1',
                      fontSize: '11.5px',
                      fontWeight: 800,
                      cursor: 'pointer',
                    }}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {visiblePairs.map((pair, pIdx) => {
                const m = pair.match;
                const rowKey = `${getRefUniqueKey(pair.refPayload, pIdx)}::${m?.id || 'unmatched'}::${pIdx}`;
                return (
                  <MatchedPairRow
                    key={rowKey}
                    pair={pair}
                    pIdx={pIdx}
                    isAr={isAr}
                    strictRequiredOnly={strictRequiredOnly}
                    onBroadenSearch={() => setStrictRequiredOnly(false)}
                    onPreview={handleOpenPreviewModal}
                    onSeekRef={seekReferenceVideoTo}
                    onDownload={handleDownloadCopy}
                    onConverter={handleLoadIntoConverter}
                    onSvgaEditor={handleLoadIntoSvgaEditor}
                  />
                );
              })}
              {filteredPairs.length > visiblePairsLimit && (
                <div style={{ display: 'flex', justifyContent: 'center', marginTop: '4px' }}>
                  <button
                    type="button"
                    onClick={() => setVisiblePairsLimit((c) => c + 40)}
                    style={{
                      padding: '8px 16px',
                      borderRadius: '10px',
                      border: '1px solid rgba(250, 204, 21, 0.55)',
                      background: 'rgba(245, 158, 11, 0.14)',
                      color: '#fef08a',
                      fontSize: '12px',
                      fontWeight: 800,
                      cursor: 'pointer',
                    }}
                  >
                    {isAr
                      ? `عرض المزيد من النتائج (${(filteredPairs.length - visiblePairsLimit).toLocaleString()} متبقية)`
                      : `Show More Results (${filteredPairs.length - visiblePairsLimit} remaining)`}
                  </button>
                </div>
              )}
            </div>
          </section>
          );
        })()}

        {/* All Search Results Grid with Signature Exact-Match Highlight Ribbon */}
        <section style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
              <h3 style={{ margin: 0, fontSize: '15px', fontWeight: 900, color: '#fff' }}>
                {strictRequiredOnly
                  ? isAr
                    ? 'ملفات الهدايا المطلوبة المطابقة فقط'
                    : 'Required Matching Gift Files Only'
                  : isAr
                    ? 'جميع ملفات الهدايا المطابقة من جهازك'
                    : 'All Matching Gift Files From Your Device'}
                {searchMeta && (
                  <span style={{ fontSize: '12px', fontWeight: 600, color: '#a78bfa', marginInlineStart: '10px' }}>
                    {isAr
                      ? `(${searchResults.length} ملف مطابق من أصل ${searchMeta.searchedCount.toLocaleString()} • ${searchMeta.durationMs}ms)`
                      : `(${searchResults.length} matches from ${searchMeta.searchedCount.toLocaleString()} files • ${searchMeta.durationMs}ms)`}
                  </span>
                )}
              </h3>
              {indexingProgress && (
                <span
                  style={{
                    padding: '3px 9px',
                    borderRadius: '99px',
                    background: 'rgba(124, 92, 255, 0.18)',
                    border: '1px solid rgba(124, 92, 255, 0.45)',
                    color: '#ddd6fe',
                    fontSize: '11px',
                    fontWeight: 700,
                  }}
                >
                  ⏳ {isAr ? `فحص في الخلفية (${indexingProgress.done}/${indexingProgress.total})` : `Scanning (${indexingProgress.done}/${indexingProgress.total})`}
                </span>
              )}
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              {searchResults.length > 0 && (
                <button
                  type="button"
                  onClick={() => setDeselectedGiftIds(new Set())}
                  style={{
                    padding: '6px 11px',
                    borderRadius: '8px',
                    border: '1px solid rgba(16, 185, 129, 0.5)',
                    background: 'rgba(16, 185, 129, 0.14)',
                    color: '#6ee7b7',
                    fontSize: '11.5px',
                    fontWeight: 800,
                    cursor: 'pointer',
                  }}
                >
                  ✓ {isAr ? 'تحديد المطلوب 100%' : 'Select All Required 100%'}
                </button>
              )}
              {selectedExportItems.length > 0 && (manualSelectedGiftIds.size > 0 || deselectedGiftIds.size > 0) && (
                <button
                  type="button"
                  onClick={() => downloadItemsAsZip(selectedExportItems, 'Selected-Gifts')}
                  style={{
                    padding: '7px 14px',
                    borderRadius: '9px',
                    border: 0,
                    background: 'linear-gradient(135deg, #f59e0b, #d97706)',
                    color: '#052e16',
                    fontSize: '12px',
                    fontWeight: 900,
                    cursor: 'pointer',
                  }}
                >
                  📦{' '}
                  {isAr
                    ? `تنزيل المختار ZIP (${selectedExportItems.length})`
                    : `Download Selected ZIP (${selectedExportItems.length})`}
                </button>
              )}
              {(finalBatchSummary.uniqueMatchedFiles.length > 0 || searchResults.length > 0) && (
                <button
                  type="button"
                  id="downloadAllMatchedZipBtn"
                  onClick={handleDownloadAllMatchedZip}
                  style={{
                    padding: '7px 14px',
                    borderRadius: '9px',
                    border: 0,
                    background: 'linear-gradient(135deg, #10b981, #059669)',
                    color: '#fff',
                    fontSize: '12px',
                    fontWeight: 900,
                    cursor: 'pointer',
                    boxShadow: '0 4px 12px rgba(16, 185, 129, 0.3)',
                  }}
                >
                  📦{' '}
                  {isAr
                    ? `تنزيل كل المطابقات ZIP (${finalBatchSummary.uniqueMatchedFiles.length || searchResults.length})`
                    : `Download All Matches ZIP (${finalBatchSummary.uniqueMatchedFiles.length || searchResults.length})`}
                </button>
              )}
            </div>
          </div>

          {refPayloads.length > 0 && !hasAnyIndex ? (
            <div
              data-testid="missing-library-cta"
              style={{
                background:
                  'linear-gradient(135deg, rgba(124, 92, 255, 0.16) 0%, rgba(16, 185, 129, 0.14) 100%)',
                border: '2px dashed rgba(16, 185, 129, 0.65)',
                borderRadius: '16px',
                padding: '24px 20px',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                textAlign: 'center',
                gap: '12px',
              }}
            >
              <div style={{ fontSize: '28px' }}>📂✨</div>
              <div style={{ fontSize: '15px', fontWeight: 900, color: '#ffffff' }}>
                {isAr
                  ? 'تم تحليل الصورة المرجعية بنجاح — حدد الآن ملفات الهدايا من جهازك لجلب الملف الأصلي وتنزيله!'
                  : 'Reference analyzed! Now select your local gift files/folder to fetch & download the original file.'}
              </div>
              <div style={{ fontSize: '12.5px', color: '#cbd5e1', maxWidth: '640px', lineHeight: 1.6 }}>
                {isAr
                  ? 'اضغط أحد الزرين بالأسفل واختر ملفات الهدايا (.svga / .pag / .vap / .mp4) أو المجلد الكامل من جهازك — سيتم مطابقة الصورة فوراً وإظهار زر تنزيل الملف الأصلي.'
                  : 'Choose your gift files (.svga / .pag / .vap / .mp4) or full folder below to instantly match and download the original file.'}
              </div>
              <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', justifyContent: 'center' }}>
                <label
                  htmlFor="giftFilesMultiPicker"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '7px',
                    padding: '11px 18px',
                    borderRadius: '11px',
                    background: 'linear-gradient(135deg, #10b981, #059669)',
                    color: '#fff',
                    fontSize: '13px',
                    fontWeight: 900,
                    cursor: 'pointer',
                    boxShadow: '0 4px 14px rgba(16, 185, 129, 0.35)',
                  }}
                >
                  📄 {isAr ? 'حدد ملفات الهدايا من جهازك الآن (Ctrl+A)' : 'Select Gift Files Now (Ctrl+A)'}
                </label>
                <label
                  htmlFor="giftFolderMultiPicker"
                  onClick={handlePickEntireFolder}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '7px',
                    padding: '11px 18px',
                    borderRadius: '11px',
                    border: '1px solid rgba(124, 92, 255, 0.65)',
                    background: 'rgba(124, 92, 255, 0.2)',
                    color: '#fff',
                    fontSize: '13px',
                    fontWeight: 800,
                    cursor: 'pointer',
                  }}
                >
                  📁 {isAr ? 'أو اختر مجلد الهدايا بالكامل' : 'Or Select Entire Folder'}
                </label>
              </div>
            </div>
          ) : searchResults.length === 0 ? (
            <div
              style={{
                background: 'rgba(18, 19, 30, 0.65)',
                border: '1px dashed #26273b',
                borderRadius: '14px',
                padding: '28px',
                textAlign: 'center',
                color: '#94a3b8',
                fontSize: '13px',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: '10px',
              }}
            >
              {indexingProgress ? (
                <span>
                  {isAr
                    ? `🔍 جاري الفحص في الخلفية (${indexingProgress.done.toLocaleString()} / ${indexingProgress.total.toLocaleString()}) — ستظهر الهدايا المطلوبة المطابقة فوراً هنا بدون عرض ملفات غير لازمة...`
                    : `🔍 Scanning in background (${indexingProgress.done}/${indexingProgress.total}) — matching required gifts will appear live here...`}
                </span>
              ) : searchMeta ? (
                <>
                  <span>
                    {strictRequiredOnly
                      ? isAr
                        ? 'لم يتم العثور على هدية مطابقة بنسبة عالية داخل هذه الملفات (يتم إخفاء الملفات غير المطلوبة تلقائياً).'
                        : 'No high-confidence gift match found inside these files (unrelated files are hidden).'
                      : isAr
                        ? 'لم يتم العثور على ملفات مطابقة داخل الملفات المحددة.'
                        : 'No matching files found inside selected files.'}
                  </span>
                  {strictRequiredOnly && (
                    <button
                      type="button"
                      onClick={() => setStrictRequiredOnly(false)}
                      style={{
                        padding: '6px 14px',
                        borderRadius: '8px',
                        border: '1px solid rgba(124, 92, 255, 0.5)',
                        background: 'rgba(124, 92, 255, 0.16)',
                        color: '#ddd6fe',
                        fontSize: '11.5px',
                        fontWeight: 800,
                        cursor: 'pointer',
                      }}
                    >
                      {isAr ? 'عرض أقرب الاحتمالات (توسيع البحث)' : 'Show Closest Candidates (Broaden Search)'}
                    </button>
                  )}
                </>
              ) : (
                <span>
                  {isAr
                    ? 'ارفع صورة أو عدة صور أو فيديو الهدية في الخطوة 1، ثم حدد ملفات الهدايا من جهازك في الخطوة 2 ليتم فحصها في الخلفية وإظهار الملفات المطلوبة فقط بنسبة 100%.'
                    : 'Upload your reference image(s) or video in Step 1, then select your local gift files in Step 2 to scan in the background and surface only required matches.'}
                </span>
              )}
            </div>
          ) : (
            <>
              <div
                data-testid="gift-finder-results-grid"
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))',
                gap: '14px',
              }}
            >
              {searchResults.slice(0, visibleResultsLimit).map((item) => {
                const itemKey = `${item.source}::${item.id}`;
                const isWinner =
                  highlightedIds.has(itemKey) ||
                  Boolean(item.isExactMatch) ||
                  item.score >= 95;
                const isSelected100 = !deselectedGiftIds.has(itemKey);
                return (
                  <SearchResultGridCard
                    key={itemKey}
                    item={item}
                    isWinner={isWinner}
                    isSelected100={isSelected100}
                    isAr={isAr}
                    onToggleSelect={toggleMatchedSelection}
                    onPreview={handleOpenPreviewModal}
                    onSeekRef={seekReferenceVideoTo}
                    onDownload={handleDownloadCopy}
                    onConverter={handleLoadIntoConverter}
                    onSvgaEditor={handleLoadIntoSvgaEditor}
                    onOpenExplorer={handleOpenInExplorer}
                  />
                );
              })}
            </div>
            {searchResults.length > visibleResultsLimit && (
              <div style={{ display: 'flex', justifyContent: 'center', marginTop: '6px' }}>
                <button
                  type="button"
                  onClick={() => setVisibleResultsLimit((c) => c + 60)}
                  style={{
                    padding: '9px 18px',
                    borderRadius: '10px',
                    border: '1px solid rgba(124, 92, 255, 0.55)',
                    background: 'rgba(124, 92, 255, 0.16)',
                    color: '#ddd6fe',
                    fontSize: '12.5px',
                    fontWeight: 800,
                    cursor: 'pointer',
                  }}
                >
                  {isAr
                    ? `عرض المزيد من النتائج (${(searchResults.length - visibleResultsLimit).toLocaleString()} متبقية)`
                    : `Show More Results (${searchResults.length - visibleResultsLimit} remaining)`}
                </button>
              </div>
            )}
            </>
          )}
        </section>

        {/* ALL REMAINING UPLOADED LIBRARY FILES (Displayed cleanly underneath the 100%-selected required gifts) */}
        {browserItems.length > 0 && (
          <section
            data-testid="remaining-uploaded-files-section"
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: '12px',
              background: 'rgba(18, 19, 30, 0.72)',
              border: '1px solid #2b2d42',
              borderRadius: '16px',
              padding: '16px 18px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px' }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                  <h3 style={{ margin: 0, fontSize: '15px', fontWeight: 900, color: '#fff' }}>
                    {matchedBrowserIdSet.size > 0 && !showAllUploadedInBottom
                      ? isAr
                        ? `📂 بقية الملفات المرفوعة (${filteredRemainingItems.length.toLocaleString()} من أصل ${browserItems.length.toLocaleString()})`
                        : `📂 Remaining Uploaded Files (${filteredRemainingItems.length.toLocaleString()} of ${browserItems.length.toLocaleString()})`
                      : isAr
                        ? `📂 كل الملفات المرفوعة (${filteredRemainingItems.length.toLocaleString()} ملف)`
                        : `📂 All Uploaded Files (${filteredRemainingItems.length.toLocaleString()})`}
                  </h3>
                  {matchedBrowserIdSet.size > 0 && (
                    <span
                      style={{
                        padding: '3px 9px',
                        borderRadius: '99px',
                        background: 'rgba(16, 185, 129, 0.16)',
                        border: '1px solid rgba(16, 185, 129, 0.45)',
                        color: '#6ee7b7',
                        fontSize: '11px',
                        fontWeight: 800,
                      }}
                    >
                      ✓{' '}
                      {isAr
                        ? `تم اختيار الهدايا المطلوبة بالأعلى بنسبة 100% (${matchedBrowserIdSet.size})`
                        : `${matchedBrowserIdSet.size} Required Gifts Selected 100% Above`}
                    </span>
                  )}
                </div>
                <span style={{ fontSize: '11.5px', color: '#94a3b8' }}>
                  {matchedBrowserIdSet.size > 0
                    ? isAr
                      ? 'الهدايا المطابقة التي تبحث عنها محددة بالأعلى بنسبة 100%، وتظهر هنا بالأسفل بقية الملفات المرفوعة للمعاينة أو التحديد الاختياري.'
                      : 'Your matched gifts are selected 100% above; all remaining uploaded files appear here for inspection or optional export.'
                    : isAr
                      ? 'جميع الملفات المرفوعة من جهازك معروضة هنا — ارفع صورة أو فيديو الهدية في الخطوة 1 ليتم تمييز الهدايا المطلوبة بنسبة 100% بالأعلى.'
                      : 'All your uploaded local files are shown below — upload a reference in Step 1 to isolate required matches at 100% above.'}
                </span>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                {matchedBrowserIdSet.size > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setShowAllUploadedInBottom((v) => !v);
                      setVisibleRemainingLimit(48);
                    }}
                    style={{
                      padding: '6px 11px',
                      borderRadius: '8px',
                      border: '1px solid rgba(124, 92, 255, 0.45)',
                      background: showAllUploadedInBottom ? 'rgba(124, 92, 255, 0.24)' : '#141625',
                      color: '#ddd6fe',
                      fontSize: '11.5px',
                      fontWeight: 800,
                      cursor: 'pointer',
                    }}
                  >
                    {showAllUploadedInBottom
                      ? isAr
                        ? 'عرض البقية فقط'
                        : 'Show Remaining Only'
                      : isAr
                        ? `عرض الكل (${browserItems.length.toLocaleString()})`
                        : `Show All (${browserItems.length.toLocaleString()})`}
                  </button>
                )}

                {manualSelectedGiftIds.size > 0 && (
                  <button
                    type="button"
                    onClick={() => downloadItemsAsZip(selectedExportItems, 'Selected-Gifts')}
                    style={{
                      padding: '6px 12px',
                      borderRadius: '8px',
                      border: 0,
                      background: 'linear-gradient(135deg, #f59e0b, #d97706)',
                      color: '#052e16',
                      fontSize: '11.5px',
                      fontWeight: 900,
                      cursor: 'pointer',
                    }}
                  >
                    📦{' '}
                    {isAr
                      ? `تنزيل المختار ZIP (${selectedExportItems.length})`
                      : `Download Selected ZIP (${selectedExportItems.length})`}
                  </button>
                )}
              </div>
            </div>

            {/* Filter controls for remaining uploaded files */}
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
              <input
                type="text"
                value={remainingFilterText}
                onChange={(e) => {
                  setRemainingFilterText(e.target.value);
                  setVisibleRemainingLimit(48);
                }}
                placeholder={isAr ? 'ابحث بالاسم داخل الملفات المرفوعة...' : 'Filter uploaded files by name...'}
                style={{
                  flex: 1,
                  minWidth: '180px',
                  padding: '8px 12px',
                  borderRadius: '9px',
                  border: '1px solid #2b2d42',
                  background: '#0b0e1a',
                  color: '#fff',
                  fontSize: '12px',
                }}
              />
              {remainingFormatsAvailable.length > 1 && (
                <select
                  value={remainingFormatFilter}
                  onChange={(e) => {
                    setRemainingFormatFilter(e.target.value);
                    setVisibleRemainingLimit(48);
                  }}
                  style={{
                    padding: '8px 12px',
                    borderRadius: '9px',
                    border: '1px solid #2b2d42',
                    background: '#0b0e1a',
                    color: '#e2e8f0',
                    fontSize: '12px',
                    fontWeight: 700,
                  }}
                >
                  <option value="ALL">
                    {isAr ? `كل الصيغ (${baseBottomPool.length})` : `All Formats (${baseBottomPool.length})`}
                  </option>
                  {remainingFormatsAvailable.map((fmt) => (
                    <option key={fmt} value={fmt}>
                      {fmt}
                    </option>
                  ))}
                </select>
              )}
              {manualSelectedGiftIds.size > 0 && (
                <button
                  type="button"
                  onClick={() => setManualSelectedGiftIds(new Set())}
                  style={{
                    padding: '7px 11px',
                    borderRadius: '8px',
                    border: '1px solid rgba(239, 68, 68, 0.35)',
                    background: 'rgba(239, 68, 68, 0.12)',
                    color: '#fca5a5',
                    fontSize: '11.5px',
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  {isAr ? `إلغاء تحديد البقية (${manualSelectedGiftIds.size})` : `Clear Selection (${manualSelectedGiftIds.size})`}
                </button>
              )}
            </div>

            {filteredRemainingItems.length === 0 ? (
              <div
                style={{
                  padding: '16px',
                  borderRadius: '10px',
                  background: 'rgba(11, 14, 26, 0.7)',
                  border: '1px dashed #2b2d42',
                  textAlign: 'center',
                  color: '#94a3b8',
                  fontSize: '12.5px',
                }}
              >
                {matchedBrowserIdSet.size > 0 && !showAllUploadedInBottom && !remainingQueryLower && remainingFormatFilter === 'ALL'
                  ? isAr
                    ? `✓ جميع الملفات المرفوعة (${browserItems.length.toLocaleString()}) مطابقة ومختارة بنسبة 100% بالأعلى.`
                    : `✓ All ${browserItems.length.toLocaleString()} uploaded files matched and are selected 100% above.`
                  : isAr
                    ? 'لا توجد ملفات مطابقة لمرشح البحث الحالي.'
                    : 'No files match the current filter.'}
              </div>
            ) : (
              <>
                <div
                  data-testid="remaining-uploaded-files-grid"
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fill, minmax(230px, 1fr))',
                    gap: '12px',
                  }}
                >
                  {filteredRemainingItems.slice(0, visibleRemainingLimit).map((entry) => {
                    const isMatchedTop = matchedBrowserIdSet.has(entry.id);
                    const key = `browser::${entry.id}`;
                    const isChecked = isMatchedTop ? !deselectedGiftIds.has(key) : manualSelectedGiftIds.has(key);
                    return (
                      <UploadedLibraryGridCard
                        key={key}
                        entry={entry}
                        isMatchedTop={isMatchedTop}
                        isChecked={isChecked}
                        isAr={isAr}
                        onToggleMatched={toggleMatchedSelection}
                        onToggleRemaining={toggleRemainingSelection}
                        onPreview={handleOpenPreviewModal}
                        onDownload={handleDownloadCopy}
                        onConverter={handleLoadIntoConverter}
                        onSvgaEditor={handleLoadIntoSvgaEditor}
                      />
                    );
                  })}
                </div>
                {filteredRemainingItems.length > visibleRemainingLimit && (
                  <div style={{ display: 'flex', justifyContent: 'center', marginTop: '4px' }}>
                    <button
                      type="button"
                      onClick={() => setVisibleRemainingLimit((c) => c + 60)}
                      style={{
                        padding: '8px 16px',
                        borderRadius: '9px',
                        border: '1px solid rgba(124, 92, 255, 0.45)',
                        background: 'rgba(124, 92, 255, 0.14)',
                        color: '#ddd6fe',
                        fontSize: '12px',
                        fontWeight: 800,
                        cursor: 'pointer',
                      }}
                    >
                      {isAr
                        ? `عرض المزيد من بقية الملفات (${(filteredRemainingItems.length - visibleRemainingLimit).toLocaleString()} متبقي)`
                        : `Show More Uploaded Files (${(filteredRemainingItems.length - visibleRemainingLimit).toLocaleString()} remaining)`}
                    </button>
                  </div>
                )}
              </>
            )}
          </section>
        )}
      </div>

      {previewLoading && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 9998,
            background: 'rgba(5, 6, 12, 0.65)',
            display: 'grid',
            placeItems: 'center',
            color: '#fff',
            fontSize: '14px',
            fontWeight: 800,
          }}
        >
          ⏳ {isAr ? 'جاري فتح ومعاينة ملف الهدية...' : 'Opening gift file preview...'}
        </div>
      )}

      {previewModal && (
        <GiftFilePreviewModal
          preview={previewModal}
          isAr={isAr}
          onClose={closePreviewModal}
          onDownload={() => handleDownloadCopy(previewModal.item)}
          onConverter={() => {
            const it = previewModal.item;
            closePreviewModal();
            handleLoadIntoConverter(it);
          }}
          onSvgaEditor={() => {
            const it = previewModal.item;
            closePreviewModal();
            handleLoadIntoSvgaEditor(it);
          }}
        />
      )}
    </div>
  );
};

interface GiftFilePreviewModalProps {
  preview: {
    item: EnrichedSearchResult;
    file: File;
    url: string;
    vapMeta: ReturnType<typeof readMeta>;
    movie?: SvgaMovie | null;
    comparisonRef?: {
      name: string;
      fileType: ReferenceQueryPayload['fileType'];
      previewDataUrl: string;
      videoUrl?: string;
      refTimestampSec?: number;
      libTimestampSec?: number;
      libFrameDataUrl?: string;
    };
  };
  isAr: boolean;
  onClose: () => void;
  onDownload: () => void;
  onConverter: () => void;
  onSvgaEditor: () => void;
}

const GiftFilePreviewModal: React.FC<GiftFilePreviewModalProps> = ({
  preview,
  isAr,
  onClose,
  onDownload,
  onConverter,
  onSvgaEditor,
}) => {
  const movieCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const vapCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const vapVideoRef = useRef<HTMLVideoElement | null>(null);
  const regularVideoRef = useRef<HTMLVideoElement | null>(null);
  const refCompareVideoRef = useRef<HTMLVideoElement | null>(null);
  const svgaJumpFrameRef = useRef<number | null>(null);
  const [paused, setPaused] = useState(false);

  const { item, url, vapMeta, movie, comparisonRef } = preview;
  const ext = (preview.file.name.split('.').pop() || '').toLowerCase();
  const isMovie = Boolean(movie && (movie.sp?.length || 0) > 0);
  const hasVapAlpha = Boolean(
    !isMovie &&
      ((vapMeta?.c && vapMeta?.a && vapMeta.c.length >= 4 && vapMeta.a.length >= 4) ||
        ext === 'vap' ||
        ext === 'yyeva')
  );
  const isVideo =
    !isMovie &&
    (ext === 'mp4' ||
      ext === 'webm' ||
      ext === 'mov' ||
      ext === 'm4v' ||
      ext === 'mkv' ||
      ext === 'vap' ||
      ext === 'yyeva');

  const seekOriginalPlayerTo = (sec?: number) => {
    if (typeof sec !== 'number' || !Number.isFinite(sec)) return;
    const vid = vapVideoRef.current || regularVideoRef.current;
    if (vid) {
      try {
        vid.currentTime = Math.max(0, sec);
      } catch {}
    }
    if (isMovie && movie) {
      const totalFrames = Math.max(1, movie.n || 1);
      const fps = Math.max(5, Math.min(60, movie.fps || 20));
      svgaJumpFrameRef.current = Math.floor(Math.max(0, sec) * fps) % totalFrames;
      setPaused(true);
    }
  };

  // Auto-seek original library video & uploaded comparison video straight to the exact matched moments
  useEffect(() => {
    const libSec = comparisonRef?.libTimestampSec;
    if (typeof libSec !== 'number' || !Number.isFinite(libSec)) return;
    const vid = vapVideoRef.current || regularVideoRef.current;
    if (!vid) return;
    const applySeek = () => {
      try {
        if (Math.abs(vid.currentTime - libSec) > 0.08) {
          vid.currentTime = Math.max(0, libSec);
        }
      } catch {}
    };
    if (vid.readyState >= 1) {
      applySeek();
    } else {
      vid.addEventListener('loadedmetadata', applySeek, { once: true });
      return () => vid.removeEventListener('loadedmetadata', applySeek);
    }
  }, [url, comparisonRef?.libTimestampSec]);

  useEffect(() => {
    const refSec = comparisonRef?.refTimestampSec;
    const rVid = refCompareVideoRef.current;
    if (!rVid || typeof refSec !== 'number' || !Number.isFinite(refSec)) return;
    const applyRefSeek = () => {
      try {
        rVid.currentTime = Math.max(0, refSec);
      } catch {}
    };
    if (rVid.readyState >= 1) {
      applyRefSeek();
    } else {
      rVid.addEventListener('loadedmetadata', applyRefSeek, { once: true });
      return () => rVid.removeEventListener('loadedmetadata', applyRefSeek);
    }
  }, [comparisonRef?.videoUrl, comparisonRef?.refTimestampSec]);

  // Animated SVGA / PAG canvas playback (starts at matched library frame if localized)
  useEffect(() => {
    if (!isMovie || !movie || !movieCanvasRef.current) return;
    let cancelled = false;
    let rafId = 0;
    const canvas = movieCanvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const W = Math.max(1, Math.round(movie.w || 300));
    const H = Math.max(1, Math.round(movie.h || 300));
    canvas.width = W;
    canvas.height = H;

    const bmpMap: Record<string, ImageBitmap> = {};
    const entries = Object.entries(movie.im || {}).filter(([, b]) => b && b.byteLength > 0);
    const totalFrames = Math.max(1, movie.n || 1);
    const fps = Math.max(5, Math.min(60, movie.fps || 20));
    const initialFrameOffset =
      typeof comparisonRef?.libTimestampSec === 'number'
        ? Math.floor(Math.max(0, comparisonRef.libTimestampSec) * fps) % totalFrames
        : 0;
    let startTime = performance.now();
    let lastDrawnIdx = -1;
    let timerId = 0;

    const startLoop = () => {
      if (cancelled) return;
      startTime = performance.now();
      const render = (now: number) => {
        if (cancelled) return;
        if (document.hidden) {
          timerId = window.setTimeout(() => {
            if (!cancelled) rafId = requestAnimationFrame(render);
          }, 250);
          return;
        }
        const jumpIdx = svgaJumpFrameRef.current;
        if (jumpIdx !== null) {
          svgaJumpFrameRef.current = null;
          lastDrawnIdx = -1;
        }
        if (!paused || lastDrawnIdx === -1 || jumpIdx !== null) {
          const elapsedSec = (now - startTime) / 1000;
          const fIdx =
            jumpIdx !== null
              ? jumpIdx % totalFrames
              : paused
                ? Math.max(0, lastDrawnIdx >= 0 ? lastDrawnIdx : initialFrameOffset)
                : (Math.floor(elapsedSec * fps) + initialFrameOffset) % totalFrames;
          if (fIdx !== lastDrawnIdx) {
            lastDrawnIdx = fIdx;
            ctx.setTransform(1, 0, 0, 1, 0, 0);
            ctx.clearRect(0, 0, W, H);
            for (const s of movie.sp || []) {
              const fe: any = s.fr?.[fIdx];
              const bmp = bmpMap[s.key];
              if (!fe || !(fe.a > 0.01) || !bmp) continue;
              ctx.save();
              ctx.globalAlpha = Math.max(0, Math.min(1, fe.a));
              const t = fe.t;
              if (Array.isArray(t)) {
                ctx.transform(t[0] ?? 1, t[1] ?? 0, t[2] ?? 0, t[3] ?? 1, t[4] ?? 0, t[5] ?? 0);
              } else if (t && typeof t === 'object') {
                ctx.transform(t.a ?? 1, t.b ?? 0, t.c ?? 0, t.d ?? 1, t.tx ?? 0, t.ty ?? 0);
              }
              if (fe.clipPath && typeof Path2D !== 'undefined') {
                try {
                  ctx.clip(new Path2D(fe.clipPath));
                } catch {}
              }
              ctx.drawImage(
                bmp,
                fe.x || 0,
                fe.y || 0,
                fe.w || bmp.width || W,
                fe.h || bmp.height || H
              );
              ctx.restore();
            }
          }
        }
        rafId = requestAnimationFrame(render);
      };
      rafId = requestAnimationFrame(render);
    };

    Promise.all(
      entries.map(async ([k, raw]) => {
        try {
          const bmp = await createImageBitmap(new Blob([raw as unknown as BlobPart]));
          if (cancelled) {
            bmp.close?.();
          } else {
            bmpMap[k] = bmp;
          }
        } catch {}
      })
    ).then(startLoop);

    return () => {
      cancelled = true;
      cancelAnimationFrame(rafId);
      if (timerId) clearTimeout(timerId);
      Object.values(bmpMap).forEach((bmp) => {
        try {
          bmp.close?.();
        } catch {}
      });
    };
  }, [isMovie, movie, paused, comparisonRef?.libTimestampSec]);

  // Transparent VAP / YYEVA live alpha-composited canvas synced with <video>
  useEffect(() => {
    if (!hasVapAlpha || !vapVideoRef.current || !vapCanvasRef.current) return;
    let cancelled = false;
    let rafId = 0;
    let timerId = 0;
    let lastVideoTime = -1;
    let hasDrawnOnce = false;
    const video = vapVideoRef.current;
    const outCanvas = vapCanvasRef.current;
    const outCtx = outCanvas.getContext('2d', { willReadFrequently: true });
    const srcCanvas = document.createElement('canvas');
    const srcCtx = srcCanvas.getContext('2d', { willReadFrequently: true });
    if (!outCtx || !srcCtx) return;

    let detectedMeta: ReturnType<typeof readMeta> = vapMeta || null;
    const tick = () => {
      if (cancelled) return;
      if (document.hidden) {
        timerId = window.setTimeout(() => {
          if (!cancelled) rafId = requestAnimationFrame(tick);
        }, 250);
        return;
      }
      if (video.readyState >= 2 && video.videoWidth > 0 && video.videoHeight > 0) {
        const vt = video.currentTime;
        if (!hasDrawnOnce || Math.abs(vt - lastVideoTime) > 0.001) {
          lastVideoTime = vt;
          hasDrawnOnce = true;
          const vw = video.videoWidth;
          const vh = video.videoHeight;
          if (!detectedMeta && vw >= vh * 1.15) {
            detectedMeta = detectUnboxedVapMetaFromSource(video, vw, vh, ext) || detectedMeta;
          }
          let cx = 0, cy = 0, cw = vw, ch = vh;
          let ax = 0, ay = 0, aw = 0, ah = 0;
          if (detectedMeta?.c && detectedMeta?.a && detectedMeta.c.length >= 4 && detectedMeta.a.length >= 4) {
            [cx, cy, cw, ch] = detectedMeta.c;
            [ax, ay, aw, ah] = detectedMeta.a;
          } else if (vw >= vh * 1.35 && vw < vh * 1.75) {
            const thirdW = Math.floor(vw / 3) & ~1;
            cw = vw - thirdW;
            ch = vh;
            ax = cw;
            ay = 0;
            aw = thirdW;
            ah = Math.floor(vh / 2) & ~1;
          } else if (vw >= vh * 1.75) {
            cw = Math.floor(vw / 2);
            ch = vh;
            ax = cw;
            ay = 0;
            aw = cw;
            ah = vh;
          } else if (vh >= vw * 1.35) {
            cw = vw;
            ch = Math.floor(vh / 2);
            ax = 0;
            ay = ch;
            aw = vw;
            ah = ch;
          }

          const scale = Math.min(1, 520 / Math.max(cw, ch, 1));
          const dw = Math.max(2, Math.round(cw * scale));
          const dh = Math.max(2, Math.round(ch * scale));
          if (outCanvas.width !== dw || outCanvas.height !== dh) {
            outCanvas.width = dw;
            outCanvas.height = dh;
          }
          if (aw > 0 && ah > 0) {
            const sw = dw * 2;
            const sh = dh;
            if (srcCanvas.width !== sw || srcCanvas.height !== sh) {
              srcCanvas.width = sw;
              srcCanvas.height = sh;
            }
            srcCtx.drawImage(video, cx, cy, cw, ch, 0, 0, dw, dh);
            srcCtx.drawImage(video, ax, ay, aw, ah, dw, 0, dw, dh);
            const rgbImg = srcCtx.getImageData(0, 0, dw, dh);
            const alpImg = srcCtx.getImageData(dw, 0, dw, dh);
            const rD = rgbImg.data;
            const aD = alpImg.data;
            for (let i = 0; i < rD.length; i += 4) {
              rD[i + 3] = aD[i];
            }
            outCtx.putImageData(rgbImg, 0, 0);
          } else {
            outCtx.drawImage(video, 0, 0, dw, dh);
          }
        }
      }
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => {
      cancelled = true;
      cancelAnimationFrame(rafId);
      if (timerId) clearTimeout(timerId);
    };
  }, [hasVapAlpha, vapMeta, ext]);

  const checkerBg =
    'repeating-conic-gradient(#121524 0% 25%, #090b14 0% 50%) 50% / 20px 20px';

  return (
    <div
      data-testid="gift-file-preview-modal"
      role="dialog"
      aria-modal="true"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 9999,
        background: 'rgba(5, 6, 12, 0.84)',
        backdropFilter: 'blur(6px)',
        display: 'grid',
        placeItems: 'center',
        padding: '16px',
        overflowY: 'auto',
      }}
    >
      <div
        style={{
          width: '100%',
          maxWidth: comparisonRef ? '820px' : '640px',
          background: '#111322',
          border: '1px solid rgba(124, 92, 255, 0.55)',
          borderRadius: '18px',
          padding: '16px 18px',
          display: 'flex',
          flexDirection: 'column',
          gap: '12px',
          boxShadow: '0 24px 60px rgba(0, 0, 0, 0.65)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px' }}>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: '15px', fontWeight: 900, color: '#fff', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              👁️ {item.name}
            </div>
            <div style={{ fontSize: '11.5px', color: '#a78bfa' }}>
              {item.format} • {item.width > 0 ? `${item.width}×${item.height} • ` : ''}
              {formatBytes(item.sizeBytes)} • {item.score}%
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            style={{
              padding: '6px 12px',
              borderRadius: '9px',
              border: '1px solid #334155',
              background: '#1a1d30',
              color: '#e2e8f0',
              fontSize: '12px',
              fontWeight: 800,
              cursor: 'pointer',
            }}
          >
            ✕ {isAr ? 'إغلاق' : 'Close'}
          </button>
        </div>

        {/* Live Side-by-Side Comparison Panel (Uploaded Photo/Video <-> Matched Original File Frame) */}
        {comparisonRef && (
          <div
            data-testid="live-visual-comparison-panel"
            style={{
              background: 'linear-gradient(135deg, rgba(16, 185, 129, 0.1), rgba(14, 165, 233, 0.1))',
              border: '1px solid rgba(16, 185, 129, 0.45)',
              borderRadius: '12px',
              padding: '10px 12px',
              display: 'flex',
              flexDirection: 'column',
              gap: '8px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
              <span style={{ fontSize: '12px', fontWeight: 900, color: '#6ee7b7' }}>
                🔍 {isAr ? 'مقارنة مرئية مباشرة: المرفوع ⇄ الملف الأصلي المفتوح' : 'Live Visual Comparison: Uploaded ⇄ Opened Original'}
              </span>
              {typeof comparisonRef.libTimestampSec === 'number' && (
                <button
                  type="button"
                  onClick={() => seekOriginalPlayerTo(comparisonRef.libTimestampSec)}
                  style={{
                    padding: '4px 10px',
                    borderRadius: '8px',
                    border: '1px solid rgba(56, 189, 248, 0.55)',
                    background: 'rgba(14, 165, 233, 0.22)',
                    color: '#7dd3fc',
                    fontSize: '11px',
                    fontWeight: 900,
                    cursor: 'pointer',
                  }}
                >
                  🎯{' '}
                  {isAr
                    ? `الانتقال للحظة المطابقة داخل الملف الأصلي (${comparisonRef.libTimestampSec}s)`
                    : `Jump to Match in Original (${comparisonRef.libTimestampSec}s)`}
                </button>
              )}
            </div>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: '1fr auto 1fr',
                gap: '10px',
                alignItems: 'center',
              }}
            >
              <div
                style={{
                  background: '#090b14',
                  border: '1px solid #334155',
                  borderRadius: '10px',
                  padding: '8px',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  gap: '4px',
                }}
              >
                {comparisonRef.fileType === 'video' && comparisonRef.videoUrl ? (
                  <video
                    ref={refCompareVideoRef}
                    src={comparisonRef.videoUrl}
                    controls
                    muted
                    playsInline
                    style={{ maxWidth: '100%', maxHeight: '140px', borderRadius: '6px' }}
                  />
                ) : (
                  <img
                    src={comparisonRef.previewDataUrl}
                    alt={comparisonRef.name}
                    style={{ maxWidth: '100%', maxHeight: '140px', objectFit: 'contain', borderRadius: '6px' }}
                  />
                )}
                <div style={{ fontSize: '10.5px', color: '#fde047', fontWeight: 800, textAlign: 'center', maxWidth: '100%', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {isAr ? 'المرفوع:' : 'Uploaded:'} {comparisonRef.name}
                  {typeof comparisonRef.refTimestampSec === 'number' ? ` (${comparisonRef.refTimestampSec}s)` : ''}
                </div>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '4px' }}>
                <span style={{ fontSize: '20px', color: '#10b981', fontWeight: 900 }}>⇄</span>
                <span
                  style={{
                    padding: '2px 8px',
                    borderRadius: '99px',
                    background: 'rgba(16, 185, 129, 0.25)',
                    color: '#6ee7b7',
                    fontSize: '11px',
                    fontWeight: 900,
                  }}
                >
                  {item.score}%
                </span>
              </div>

              <div
                style={{
                  background: '#090b14',
                  border: '1px solid rgba(16, 185, 129, 0.5)',
                  borderRadius: '10px',
                  padding: '8px',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  gap: '4px',
                }}
              >
                {comparisonRef.libFrameDataUrl ? (
                  <img
                    src={comparisonRef.libFrameDataUrl}
                    alt={item.name}
                    style={{ maxWidth: '100%', maxHeight: '140px', objectFit: 'contain', borderRadius: '6px' }}
                  />
                ) : (
                  <span style={{ fontSize: '16px', fontWeight: 900, color: '#6ee7b7' }}>{item.format}</span>
                )}
                <div style={{ fontSize: '10.5px', color: '#6ee7b7', fontWeight: 800, textAlign: 'center' }}>
                  {typeof comparisonRef.libTimestampSec === 'number'
                    ? isAr
                      ? `لقطة المطابقة بالأصلي (${comparisonRef.libTimestampSec}s)`
                      : `Matched Original Frame (${comparisonRef.libTimestampSec}s)`
                    : isAr
                      ? 'لقطة الملف الأصلي'
                      : 'Original Gift Frame'}
                </div>
              </div>
            </div>
          </div>
        )}

        <div
          style={{
            background: checkerBg,
            borderRadius: '12px',
            border: '1px solid #26293d',
            padding: '12px',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '10px',
            minHeight: '280px',
            maxHeight: '420px',
          }}
        >
          {isMovie ? (
            <>
              <canvas
                ref={movieCanvasRef}
                style={{
                  maxWidth: '100%',
                  maxHeight: '320px',
                  objectFit: 'contain',
                }}
              />
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', justifyContent: 'center' }}>
                <button
                  type="button"
                  onClick={() => setPaused((p) => !p)}
                  style={{
                    padding: '5px 14px',
                    borderRadius: '8px',
                    border: '1px solid rgba(124, 92, 255, 0.5)',
                    background: 'rgba(124, 92, 255, 0.2)',
                    color: '#ddd6fe',
                    fontSize: '11.5px',
                    fontWeight: 800,
                    cursor: 'pointer',
                  }}
                >
                  {paused ? (isAr ? '▶️ تشغيل' : '▶️ Play') : isAr ? '⏸️ إيقاف مؤقت' : '⏸️ Pause'}
                </button>
                {typeof comparisonRef?.libTimestampSec === 'number' && (
                  <button
                    type="button"
                    onClick={() => seekOriginalPlayerTo(comparisonRef.libTimestampSec)}
                    style={{
                      padding: '5px 14px',
                      borderRadius: '8px',
                      border: '1px solid rgba(56, 189, 248, 0.55)',
                      background: 'rgba(14, 165, 233, 0.2)',
                      color: '#7dd3fc',
                      fontSize: '11.5px',
                      fontWeight: 800,
                      cursor: 'pointer',
                    }}
                  >
                    🎯 {isAr ? `إيقاف عند لحظة التطابق (${comparisonRef.libTimestampSec}s)` : `Pause @ Match (${comparisonRef.libTimestampSec}s)`}
                  </button>
                )}
              </div>
            </>
          ) : hasVapAlpha ? (
            <>
              <canvas
                ref={vapCanvasRef}
                style={{
                  maxWidth: '100%',
                  maxHeight: '290px',
                  objectFit: 'contain',
                }}
              />
              <video
                ref={vapVideoRef}
                src={url}
                controls
                autoPlay
                loop
                playsInline
                style={{
                  width: '100%',
                  maxHeight: '42px',
                  borderRadius: '8px',
                }}
              />
            </>
          ) : isVideo ? (
            <video
              ref={regularVideoRef}
              src={url}
              controls
              autoPlay
              loop
              playsInline
              style={{
                maxWidth: '100%',
                maxHeight: '340px',
                borderRadius: '8px',
              }}
            />
          ) : (
            <img
              src={url}
              alt={item.name}
              style={{
                maxWidth: '100%',
                maxHeight: '340px',
                objectFit: 'contain',
              }}
            />
          )}
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', justifyContent: 'flex-end' }}>
          <button
            type="button"
            onClick={onDownload}
            style={{
              padding: '9px 16px',
              borderRadius: '10px',
              border: 0,
              background: 'linear-gradient(135deg, #10b981, #059669)',
              color: '#fff',
              fontSize: '12.5px',
              fontWeight: 900,
              cursor: 'pointer',
            }}
          >
            ⬇️ {isAr ? 'تنزيل الملف الأصلي' : 'Download Original'}
          </button>
          <button
            type="button"
            onClick={onConverter}
            style={{
              padding: '9px 14px',
              borderRadius: '10px',
              border: '1px solid rgba(124, 92, 255, 0.6)',
              background: 'rgba(124, 92, 255, 0.2)',
              color: '#ddd6fe',
              fontSize: '12px',
              fontWeight: 800,
              cursor: 'pointer',
            }}
          >
            ⚡ {isAr ? 'فتح في المعالجة والتحويل' : 'Open in Converter'}
          </button>
          {item.format === 'SVGA' && (
            <button
              type="button"
              onClick={onSvgaEditor}
              style={{
                padding: '9px 14px',
                borderRadius: '10px',
                border: 0,
                background: 'linear-gradient(135deg, #7c5cff, #5b21b6)',
                color: '#fff',
                fontSize: '12px',
                fontWeight: 800,
                cursor: 'pointer',
              }}
            >
              ✨ {isAr ? 'فتح في محرر SVGA' : 'Open in SVGA Editor'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

interface MatchedPairRowProps {
  pair: MatchedReferencePair;
  pIdx: number;
  isAr: boolean;
  strictRequiredOnly: boolean;
  onBroadenSearch: () => void;
  onPreview: (item: EnrichedSearchResult, refPayload?: ReferenceQueryPayload) => void;
  onSeekRef: (sec?: number) => void;
  onDownload: (item: EnrichedSearchResult) => void;
  onConverter: (item: EnrichedSearchResult) => void;
  onSvgaEditor: (item: EnrichedSearchResult) => void;
}

const MatchedPairRow: React.FC<MatchedPairRowProps> = React.memo(
  ({
    pair,
    pIdx,
    isAr,
    strictRequiredOnly,
    onBroadenSearch,
    onPreview,
    onSeekRef,
    onDownload,
    onConverter,
    onSvgaEditor,
  }) => {
    const m = pair.match;
    if (!m) {
      return (
        <div
          data-testid="unmatched-gift-row"
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '12px',
            background: 'rgba(11, 13, 24, 0.72)',
            border: '1px solid rgba(245, 158, 11, 0.42)',
            borderRadius: '14px',
            padding: '10px 14px',
            contentVisibility: 'auto',
            containIntrinsicSize: 'auto 90px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', minWidth: 0, flex: 1 }}>
            <span
              style={{
                padding: '2px 8px',
                borderRadius: '6px',
                background: 'rgba(148, 163, 184, 0.16)',
                color: '#cbd5e1',
                fontSize: '11px',
                fontWeight: 900,
              }}
            >
              #{pIdx + 1}
            </span>
            {pair.refPayload.previewDataUrl && (
              <img
                src={pair.refPayload.previewDataUrl}
                alt={pair.refPayload.fileName}
                loading="lazy"
                decoding="async"
                style={{
                  width: '54px',
                  height: '54px',
                  objectFit: 'contain',
                  borderRadius: '8px',
                  background: '#070810',
                  border: '1px solid #334155',
                  flexShrink: 0,
                }}
              />
            )}
            <div style={{ minWidth: 0 }}>
              <div
                style={{
                  fontSize: '13.5px',
                  fontWeight: 800,
                  color: '#ffffff',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
              >
                {pair.refPayload.fileName}
              </div>
              <div style={{ fontSize: '11.5px', color: '#fde047', marginTop: '2px', fontWeight: 700 }}>
                ⚠️{' '}
                {isAr
                  ? 'لم يُعثر على ملف مطابق بدقة عالية داخل المجلد المحدد'
                  : 'No high-confidence match found inside the selected library'}
              </div>
            </div>
          </div>
          {strictRequiredOnly && (
            <button
              type="button"
              onClick={onBroadenSearch}
              style={{
                padding: '7px 12px',
                borderRadius: '8px',
                border: '1px solid rgba(124, 92, 255, 0.55)',
                background: 'rgba(124, 92, 255, 0.18)',
                color: '#ddd6fe',
                fontSize: '11.5px',
                fontWeight: 800,
                cursor: 'pointer',
              }}
            >
              {isAr ? 'توسيع البحث لهذا المرجع' : 'Broaden Search'}
            </button>
          )}
        </div>
      );
    }

    return (
      <div
        data-testid="verified-matched-gift-row"
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '14px',
          background: 'rgba(11, 13, 24, 0.88)',
          border:
            m.score >= 95 || m.isExactMatch
              ? '2px solid #10b981'
              : '1px solid rgba(250, 204, 21, 0.55)',
          borderRadius: '14px',
          padding: '12px 16px',
          contentVisibility: 'auto',
          containIntrinsicSize: 'auto 110px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', minWidth: '280px', flex: 1 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
            {pair.refPayload.previewDataUrl && (
              <div style={{ textAlign: 'center' }}>
                <img
                  src={pair.refPayload.previewDataUrl}
                  alt={pair.refPayload.fileName}
                  loading="lazy"
                  decoding="async"
                  style={{
                    width: '64px',
                    height: '64px',
                    objectFit: 'contain',
                    borderRadius: '9px',
                    background: '#070810',
                    border: '1px solid #334155',
                  }}
                />
                <div style={{ fontSize: '9.5px', color: '#94a3b8', marginTop: '2px' }}>
                  #{pIdx + 1} {isAr ? 'المرفوع' : 'Uploaded'}
                </div>
              </div>
            )}
            <span style={{ fontSize: '18px', color: '#10b981', fontWeight: 900 }}>⇄</span>
            <div style={{ textAlign: 'center' }}>
              <button
                type="button"
                onClick={() => onPreview(m, pair.refPayload)}
                title={isAr ? 'فتح الملف الأصلي ورؤية المقارنة' : 'Open Original File & Compare'}
                style={{
                  width: '74px',
                  height: '74px',
                  borderRadius: '10px',
                  background: '#070810',
                  border: '2px solid #10b981',
                  display: 'grid',
                  placeItems: 'center',
                  overflow: 'hidden',
                  padding: 0,
                  cursor: 'pointer',
                  position: 'relative',
                }}
              >
                {m.matchedLibraryFrameDataUrl || m.thumbnailDataUrl ? (
                  <img
                    src={m.matchedLibraryFrameDataUrl || m.thumbnailDataUrl}
                    alt={m.name}
                    loading="lazy"
                    decoding="async"
                    style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain' }}
                  />
                ) : (
                  <span style={{ fontSize: '16px', fontWeight: 900, color: '#6ee7b7' }}>
                    {m.format}
                  </span>
                )}
                <span
                  style={{
                    position: 'absolute',
                    bottom: '2px',
                    insetInlineEnd: '2px',
                    background: 'rgba(9, 10, 18, 0.85)',
                    borderRadius: '4px',
                    padding: '1px 4px',
                    fontSize: '9px',
                    color: '#fff',
                  }}
                >
                  👁️
                </span>
              </button>
              <div style={{ fontSize: '9.5px', color: '#6ee7b7', fontWeight: 800, marginTop: '2px' }}>
                {isAr ? 'لقطة الملف الأصلي' : 'Original Frame'}
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
              <span
                style={{
                  padding: '3px 10px',
                  borderRadius: '99px',
                  background: 'linear-gradient(135deg, #f59e0b, #10b981)',
                  color: '#052e16',
                  fontSize: '11.5px',
                  fontWeight: 900,
                }}
              >
                👑{' '}
                {m.score >= 95 || m.isExactMatch
                  ? isAr
                    ? `هذه هي الهدية المطلوبة 100%`
                    : `Exact 100% Gift Match`
                  : isAr
                    ? `أقرب هدية مطابقة (${m.score}%)`
                    : `Top Match (${m.score}%)`}
              </span>
              <span
                style={{
                  padding: '2px 8px',
                  borderRadius: '6px',
                  background: 'rgba(124, 92, 255, 0.28)',
                  border: '1px solid rgba(124, 92, 255, 0.6)',
                  color: '#ddd6fe',
                  fontSize: '11px',
                  fontWeight: 900,
                }}
              >
                {m.format}
              </span>
              {typeof m.matchedTimestampSec === 'number' && (
                <button
                  type="button"
                  onClick={() => onSeekRef(m.matchedTimestampSec)}
                  title={isAr ? 'الانتقال لهذه اللحظة في الفيديو المرفوع' : 'Jump to timestamp in uploaded video'}
                  style={{
                    padding: '2px 8px',
                    borderRadius: '6px',
                    border: '1px solid rgba(16, 185, 129, 0.45)',
                    background: 'rgba(16, 185, 129, 0.16)',
                    color: '#6ee7b7',
                    fontSize: '10.5px',
                    fontWeight: 800,
                    cursor: 'pointer',
                  }}
                >
                  ⏱️ {isAr ? `ظهرت بالمرفوع عند ${m.matchedTimestampSec}s` : `Uploaded @ ${m.matchedTimestampSec}s`}
                </button>
              )}
              {typeof m.matchedLibraryTimestampSec === 'number' && (
                <button
                  type="button"
                  data-testid="matched-library-timestamp-badge"
                  onClick={() => onPreview(m, pair.refPayload)}
                  title={isAr ? 'فتح الملف الأصلي عند لحظة التطابق' : 'Open original file at matched frame'}
                  style={{
                    padding: '2px 8px',
                    borderRadius: '6px',
                    border: '1px solid rgba(56, 189, 248, 0.55)',
                    background: 'rgba(14, 165, 233, 0.18)',
                    color: '#7dd3fc',
                    fontSize: '10.5px',
                    fontWeight: 800,
                    cursor: 'pointer',
                  }}
                >
                  🎯{' '}
                  {isAr
                    ? `تم تحديد مكان الصورة داخل الملف الأصلي عند الثانية ${m.matchedLibraryTimestampSec}s`
                    : `Found inside original at ${m.matchedLibraryTimestampSec}s`}
                </button>
              )}
            </div>

            <div
              style={{
                fontSize: '15.5px',
                fontWeight: 900,
                color: '#ffffff',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}
            >
              {m.name}
            </div>

            <div style={{ fontSize: '11.5px', color: '#cbd5e1' }}>
              {isAr ? 'مطابقة للمرجع:' : 'For:'}{' '}
              <b style={{ color: '#fde047' }}>{pair.refPayload.fileName}</b> •{' '}
              {m.width > 0 ? `${m.width}×${m.height} • ` : ''}
              {formatBytes(m.sizeBytes)}
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center' }}>
          <button
            type="button"
            onClick={() => onPreview(m, pair.refPayload)}
            style={{
              padding: '10px 14px',
              borderRadius: '10px',
              border: '1px solid rgba(56, 189, 248, 0.6)',
              background: 'rgba(14, 165, 233, 0.18)',
              color: '#7dd3fc',
              fontSize: '12.5px',
              fontWeight: 900,
              cursor: 'pointer',
            }}
          >
            👁️ {isAr ? 'فتح الملف ورؤية المقارنة' : 'Open Original & Compare'}
          </button>

          <button
            type="button"
            id={pIdx === 0 ? 'downloadTopMatchedGiftBtn' : undefined}
            onClick={() => onDownload(m)}
            style={{
              padding: '10px 16px',
              borderRadius: '10px',
              border: 0,
              background: 'linear-gradient(135deg, #10b981, #059669)',
              color: '#fff',
              fontSize: '12.5px',
              fontWeight: 900,
              cursor: 'pointer',
              boxShadow: '0 4px 14px rgba(16, 185, 129, 0.35)',
            }}
          >
            ⬇️{' '}
            {isAr
              ? `تنزيل الملف الأصلي (${m.name})`
              : `Download Original (${m.name})`}
          </button>

          <button
            type="button"
            onClick={() => onConverter(m)}
            style={{
              padding: '9px 13px',
              borderRadius: '10px',
              border: '1px solid rgba(124, 92, 255, 0.6)',
              background: 'rgba(124, 92, 255, 0.2)',
              color: '#fff',
              fontSize: '12px',
              fontWeight: 800,
              cursor: 'pointer',
            }}
          >
            ⚡ {isAr ? 'المعالجة' : 'Converter'}
          </button>

          {m.format === 'SVGA' && (
            <button
              type="button"
              onClick={() => onSvgaEditor(m)}
              style={{
                padding: '9px 13px',
                borderRadius: '10px',
                border: 0,
                background: 'linear-gradient(135deg, #7c5cff, #5b21b6)',
                color: '#fff',
                fontSize: '12px',
                fontWeight: 800,
                cursor: 'pointer',
              }}
            >
              ✨ {isAr ? 'محرر SVGA' : 'SVGA Editor'}
            </button>
          )}
        </div>
      </div>
    );
  }
);

interface SearchResultGridCardProps {
  item: EnrichedSearchResult;
  isWinner: boolean;
  isSelected100: boolean;
  isAr: boolean;
  onToggleSelect: (item: EnrichedSearchResult) => void;
  onPreview: (item: EnrichedSearchResult) => void;
  onSeekRef: (sec?: number) => void;
  onDownload: (item: EnrichedSearchResult) => void;
  onConverter: (item: EnrichedSearchResult) => void;
  onSvgaEditor: (item: EnrichedSearchResult) => void;
  onOpenExplorer: (item: LocalGiftSearchResult) => void;
}

const SearchResultGridCard: React.FC<SearchResultGridCardProps> = React.memo(
  ({
    item,
    isWinner,
    isSelected100,
    isAr,
    onToggleSelect,
    onPreview,
    onSeekRef,
    onDownload,
    onConverter,
    onSvgaEditor,
    onOpenExplorer,
  }) => (
    <article
      data-exact-match={isWinner ? 'true' : 'false'}
      style={{
        background: isWinner
          ? 'linear-gradient(180deg, rgba(16, 185, 129, 0.14) 0%, rgba(20, 21, 34, 0.96) 55%)'
          : 'rgba(20, 21, 34, 0.94)',
        border: isWinner
          ? '2px solid #facc15'
          : isSelected100
            ? '1px solid rgba(16, 185, 129, 0.55)'
            : '1px solid #2b2d42',
        borderRadius: '14px',
        padding: '12px',
        display: 'flex',
        flexDirection: 'column',
        gap: '10px',
        boxShadow: isWinner
          ? '0 0 22px rgba(250, 204, 21, 0.25), 0 8px 20px rgba(0,0,0,0.4)'
          : '0 8px 20px rgba(0,0,0,0.3)',
        contentVisibility: 'auto',
        containIntrinsicSize: 'auto 240px',
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '6px',
          padding: '5px 9px',
          borderRadius: '8px',
          background: isWinner
            ? 'linear-gradient(135deg, #f59e0b, #10b981)'
            : 'rgba(16, 185, 129, 0.16)',
          color: isWinner ? '#052e16' : '#a7f3d0',
          fontSize: '11px',
          fontWeight: 900,
        }}
      >
        <span>
          {isWinner
            ? `👑 ${isAr ? 'الهدية المطلوبة • تطابق 100%' : 'Verified 100% Match'}`
            : `🎯 ${isAr ? `هدية مطابقة (${item.score}%)` : `Matched Gift (${item.score}%)`}`}
        </span>
        <button
          type="button"
          onClick={() => onToggleSelect(item)}
          style={{
            border: 0,
            borderRadius: '99px',
            padding: '2px 8px',
            background: isSelected100 ? '#052e16' : 'rgba(15, 23, 42, 0.7)',
            color: isSelected100 ? '#6ee7b7' : '#cbd5e1',
            fontSize: '10px',
            fontWeight: 900,
            cursor: 'pointer',
          }}
        >
          {isSelected100 ? `✓ ${isAr ? 'مختارة 100%' : '100% Selected'}` : isAr ? 'تحديد' : 'Select'}
        </button>
      </div>

      <div
        role="button"
        tabIndex={0}
        onClick={() => onPreview(item)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onPreview(item);
          }
        }}
        title={isAr ? 'اضغط لفتح ومعاينة الهدية' : 'Click to open & preview gift'}
        style={{
          position: 'relative',
          height: '145px',
          borderRadius: '10px',
          background: '#0b0e1a',
          border: isWinner ? '1px solid rgba(250, 204, 21, 0.45)' : '1px solid #1e2030',
          display: 'grid',
          placeItems: 'center',
          overflow: 'hidden',
          cursor: 'pointer',
        }}
      >
        {item.thumbnailDataUrl ? (
          <img
            src={item.thumbnailDataUrl}
            alt={item.name}
            loading="lazy"
            decoding="async"
            style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain' }}
          />
        ) : (
          <div style={{ fontSize: '24px', fontWeight: 900, color: '#64748b' }}>
            {item.format}
          </div>
        )}
        <span
          style={{
            position: 'absolute',
            top: '8px',
            insetInlineStart: '8px',
            padding: '3px 9px',
            borderRadius: '99px',
            background: isWinner
              ? 'rgba(16, 185, 129, 0.96)'
              : item.score >= 70
                ? 'rgba(124, 92, 255, 0.92)'
                : 'rgba(51, 65, 85, 0.92)',
            color: '#fff',
            fontSize: '11px',
            fontWeight: 900,
          }}
        >
          {item.score}% {isAr ? 'تطابق' : 'Match'}
        </span>
        <span
          style={{
            position: 'absolute',
            top: '8px',
            insetInlineEnd: '8px',
            padding: '2px 7px',
            borderRadius: '6px',
            background: 'rgba(9, 10, 18, 0.85)',
            border: '1px solid #334155',
            color: '#c4b5fd',
            fontSize: '10px',
            fontWeight: 800,
          }}
        >
          {item.format}
        </span>
        <span
          style={{
            position: 'absolute',
            bottom: '6px',
            insetInlineEnd: '6px',
            padding: '2px 7px',
            borderRadius: '6px',
            background: 'rgba(14, 165, 233, 0.88)',
            color: '#fff',
            fontSize: '10px',
            fontWeight: 800,
          }}
        >
          👁️ {isAr ? 'معاينة' : 'Preview'}
        </span>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
        <div
          title={item.name}
          style={{
            fontSize: '13px',
            fontWeight: 800,
            color: isWinner ? '#fef08a' : '#fff',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
          }}
        >
          {item.name}
        </div>
        {item.matchedRefName && isWinner && (
          <div style={{ fontSize: '10.5px', color: '#6ee7b7', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '4px', flexWrap: 'wrap' }}>
            <span>🎯 {isAr ? `مطابقة لـ: ${item.matchedRefName}` : `Matches: ${item.matchedRefName}`}</span>
            {typeof item.matchedTimestampSec === 'number' && (
              <button
                type="button"
                onClick={() => onSeekRef(item.matchedTimestampSec)}
                style={{
                  border: 0,
                  background: 'rgba(16, 185, 129, 0.18)',
                  color: '#6ee7b7',
                  borderRadius: '4px',
                  padding: '1px 5px',
                  fontSize: '10px',
                  fontWeight: 800,
                  cursor: 'pointer',
                }}
              >
                @ {item.matchedTimestampSec}s
              </button>
            )}
          </div>
        )}
        <div
          dir="ltr"
          title={item.path}
          style={{
            fontSize: '11px',
            color: '#94a3b8',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
          }}
        >
          📁 {item.path}
        </div>
        <div style={{ fontSize: '11px', color: '#a78bfa', fontWeight: 700 }}>
          {item.width > 0 ? `${item.width}×${item.height} • ` : ''}
          {formatBytes(item.sizeBytes)}
        </div>
      </div>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: '1fr 1fr',
          gap: '6px',
          marginTop: 'auto',
        }}
      >
        <button
          type="button"
          onClick={() => onPreview(item)}
          style={{
            gridColumn: 'span 2',
            padding: '8px 10px',
            borderRadius: '8px',
            border: '1px solid rgba(56, 189, 248, 0.55)',
            background: 'rgba(14, 165, 233, 0.16)',
            color: '#7dd3fc',
            fontSize: '11.5px',
            fontWeight: 900,
            cursor: 'pointer',
          }}
        >
          👁️ {isAr ? 'فتح ومعاينة الملف الآن' : 'Open & Preview File'}
        </button>

        <button
          type="button"
          onClick={() => onDownload(item)}
          style={{
            gridColumn: 'span 2',
            padding: '8px 10px',
            borderRadius: '8px',
            border: isWinner ? '0' : '1px solid rgba(16, 185, 129, 0.45)',
            background: isWinner
              ? 'linear-gradient(135deg, #10b981, #059669)'
              : 'rgba(16, 185, 129, 0.14)',
            color: isWinner ? '#fff' : '#6ee7b7',
            fontSize: '11.5px',
            fontWeight: 900,
            cursor: 'pointer',
          }}
        >
          ⬇️ {isAr ? `تنزيل الملف الأصلي (${item.name})` : `Download Original (${item.name})`}
        </button>

        <button
          type="button"
          onClick={() => onConverter(item)}
          style={{
            padding: '7px 8px',
            borderRadius: '8px',
            border: '1px solid rgba(124, 92, 255, 0.45)',
            background: 'rgba(124, 92, 255, 0.16)',
            color: '#ddd6fe',
            fontSize: '11px',
            fontWeight: 800,
            cursor: 'pointer',
          }}
        >
          ⚡ {isAr ? 'فتح في المعالجة' : 'Converter'}
        </button>

        {item.format === 'SVGA' ? (
          <button
            type="button"
            onClick={() => onSvgaEditor(item)}
            style={{
              padding: '7px 8px',
              borderRadius: '8px',
              border: '1px solid rgba(124, 92, 255, 0.65)',
              background: 'linear-gradient(135deg, #7c5cff, #5b21b6)',
              color: '#fff',
              fontSize: '11px',
              fontWeight: 800,
              cursor: 'pointer',
            }}
          >
            ✨ {isAr ? 'محرر SVGA' : 'SVGA Editor'}
          </button>
        ) : (
          <button
            type="button"
            onClick={() => onDownload(item)}
            style={{
              padding: '7px 8px',
              borderRadius: '8px',
              border: '1px solid #334155',
              background: '#141625',
              color: '#e2e8f0',
              fontSize: '11px',
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            💾 {isAr ? 'حفظ نسخة' : 'Save Copy'}
          </button>
        )}

        {item.source === 'agent' && (
          <button
            type="button"
            onClick={() => onOpenExplorer(item)}
            style={{
              gridColumn: 'span 2',
              padding: '7px 8px',
              borderRadius: '8px',
              border: '1px solid rgba(16, 185, 129, 0.45)',
              background: 'rgba(16, 185, 129, 0.14)',
              color: '#6ee7b7',
              fontSize: '11px',
              fontWeight: 800,
              cursor: 'pointer',
            }}
          >
            📂 {isAr ? 'فتح موقع الملف في ويندوز' : 'Open Location in Windows'}
          </button>
        )}
      </div>
    </article>
  )
);

interface UploadedLibraryGridCardProps {
  entry: BrowserLocalGiftEntry;
  isMatchedTop: boolean;
  isChecked: boolean;
  isAr: boolean;
  onToggleMatched: (item: EnrichedSearchResult) => void;
  onToggleRemaining: (entry: BrowserLocalGiftEntry) => void;
  onPreview: (item: EnrichedSearchResult) => void;
  onDownload: (item: EnrichedSearchResult) => void;
  onConverter: (item: EnrichedSearchResult) => void;
  onSvgaEditor: (item: EnrichedSearchResult) => void;
}

const UploadedLibraryGridCard: React.FC<UploadedLibraryGridCardProps> = React.memo(
  ({
    entry,
    isMatchedTop,
    isChecked,
    isAr,
    onToggleMatched,
    onToggleRemaining,
    onPreview,
    onDownload,
    onConverter,
    onSvgaEditor,
  }) => {
    const asResult = useMemo(() => browserEntryToEnrichedResult(entry), [entry]);
    return (
      <article
        style={{
          background: isChecked
            ? 'rgba(16, 185, 129, 0.08)'
            : 'rgba(11, 14, 26, 0.88)',
          border: isChecked
            ? '1px solid rgba(16, 185, 129, 0.6)'
            : '1px solid #26293d',
          borderRadius: '12px',
          padding: '10px',
          display: 'flex',
          flexDirection: 'column',
          gap: '8px',
          contentVisibility: 'auto',
          containIntrinsicSize: 'auto 220px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px' }}>
          <span
            style={{
              padding: '2px 7px',
              borderRadius: '6px',
              background: isMatchedTop ? 'rgba(16, 185, 129, 0.2)' : 'rgba(124, 92, 255, 0.16)',
              border: isMatchedTop ? '1px solid rgba(16, 185, 129, 0.45)' : '1px solid rgba(124, 92, 255, 0.35)',
              color: isMatchedTop ? '#6ee7b7' : '#ddd6fe',
              fontSize: '10px',
              fontWeight: 800,
            }}
          >
            {isMatchedTop ? (isAr ? 'مطلوبة 100%' : 'Required 100%') : entry.format}
          </span>
          <button
            type="button"
            onClick={() => (isMatchedTop ? onToggleMatched(asResult) : onToggleRemaining(entry))}
            style={{
              border: isChecked ? '1px solid #10b981' : '1px solid #334155',
              borderRadius: '99px',
              padding: '2px 8px',
              background: isChecked ? 'rgba(16, 185, 129, 0.2)' : '#141625',
              color: isChecked ? '#6ee7b7' : '#cbd5e1',
              fontSize: '10px',
              fontWeight: 800,
              cursor: 'pointer',
            }}
          >
            {isChecked ? `✓ ${isAr ? 'محدد' : 'Selected'}` : isAr ? 'تحديد' : 'Select'}
          </button>
        </div>

        <div
          role="button"
          tabIndex={0}
          onClick={() => onPreview(asResult)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              onPreview(asResult);
            }
          }}
          style={{
            height: '115px',
            borderRadius: '8px',
            background: '#070810',
            border: '1px solid #1e2030',
            display: 'grid',
            placeItems: 'center',
            overflow: 'hidden',
            cursor: 'pointer',
            position: 'relative',
          }}
        >
          {entry.thumbnailDataUrl ? (
            <img
              src={entry.thumbnailDataUrl}
              alt={entry.name}
              loading="lazy"
              decoding="async"
              style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain' }}
            />
          ) : (
            <div style={{ textAlign: 'center', padding: '6px' }}>
              <div style={{ fontSize: '20px', fontWeight: 900, color: '#64748b' }}>
                {entry.format}
              </div>
              <div style={{ fontSize: '9.5px', color: '#475569' }}>
                {isAr ? 'اضغط للمعاينة' : 'Click to preview'}
              </div>
            </div>
          )}
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', minWidth: 0 }}>
          <div
            title={entry.name}
            style={{
              fontSize: '12px',
              fontWeight: 800,
              color: '#f1f5f9',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
            }}
          >
            {entry.name}
          </div>
          <div style={{ fontSize: '10.5px', color: '#94a3b8' }}>
            {entry.width > 0 ? `${entry.width}×${entry.height} • ` : ''}
            {formatBytes(entry.sizeBytes)}
          </div>
        </div>

        <div style={{ display: 'flex', gap: '5px', marginTop: 'auto' }}>
          <button
            type="button"
            onClick={() => onPreview(asResult)}
            style={{
              flex: 1,
              padding: '6px 8px',
              borderRadius: '7px',
              border: '1px solid rgba(56, 189, 248, 0.45)',
              background: 'rgba(14, 165, 233, 0.14)',
              color: '#7dd3fc',
              fontSize: '10.5px',
              fontWeight: 800,
              cursor: 'pointer',
            }}
          >
            👁️ {isAr ? 'معاينة' : 'Preview'}
          </button>
          <button
            type="button"
            onClick={() => onDownload(asResult)}
            style={{
              flex: 1,
              padding: '6px 8px',
              borderRadius: '7px',
              border: '1px solid rgba(16, 185, 129, 0.4)',
              background: 'rgba(16, 185, 129, 0.12)',
              color: '#6ee7b7',
              fontSize: '10.5px',
              fontWeight: 800,
              cursor: 'pointer',
            }}
          >
            ⬇️ {isAr ? 'تنزيل' : 'Download'}
          </button>
          <button
            type="button"
            onClick={() =>
              entry.format === 'SVGA' ? onSvgaEditor(asResult) : onConverter(asResult)
            }
            style={{
              padding: '6px 8px',
              borderRadius: '7px',
              border: '1px solid rgba(124, 92, 255, 0.45)',
              background: 'rgba(124, 92, 255, 0.16)',
              color: '#ddd6fe',
              fontSize: '10.5px',
              fontWeight: 800,
              cursor: 'pointer',
            }}
            title={entry.format === 'SVGA' ? (isAr ? 'محرر SVGA' : 'SVGA Editor') : (isAr ? 'المعالجة' : 'Converter')}
          >
            {entry.format === 'SVGA' ? '✨' : '⚡'}
          </button>
        </div>
      </article>
    );
  }
);
