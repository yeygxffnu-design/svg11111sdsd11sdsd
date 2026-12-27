import express from "express";
import fs from "fs";
import https from "https";
import path from "path";
import crypto from "crypto";
import zlib from "zlib";
import { spawn } from "child_process";
import {
  CATBOX_MAX_UPLOAD_BYTES,
  DEFAULT_GALLERY_DATA,
  GalleryData,
  POMF_MAX_UPLOAD_BYTES,
  UploadHistoryItem,
  adaptGalleryLinksToOrigin,
  clampCompressOptions,
  computeGalleryContentSignature,
  getSafeAssetMimeType,
  getSafeVideoExtension,
  isArchiveFilename,
  isDirectUploadAssetFilename,
  isSafeHostedVideoFilename,
  isSafeHttpUrl,
  isTemporaryExpiringUrl,
  normalizeCategories,
  normalizeGalleryData,
  normalizePermanentBaseUrl,
  renderPublicGalleryHtml,
  sanitizeHexColor,
  sanitizeVideoFilename,
  sanitizeWhatsappNumber,
} from "../src/utils/videoLinksGallery";

const ROOT_DIR = process.cwd();
const HISTORY_FILE = path.join(ROOT_DIR, "history.json");
const GALLERY_FILE = path.join(ROOT_DIR, "gallery.json");
const HOSTED_REGISTRY_FILE = path.join(ROOT_DIR, "hosted_links_registry.json");
const FIREBASE_CONFIG_FILE = path.join(ROOT_DIR, "firebase-applet-config.json");
const TMP_DIR = path.join(ROOT_DIR, ".tmp_video_links");
const HOSTED_VIDEOS_DIR = path.join(ROOT_DIR, "uploads_videos");
const PUBLIC_GALLERIES_DIR = path.join(ROOT_DIR, ".galleries_public");

function isSafeGalleryId(raw: unknown): raw is string {
  return typeof raw === "string" && /^[a-zA-Z0-9_-]{4,64}$/.test(raw.trim());
}

interface HostedMediaRecord {
  id: string;
  filename: string;
  originalName?: string;
  primaryUrl: string;
  backupUrl?: string;
  provider: string;
  mime?: string;
  size?: number;
  isPermanent?: boolean;
  createdAt: string;
}

interface FirebaseAppletConfig {
  projectId: string;
  apiKey: string;
  firestoreDatabaseId?: string;
}

function loadFirebaseAppletConfig(): FirebaseAppletConfig | null {
  try {
    if (!fs.existsSync(FIREBASE_CONFIG_FILE)) return null;
    const raw = JSON.parse(fs.readFileSync(FIREBASE_CONFIG_FILE, "utf8")) as Partial<FirebaseAppletConfig>;
    if (!raw?.projectId || !raw?.apiKey) return null;
    return {
      projectId: String(raw.projectId),
      apiKey: String(raw.apiKey),
      firestoreDatabaseId: raw.firestoreDatabaseId ? String(raw.firestoreDatabaseId) : "(default)",
    };
  } catch {
    return null;
  }
}

type FirestoreRestValue =
  | { stringValue: string }
  | { integerValue: string }
  | { doubleValue: number }
  | { booleanValue: boolean }
  | { nullValue: null }
  | { arrayValue: { values?: FirestoreRestValue[] } }
  | { mapValue: { fields?: Record<string, FirestoreRestValue> } };

function toFirestoreValue(val: unknown): FirestoreRestValue {
  if (val === null || val === undefined) return { nullValue: null };
  if (typeof val === "string") return { stringValue: val };
  if (typeof val === "boolean") return { booleanValue: val };
  if (typeof val === "number") {
    if (!Number.isFinite(val)) return { integerValue: "0" };
    return Number.isInteger(val) ? { integerValue: String(val) } : { doubleValue: val };
  }
  if (Array.isArray(val)) {
    return {
      arrayValue: {
        values: val.filter((item) => item !== undefined).map((item) => toFirestoreValue(item)),
      },
    };
  }
  if (typeof val === "object") {
    const fields: Record<string, FirestoreRestValue> = {};
    for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
      if (v !== undefined) {
        fields[k] = toFirestoreValue(v);
      }
    }
    return { mapValue: { fields } };
  }
  return { stringValue: String(val) };
}

function fromFirestoreValue(val: FirestoreRestValue | undefined): unknown {
  if (!val || typeof val !== "object") return undefined;
  if ("stringValue" in val) return val.stringValue;
  if ("booleanValue" in val) return val.booleanValue;
  if ("integerValue" in val) return Number(val.integerValue);
  if ("doubleValue" in val) return val.doubleValue;
  if ("nullValue" in val) return null;
  if ("arrayValue" in val) {
    const arr = val.arrayValue?.values || [];
    return arr.map((item) => fromFirestoreValue(item));
  }
  if ("mapValue" in val) {
    const out: Record<string, unknown> = {};
    const fields = val.mapValue?.fields || {};
    for (const [k, v] of Object.entries(fields)) {
      out[k] = fromFirestoreValue(v);
    }
    return out;
  }
  return undefined;
}

function buildFirestoreDocUrl(collectionName: string, docId: string): string | null {
  const cfg = loadFirebaseAppletConfig();
  if (!cfg) return null;
  const dbId = cfg.firestoreDatabaseId || "(default)";
  return `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(cfg.projectId)}/databases/${encodeURIComponent(dbId)}/documents/${encodeURIComponent(collectionName)}/${encodeURIComponent(docId)}?key=${encodeURIComponent(cfg.apiKey)}`;
}

async function firestoreWriteDoc(
  collectionName: string,
  docId: string,
  data: Record<string, unknown>
): Promise<boolean> {
  const url = buildFirestoreDocUrl(collectionName, docId);
  if (!url) return false;
  const fields: Record<string, FirestoreRestValue> = {};
  for (const [k, v] of Object.entries(data)) {
    if (v !== undefined) {
      fields[k] = toFirestoreValue(v);
    }
  }
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 8_000);
  try {
    const res = await fetch(url, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ fields }),
      signal: ctrl.signal,
    });
    return res.ok;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

async function firestoreReadDoc<T = Record<string, unknown>>(
  collectionName: string,
  docId: string
): Promise<T | null> {
  const url = buildFirestoreDocUrl(collectionName, docId);
  if (!url) return null;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 6_000);
  try {
    const res = await fetch(url, { method: "GET", signal: ctrl.signal });
    if (!res.ok) return null;
    const json = (await res.json().catch(() => null)) as {
      fields?: Record<string, FirestoreRestValue>;
    } | null;
    if (!json?.fields) return null;
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(json.fields)) {
      out[k] = fromFirestoreValue(v);
    }
    return out as T;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function toSafeMediaDocId(filename: string): string {
  return String(filename || "")
    .replace(/[^a-zA-Z0-9_-]/g, "_")
    .slice(0, 128);
}

function buildFirestoreGalleryPayload(rawGallery: GalleryData): Record<string, unknown> {
  const g = normalizeGalleryData(rawGallery);
  const publicId = g.publicId && isSafeGalleryId(g.publicId) ? g.publicId : "mt_main";
  return {
    publicId,
    title: String(g.title || "موقع ديزاين أحمد").slice(0, 120),
    ...(g.subtitle !== undefined ? { subtitle: String(g.subtitle).slice(0, 240) } : {}),
    ...(g.whatsapp !== undefined ? { whatsapp: String(g.whatsapp).slice(0, 32) } : {}),
    accent: String(g.accent || "#22d3a7").slice(0, 16),
    ...(g.permanentBaseUrl ? { permanentBaseUrl: String(g.permanentBaseUrl).slice(0, 300) } : {}),
    categories: g.categories.slice(0, 100),
    videos: g.videos.slice(0, 2000),
    ...(g.publicUrl && !isTemporaryExpiringUrl(g.publicUrl)
      ? { publicUrl: String(g.publicUrl).slice(0, 500) }
      : {}),
    ...(g.publicSignature ? { publicSignature: String(g.publicSignature).slice(0, 150000) } : {}),
    ...(g.publicUpdatedAt ? { publicUpdatedAt: String(g.publicUpdatedAt).slice(0, 64) } : {}),
    updatedAt: new Date().toISOString(),
  };
}

async function syncGalleryToFirestoreRest(rawGallery: GalleryData): Promise<void> {
  const payload = buildFirestoreGalleryPayload(rawGallery);
  const publicId = String(payload.publicId || "mt_main");
  await firestoreWriteDoc("video_galleries", "main", payload);
  if (publicId && publicId !== "main") {
    await firestoreWriteDoc("video_galleries", publicId, payload);
  }
}

async function syncHistoryToFirestoreRest(items: UploadHistoryItem[]): Promise<void> {
  const cleanItems = (Array.isArray(items) ? items : []).slice(0, 500).map((it) => ({
    id: String(it.id || ""),
    name: String(it.name || ""),
    size: Number(it.size) || 0,
    link: String(it.link || ""),
    ...(it.thumb ? { thumb: String(it.thumb) } : {}),
    date: String(it.date || new Date().toISOString()),
  }));
  await firestoreWriteDoc("video_links_state", "history", {
    id: "history",
    items: cleanItems,
    updatedAt: new Date().toISOString(),
  });
}

async function saveMediaMappingToFirestoreRest(record: HostedMediaRecord): Promise<void> {
  const cleanId = toSafeMediaDocId(record.id || record.filename);
  if (!cleanId) return;
  await firestoreWriteDoc("permanent_media_links", cleanId, {
    id: cleanId,
    filename: String(record.filename).slice(0, 160),
    ...(record.originalName ? { originalName: String(record.originalName).slice(0, 200) } : {}),
    primaryUrl: String(record.primaryUrl).slice(0, 500),
    ...(record.backupUrl ? { backupUrl: String(record.backupUrl).slice(0, 500) } : {}),
    provider: String(record.provider || "catbox").slice(0, 40),
    ...(record.mime ? { mime: String(record.mime).slice(0, 120) } : {}),
    ...(typeof record.size === "number" ? { size: record.size } : {}),
    ...(typeof record.isPermanent === "boolean" ? { isPermanent: record.isPermanent } : {}),
    createdAt: String(record.createdAt || new Date().toISOString()).slice(0, 64),
  });
}

const VIDEO_MIME_BY_EXT: Record<string, string> = {
  ".mp4": "video/mp4",
  ".mov": "video/quicktime",
  ".webm": "video/webm",
  ".mkv": "video/x-matroska",
  ".avi": "video/x-msvideo",
  ".m4v": "video/mp4",
  ".3gp": "video/3gpp",
  ".flv": "video/x-flv",
  ".zip": "application/zip",
  ".rar": "application/vnd.rar",
  ".7z": "application/x-7z-compressed",
  ".tar": "application/x-tar",
  ".gz": "application/gzip",
  ".tgz": "application/gzip",
  ".bz2": "application/x-bzip2",
  ".xz": "application/x-xz",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".apng": "image/apng",
  ".pag": "application/octet-stream",
  ".svga": "application/octet-stream",
};

const ALLOWED_ASSET_PROXY_HOSTS = new Set([
  "files.catbox.moe",
  "catbox.moe",
  "pomf2.lain.la",
  "lain.la",
]);

function isAllowedExternalAssetUrl(rawUrl: string): URL | null {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== "https:") return null;
    const host = parsed.hostname.toLowerCase();
    if (!ALLOWED_ASSET_PROXY_HOSTS.has(host)) return null;
    if (parsed.username || parsed.password) return null;
    return parsed;
  } catch {
    return null;
  }
}

const tempDownloadMap = new Map<
  string,
  { filePath: string; filename: string; expires: number }
>();

interface UploadProgressState {
  stage: "preparing" | "compressing" | "uploading" | "done" | "error";
  provider?: string;
  uploadedBytes: number;
  totalBytes: number;
  pct: number;
  updatedAt: number;
}
const uploadProgressMap = new Map<string, UploadProgressState>();

interface CachedGalleryHtml {
  etag: string;
  html: string;
  gzip: Buffer;
}
const galleryHtmlCache = new Map<string, CachedGalleryHtml>();

function sendCachedGalleryHtml(
  req: express.Request,
  res: express.Response,
  scope: string,
  rawGallery: GalleryData
): express.Response {
  const activeOrigin = resolvePublicBaseUrl(req);
  const adapted = adaptGalleryLinksToOrigin(rawGallery, activeOrigin);
  const sig = computeGalleryContentSignature(adapted);
  const cacheKey = `${scope}|${activeOrigin}|${sig}`;

  let entry = galleryHtmlCache.get(cacheKey);
  if (!entry) {
    const html = renderPublicGalleryHtml(adapted);
    const gzip = zlib.gzipSync(Buffer.from(html, "utf8"), { level: 6 });
    const etag = `"${crypto.createHash("sha1").update(gzip).digest("hex").slice(0, 20)}"`;
    if (galleryHtmlCache.size >= 25) {
      const oldestKey = galleryHtmlCache.keys().next().value;
      if (oldestKey) galleryHtmlCache.delete(oldestKey);
    }
    entry = { etag, html, gzip };
    galleryHtmlCache.set(cacheKey, entry);
  }

  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.setHeader("ETag", entry.etag);
  res.setHeader("Vary", "Accept-Encoding");
  res.setHeader("Cache-Control", "public, max-age=30, stale-while-revalidate=300");

  if (req.headers["if-none-match"] === entry.etag) {
    return res.status(304).end();
  }

  const acceptEncoding = String(req.headers["accept-encoding"] || "");
  if (/\bgzip\b/i.test(acceptEncoding)) {
    res.setHeader("Content-Encoding", "gzip");
    res.setHeader("Content-Length", String(entry.gzip.length));
    return res.send(entry.gzip);
  }
  return res.send(entry.html);
}

setInterval(() => {
  const now = Date.now();
  for (const [token, item] of tempDownloadMap.entries()) {
    if (item.expires < now) {
      tempDownloadMap.delete(token);
      try {
        if (fs.existsSync(item.filePath)) fs.unlinkSync(item.filePath);
      } catch {}
    }
  }
  for (const [id, st] of uploadProgressMap.entries()) {
    if (now - st.updatedAt > 30 * 60_000) {
      uploadProgressMap.delete(id);
    }
  }
}, 60_000);

function readJsonFile<T>(filePath: string, fallback: T): T {
  try {
    if (!fs.existsSync(filePath)) return fallback;
    return JSON.parse(fs.readFileSync(filePath, "utf8")) as T;
  } catch {
    return fallback;
  }
}

function writeJsonFile(filePath: string, data: unknown): void {
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2), "utf8");
}

function readHostedRegistry(): Record<string, HostedMediaRecord> {
  const raw = readJsonFile<unknown>(HOSTED_REGISTRY_FILE, {});
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  return raw as Record<string, HostedMediaRecord>;
}

function writeHostedRegistry(reg: Record<string, HostedMediaRecord>): void {
  writeJsonFile(HOSTED_REGISTRY_FILE, reg);
}

function recordPermanentMediaLink(record: HostedMediaRecord): void {
  try {
    const reg = readHostedRegistry();
    reg[record.filename] = record;
    writeHostedRegistry(reg);
  } catch {}
  void saveMediaMappingToFirestoreRest(record);
}

function readHistory(): UploadHistoryItem[] {
  const raw = readJsonFile<unknown>(HISTORY_FILE, []);
  if (!Array.isArray(raw)) return [];
  return raw
    .filter(
      (item): item is UploadHistoryItem =>
        Boolean(item) &&
        typeof item === "object" &&
        isSafeHttpUrl((item as UploadHistoryItem).link)
    )
    .slice(0, 500);
}

function writeHistory(items: UploadHistoryItem[], syncRemote = true): void {
  const sliced = items.slice(0, 500);
  writeJsonFile(HISTORY_FILE, sliced);
  if (syncRemote) {
    void syncHistoryToFirestoreRest(sliced);
  }
}

function readGallery(): GalleryData {
  const raw = readJsonFile<unknown>(GALLERY_FILE, null);
  return normalizeGalleryData(raw ?? DEFAULT_GALLERY_DATA);
}

function writeGallery(data: GalleryData, syncRemote = true): void {
  const normalized = normalizeGalleryData(data);
  writeJsonFile(GALLERY_FILE, normalized);
  galleryHtmlCache.clear();
  if (syncRemote) {
    void syncGalleryToFirestoreRest(normalized);
  }
}

function resolvePublicBaseUrl(req: express.Request): string {
  const forwardedHost = String(req.headers["x-forwarded-host"] || "")
    .split(",")[0]
    .trim();
  const host = forwardedHost || String(req.get("host") || "").trim();
  const forwardedProto = String(req.headers["x-forwarded-proto"] || "")
    .split(",")[0]
    .trim();
  if (host) {
    const proto =
      forwardedProto === "http" || forwardedProto === "https"
        ? forwardedProto
        : host.startsWith("localhost") || host.startsWith("127.0.0.1")
          ? "http"
          : "https";
    return `${proto}://${host}`;
  }
  const envUrl = String(process.env.APP_URL || "").trim().replace(/\/+$/, "");
  return isSafeHttpUrl(envUrl) ? envUrl : "http://localhost:3000";
}

function isSafeChunkUploadId(raw: unknown): boolean {
  return typeof raw === "string" && /^[a-zA-Z0-9_-]{8,64}$/.test(raw.trim());
}

function buildMultipartBody(
  fields: Record<string, string>,
  fileField: { fieldName: string; filename: string; contentType: string; buf: Buffer }
): { body: Buffer; contentType: string } {
  const boundary = `----MotionToolsForm${crypto.randomBytes(12).toString("hex")}`;
  const chunks: Buffer[] = [];
  for (const [k, v] of Object.entries(fields)) {
    if (v === undefined || v === null || v === "") continue;
    chunks.push(
      Buffer.from(
        `--${boundary}\r\nContent-Disposition: form-data; name="${k}"\r\n\r\n${v}\r\n`,
        "utf8"
      )
    );
  }
  const safeName = sanitizeVideoFilename(fileField.filename).replace(/"/g, "_");
  chunks.push(
    Buffer.from(
      `--${boundary}\r\nContent-Disposition: form-data; name="${fileField.fieldName}"; filename="${safeName}"\r\nContent-Type: ${fileField.contentType || "application/octet-stream"}\r\n\r\n`,
      "utf8"
    )
  );
  chunks.push(fileField.buf);
  chunks.push(Buffer.from(`\r\n--${boundary}--\r\n`, "utf8"));
  return {
    body: Buffer.concat(chunks),
    contentType: `multipart/form-data; boundary=${boundary}`,
  };
}

async function uploadToCatbox(
  buf: Buffer,
  filename: string,
  mime: string,
  userhash: string
): Promise<string> {
  const safeName = sanitizeVideoFilename(filename);
  const fields: Record<string, string> = { reqtype: "fileupload" };
  if (userhash) {
    fields.userhash = userhash;
  }
  const { body, contentType } = buildMultipartBody(fields, {
    fieldName: "fileToUpload",
    filename: safeName,
    contentType: mime || "video/mp4",
    buf,
  });

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 120_000);
  try {
    const response = await fetch("https://catbox.moe/user/api.php", {
      method: "POST",
      body: new Uint8Array(body),
      signal: controller.signal,
      headers: {
        "Content-Type": contentType,
        "Content-Length": String(body.length),
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64)",
      },
    });
    const text = (await response.text()).trim();
    if (!response.ok || !isSafeHttpUrl(text)) {
      if (/not signed in|invalid userhash|userhash/i.test(text)) {
        throw Object.assign(
          new Error(
            "كود حساب Catbox (userhash) غير صحيح أو منتهي الصلاحية. امسحه من الإعدادات أو أدخل كوداً صحيحاً."
          ),
          { isUserhashError: true }
        );
      }
      throw new Error(text || `HTTP ${response.status}`);
    }
    return text;
  } finally {
    clearTimeout(timer);
  }
}

async function uploadToPomf(
  buf: Buffer,
  filename: string,
  mime: string
): Promise<string> {
  const safeName = sanitizeVideoFilename(filename);
  const { body, contentType } = buildMultipartBody(
    {},
    {
      fieldName: "files[]",
      filename: safeName,
      contentType: mime || "video/mp4",
      buf,
    }
  );

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 120_000);
  try {
    const response = await fetch("https://pomf2.lain.la/upload.php", {
      method: "POST",
      body: new Uint8Array(body),
      signal: controller.signal,
      headers: {
        "Content-Type": contentType,
        "Content-Length": String(body.length),
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64)",
      },
    });
    const data = (await response.json().catch(() => null)) as
      | { success?: boolean; files?: Array<{ url?: string }> }
      | null;
    const url =
      data?.success && Array.isArray(data.files) && typeof data.files[0]?.url === "string"
        ? data.files[0].url.trim()
        : "";
    if (!response.ok || !isSafeHttpUrl(url)) {
      throw new Error(`Pomf upload failed (HTTP ${response.status})`);
    }
    return url;
  } finally {
    clearTimeout(timer);
  }
}

function streamMultipartUploadFromFile(params: {
  url: string;
  fields: Record<string, string>;
  fileFieldName: string;
  filePath: string;
  fileSize: number;
  filename: string;
  mime: string;
  onProgress?: (uploadedBytes: number, totalBytes: number) => void;
}): Promise<{ status: number; body: string }> {
  return new Promise((resolve, reject) => {
    let parsed: URL;
    try {
      parsed = new URL(params.url);
    } catch {
      return reject(new Error("Invalid upload URL"));
    }

    const boundary = `----MotionToolsStream${crypto.randomBytes(12).toString("hex")}`;
    const safeName = sanitizeVideoFilename(params.filename).replace(/"/g, "_");
    const preParts: Buffer[] = [];
    for (const [k, v] of Object.entries(params.fields)) {
      if (v === undefined || v === null || v === "") continue;
      preParts.push(
        Buffer.from(
          `--${boundary}\r\nContent-Disposition: form-data; name="${k}"\r\n\r\n${v}\r\n`,
          "utf8"
        )
      );
    }
    preParts.push(
      Buffer.from(
        `--${boundary}\r\nContent-Disposition: form-data; name="${params.fileFieldName}"; filename="${safeName}"\r\nContent-Type: ${params.mime || "application/octet-stream"}\r\n\r\n`,
        "utf8"
      )
    );
    const preamble = Buffer.concat(preParts);
    const epilogue = Buffer.from(`\r\n--${boundary}--\r\n`, "utf8");
    const totalLength = preamble.length + params.fileSize + epilogue.length;

    let settled = false;
    let fileStream: fs.ReadStream | null = null;
    const fail = (err: Error) => {
      if (settled) return;
      settled = true;
      try {
        fileStream?.destroy();
      } catch {}
      try {
        req.destroy();
      } catch {}
      reject(err);
    };

    const req = https.request(
      {
        protocol: parsed.protocol,
        hostname: parsed.hostname,
        port: parsed.port || 443,
        path: `${parsed.pathname}${parsed.search}`,
        method: "POST",
        headers: {
          "Content-Type": `multipart/form-data; boundary=${boundary}`,
          "Content-Length": String(totalLength),
          "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64)",
          Connection: "keep-alive",
        },
      },
      (res) => {
        const resChunks: Buffer[] = [];
        let resLen = 0;
        res.on("data", (chunk: Buffer) => {
          resLen += chunk.length;
          if (resLen <= 1024 * 1024) resChunks.push(chunk);
        });
        res.on("end", () => {
          if (settled) return;
          settled = true;
          resolve({
            status: res.statusCode || 0,
            body: Buffer.concat(resChunks).toString("utf8"),
          });
        });
        res.on("error", (err) => fail(err));
      }
    );

    // Only timeout on genuine socket inactivity, never while bytes are actively uploading.
    req.setTimeout(120_000, () => {
      fail(new Error("انتهت مهلة انتظار الاستجابة من الخادم أثناء الرفع"));
    });
    req.on("error", (err) => fail(err));

    let sentFileBytes = 0;
    req.write(preamble);
    fileStream = fs.createReadStream(params.filePath, { highWaterMark: 256 * 1024 });
    fileStream.on("data", (chunk: Buffer | string) => {
      const bufChunk = typeof chunk === "string" ? Buffer.from(chunk) : chunk;
      sentFileBytes += bufChunk.length;
      if (params.onProgress) {
        params.onProgress(sentFileBytes, params.fileSize);
      }
      if (!req.write(bufChunk)) {
        fileStream?.pause();
        req.once("drain", () => {
          if (!settled) fileStream?.resume();
        });
      }
    });
    fileStream.on("end", () => {
      if (!settled) {
        req.end(epilogue);
      }
    });
    fileStream.on("error", (err) => fail(err));
  });
}

async function uploadFileToCatboxStream(
  filePath: string,
  fileSize: number,
  filename: string,
  mime: string,
  userhash: string,
  onProgress?: (uploadedBytes: number, totalBytes: number) => void
): Promise<string> {
  const safeName = sanitizeVideoFilename(filename);
  const fields: Record<string, string> = { reqtype: "fileupload" };
  if (userhash) fields.userhash = userhash;
  const res = await streamMultipartUploadFromFile({
    url: "https://catbox.moe/user/api.php",
    fields,
    fileFieldName: "fileToUpload",
    filePath,
    fileSize,
    filename: safeName,
    mime,
    onProgress,
  });
  const text = res.body.trim();
  if (res.status < 200 || res.status >= 300 || !isSafeHttpUrl(text)) {
    if (/not signed in|invalid userhash|userhash/i.test(text)) {
      throw Object.assign(
        new Error(
          "كود حساب Catbox (userhash) غير صحيح أو منتهي الصلاحية. امسحه من الإعدادات أو أدخل كوداً صحيحاً."
        ),
        { isUserhashError: true }
      );
    }
    throw new Error(text || `Catbox HTTP ${res.status}`);
  }
  return text;
}

async function uploadFileToPomfStream(
  filePath: string,
  fileSize: number,
  filename: string,
  mime: string,
  onProgress?: (uploadedBytes: number, totalBytes: number) => void
): Promise<string> {
  const safeName = sanitizeVideoFilename(filename);
  const res = await streamMultipartUploadFromFile({
    url: "https://pomf2.lain.la/upload.php",
    fields: {},
    fileFieldName: "files[]",
    filePath,
    fileSize,
    filename: safeName,
    mime,
    onProgress,
  });
  let data: { success?: boolean; files?: Array<{ url?: string }> } | null = null;
  try {
    data = JSON.parse(res.body);
  } catch {}
  const url =
    data?.success && Array.isArray(data.files) && typeof data.files[0]?.url === "string"
      ? data.files[0].url.trim()
      : "";
  if (res.status < 200 || res.status >= 300 || !isSafeHttpUrl(url)) {
    throw new Error(`Pomf2 HTTP ${res.status}`);
  }
  return url;
}

function saveToLocalHostedVideos(
  buf: Buffer,
  safeName: string,
  baseUrl: string
): { hostedFilename: string; link: string; filePath: string } {
  fs.mkdirSync(HOSTED_VIDEOS_DIR, { recursive: true });
  const ext = getSafeVideoExtension(safeName);
  const hostedFilename = `vid_${Date.now().toString(36)}_${crypto.randomBytes(4).toString("hex")}${ext}`;
  const resolvedBase = path.resolve(HOSTED_VIDEOS_DIR);
  const targetPath = path.resolve(HOSTED_VIDEOS_DIR, hostedFilename);
  if (!targetPath.startsWith(resolvedBase + path.sep)) {
    throw new Error("Invalid hosted path");
  }
  fs.writeFileSync(targetPath, buf);
  return { hostedFilename, link: `${baseUrl}/v/${hostedFilename}`, filePath: targetPath };
}

function saveToLocalHostedVideosFromFile(
  sourcePath: string,
  safeName: string,
  baseUrl: string
): { hostedFilename: string; link: string; filePath: string } {
  fs.mkdirSync(HOSTED_VIDEOS_DIR, { recursive: true });
  const ext = getSafeVideoExtension(safeName);
  const hostedFilename = `vid_${Date.now().toString(36)}_${crypto.randomBytes(4).toString("hex")}${ext}`;
  const resolvedBase = path.resolve(HOSTED_VIDEOS_DIR);
  const targetPath = path.resolve(HOSTED_VIDEOS_DIR, hostedFilename);
  if (!targetPath.startsWith(resolvedBase + path.sep)) {
    throw new Error("Invalid hosted path");
  }
  fs.copyFileSync(sourcePath, targetPath);
  return { hostedFilename, link: `${baseUrl}/v/${hostedFilename}`, filePath: targetPath };
}

async function uploadCatboxStreamWithRetry(params: {
  filePath: string;
  fileSize: number;
  filename: string;
  mime: string;
  userhash: string;
  onProgress?: (uploadedBytes: number, totalBytes: number) => void;
  maxAttempts?: number;
}): Promise<string> {
  const attempts = Math.max(1, params.maxAttempts ?? 3);
  let lastErr: unknown = null;
  for (let i = 0; i < attempts; i++) {
    try {
      return await uploadFileToCatboxStream(
        params.filePath,
        params.fileSize,
        params.filename,
        params.mime,
        params.userhash,
        params.onProgress
      );
    } catch (err: any) {
      lastErr = err;
      if (err?.isUserhashError) throw err;
      if (i < attempts - 1) {
        await new Promise((r) => setTimeout(r, (i + 1) * 700));
      }
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error("Catbox upload failed");
}

async function uploadCatboxBufferWithRetry(
  buf: Buffer,
  filename: string,
  mime: string,
  userhash: string,
  maxAttempts = 3
): Promise<string> {
  let lastErr: unknown = null;
  for (let i = 0; i < maxAttempts; i++) {
    try {
      return await uploadToCatbox(buf, filename, mime, userhash);
    } catch (err: any) {
      lastErr = err;
      if (err?.isUserhashError) throw err;
      if (i < maxAttempts - 1) {
        await new Promise((r) => setTimeout(r, (i + 1) * 600));
      }
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error("Catbox upload failed");
}

function mirrorLocalHostedFileToCatbox(params: {
  hostedFilename: string;
  filePath: string;
  originalName: string;
  primaryUrl: string;
  mime: string;
  fileSize: number;
  userhash: string;
}): Promise<string | undefined> {
  if (params.fileSize > CATBOX_MAX_UPLOAD_BYTES) {
    recordPermanentMediaLink({
      id: toSafeMediaDocId(params.hostedFilename),
      filename: params.hostedFilename,
      originalName: params.originalName,
      primaryUrl: params.primaryUrl,
      provider: "server",
      mime: params.mime,
      size: params.fileSize,
      isPermanent: false,
      createdAt: new Date().toISOString(),
    });
    return Promise.resolve(undefined);
  }
  return uploadCatboxStreamWithRetry({
    filePath: params.filePath,
    fileSize: params.fileSize,
    filename: params.originalName,
    mime: params.mime,
    userhash: params.userhash,
    maxAttempts: 2,
  })
    .then((catboxUrl) => {
      recordPermanentMediaLink({
        id: toSafeMediaDocId(params.hostedFilename),
        filename: params.hostedFilename,
        originalName: params.originalName,
        primaryUrl: params.primaryUrl,
        backupUrl: catboxUrl,
        provider: "server",
        mime: params.mime,
        size: params.fileSize,
        isPermanent: true,
        createdAt: new Date().toISOString(),
      });
      return catboxUrl;
    })
    .catch(() => {
      recordPermanentMediaLink({
        id: toSafeMediaDocId(params.hostedFilename),
        filename: params.hostedFilename,
        originalName: params.originalName,
        primaryUrl: params.primaryUrl,
        provider: "server",
        mime: params.mime,
        size: params.fileSize,
        isPermanent: false,
        createdAt: new Date().toISOString(),
      });
      return undefined;
    });
}

async function uploadOrHostVideoFile(params: {
  filePath: string;
  filename: string;
  mime: string;
  userhash: string;
  baseUrl: string;
  hostMode?: "auto" | "catbox" | "server";
  onProgress?: (provider: string, uploadedBytes: number, totalBytes: number) => void;
}): Promise<{
  link: string;
  provider: "catbox" | "pomf" | "server";
  backupUrl?: string;
  isPermanent: boolean;
}> {
  const safeName = sanitizeVideoFilename(params.filename);
  const mode = params.hostMode || "auto";
  const fileSize = fs.statSync(params.filePath).size;

  if (mode === "server") {
    const saved = saveToLocalHostedVideosFromFile(params.filePath, safeName, params.baseUrl);
    // Record immediately, and mirror to permanent Catbox CDN (await up to 25MB synchronously, else background)
    let backupUrl: string | undefined;
    const mirrorPromise = mirrorLocalHostedFileToCatbox({
      hostedFilename: saved.hostedFilename,
      filePath: saved.filePath,
      originalName: safeName,
      primaryUrl: saved.link,
      mime: params.mime,
      fileSize,
      userhash: params.userhash,
    });
    if (fileSize <= 25 * 1024 * 1024) {
      backupUrl = await Promise.race([
        mirrorPromise,
        new Promise<undefined>((r) => setTimeout(() => r(undefined), 15_000)),
      ]);
    }
    return {
      link: saved.link,
      provider: "server",
      ...(backupUrl ? { backupUrl } : {}),
      isPermanent: Boolean(backupUrl),
    };
  }

  if (fileSize <= CATBOX_MAX_UPLOAD_BYTES || mode === "catbox") {
    try {
      const catboxUrl = await uploadCatboxStreamWithRetry({
        filePath: params.filePath,
        fileSize,
        filename: safeName,
        mime: params.mime,
        userhash: params.userhash,
        onProgress: (up, tot) => params.onProgress?.("catbox", up, tot),
        maxAttempts: 3,
      });
      const catFilename = catboxUrl.split("/").pop() || safeName;
      recordPermanentMediaLink({
        id: toSafeMediaDocId(catFilename),
        filename: catFilename,
        originalName: safeName,
        primaryUrl: catboxUrl,
        backupUrl: catboxUrl,
        provider: "catbox",
        mime: params.mime,
        size: fileSize,
        isPermanent: true,
        createdAt: new Date().toISOString(),
      });
      return { link: catboxUrl, provider: "catbox", backupUrl: catboxUrl, isPermanent: true };
    } catch (err: any) {
      if (err?.isUserhashError || mode === "catbox") {
        throw err;
      }
    }
  }

  if (fileSize <= POMF_MAX_UPLOAD_BYTES) {
    try {
      const pomfUrl = await uploadFileToPomfStream(
        params.filePath,
        fileSize,
        safeName,
        params.mime,
        (up, tot) => params.onProgress?.("pomf", up, tot)
      );
      const pomfFilename = pomfUrl.split("/").pop() || safeName;
      recordPermanentMediaLink({
        id: toSafeMediaDocId(pomfFilename),
        filename: pomfFilename,
        originalName: safeName,
        primaryUrl: pomfUrl,
        backupUrl: pomfUrl,
        provider: "pomf",
        mime: params.mime,
        size: fileSize,
        isPermanent: true,
        createdAt: new Date().toISOString(),
      });
      return { link: pomfUrl, provider: "pomf", backupUrl: pomfUrl, isPermanent: true };
    } catch {}
  }

  const saved = saveToLocalHostedVideosFromFile(params.filePath, safeName, params.baseUrl);
  const backupUrl =
    fileSize <= CATBOX_MAX_UPLOAD_BYTES
      ? await mirrorLocalHostedFileToCatbox({
          hostedFilename: saved.hostedFilename,
          filePath: saved.filePath,
          originalName: safeName,
          primaryUrl: saved.link,
          mime: params.mime,
          fileSize,
          userhash: params.userhash,
        })
      : undefined;
  return {
    link: saved.link,
    provider: "server",
    ...(backupUrl ? { backupUrl } : {}),
    isPermanent: Boolean(backupUrl),
  };
}

async function uploadOrHostVideo(params: {
  buf: Buffer;
  filename: string;
  mime: string;
  userhash: string;
  baseUrl: string;
  hostMode?: "auto" | "catbox" | "server";
}): Promise<{
  link: string;
  provider: "catbox" | "pomf" | "server";
  backupUrl?: string;
  isPermanent: boolean;
}> {
  const safeName = sanitizeVideoFilename(params.filename);
  const mode = params.hostMode || "auto";

  if (mode === "server") {
    const saved = saveToLocalHostedVideos(params.buf, safeName, params.baseUrl);
    const backupUrl = await mirrorLocalHostedFileToCatbox({
      hostedFilename: saved.hostedFilename,
      filePath: saved.filePath,
      originalName: safeName,
      primaryUrl: saved.link,
      mime: params.mime,
      fileSize: params.buf.length,
      userhash: params.userhash,
    });
    return {
      link: saved.link,
      provider: "server",
      ...(backupUrl ? { backupUrl } : {}),
      isPermanent: Boolean(backupUrl),
    };
  }

  if (params.buf.length <= CATBOX_MAX_UPLOAD_BYTES || mode === "catbox") {
    try {
      const catboxUrl = await uploadCatboxBufferWithRetry(
        params.buf,
        safeName,
        params.mime,
        params.userhash,
        3
      );
      const catFilename = catboxUrl.split("/").pop() || safeName;
      recordPermanentMediaLink({
        id: toSafeMediaDocId(catFilename),
        filename: catFilename,
        originalName: safeName,
        primaryUrl: catboxUrl,
        backupUrl: catboxUrl,
        provider: "catbox",
        mime: params.mime,
        size: params.buf.length,
        isPermanent: true,
        createdAt: new Date().toISOString(),
      });
      return { link: catboxUrl, provider: "catbox", backupUrl: catboxUrl, isPermanent: true };
    } catch (err: any) {
      if (err?.isUserhashError || mode === "catbox") {
        throw err;
      }
    }
  }

  try {
    const pomfUrl = await uploadToPomf(params.buf, safeName, params.mime);
    return { link: pomfUrl, provider: "pomf", backupUrl: pomfUrl, isPermanent: true };
  } catch {
    const saved = saveToLocalHostedVideos(params.buf, safeName, params.baseUrl);
    const backupUrl = await mirrorLocalHostedFileToCatbox({
      hostedFilename: saved.hostedFilename,
      filePath: saved.filePath,
      originalName: safeName,
      primaryUrl: saved.link,
      mime: params.mime,
      fileSize: params.buf.length,
      userhash: params.userhash,
    });
    return {
      link: saved.link,
      provider: "server",
      ...(backupUrl ? { backupUrl } : {}),
      isPermanent: Boolean(backupUrl),
    };
  }
}

function runFfmpegCompress(
  inputPath: string,
  outputPath: string,
  maxw: number,
  crf: number
): Promise<void> {
  return new Promise((resolve, reject) => {
    const args = [
      "-y",
      "-hide_banner",
      "-loglevel",
      "error",
      "-i",
      inputPath,
      "-vf",
      `scale='min(iw,${maxw})':-2`,
      "-c:v",
      "libx264",
      "-preset",
      "veryfast",
      "-profile:v",
      "main",
      "-level",
      "4.0",
      "-crf",
      String(crf),
      "-pix_fmt",
      "yuv420p",
      "-g",
      "48",
      "-keyint_min",
      "24",
    ];
    if (crf >= 28) {
      const maxRate = maxw <= 600 ? "500k" : maxw <= 760 ? "750k" : "1100k";
      const bufSize = maxw <= 600 ? "1000k" : maxw <= 760 ? "1500k" : "2200k";
      args.push("-maxrate", maxRate, "-bufsize", bufSize);
    }
    args.push(
      "-c:a",
      "aac",
      "-b:a",
      "64k",
      "-ac",
      "2",
      "-map_metadata",
      "-1",
      "-movflags",
      "+faststart",
      outputPath
    );
    const child = spawn("ffmpeg", args, { windowsHide: true });
    let stderr = "";
    child.stderr.on("data", (chunk) => {
      stderr += chunk.toString();
    });
    child.on("error", (err) => {
      reject(new Error("أداة FFmpeg غير متاحة على الخادم: " + err.message));
    });
    child.on("exit", (code) => {
      if (code === 0) resolve();
      else reject(new Error("فشل ضغط الفيديو: " + (stderr.slice(-300) || `كود ${code}`)));
    });
  });
}

function runFfmpegExtractThumb(inputSource: string, outputJpgPath: string): Promise<boolean> {
  const tryAtOffset = (offsetSec: string) =>
    new Promise<boolean>((resolve) => {
      const args = [
        "-y",
        "-hide_banner",
        "-loglevel",
        "error",
        "-ss",
        offsetSec,
        "-i",
        inputSource,
        "-frames:v",
        "1",
        "-vf",
        "scale='min(iw,360)':-2",
        "-q:v",
        "6",
        outputJpgPath,
      ];
      const child = spawn("ffmpeg", args, { windowsHide: true });
      const timer = setTimeout(() => {
        try {
          child.kill("SIGKILL");
        } catch {}
        resolve(false);
      }, 12_000);
      child.on("error", () => {
        clearTimeout(timer);
        resolve(false);
      });
      child.on("exit", (code) => {
        clearTimeout(timer);
        const ok =
          code === 0 &&
          fs.existsSync(outputJpgPath) &&
          fs.statSync(outputJpgPath).size > 200;
        resolve(ok);
      });
    });

  return tryAtOffset("0.45").then((ok) => (ok ? true : tryAtOffset("0")));
}

export function registerVideoLinksRoutes(app: express.Express): void {
  try {
    fs.mkdirSync(TMP_DIR, { recursive: true });
    fs.mkdirSync(HOSTED_VIDEOS_DIR, { recursive: true });
    fs.mkdirSync(PUBLIC_GALLERIES_DIR, { recursive: true });
  } catch {}

  // Hydrate permanent gallery & history from Firestore on boot (survives container restarts)
  void (async () => {
    try {
      const [remoteGallery, remoteHistory] = await Promise.all([
        firestoreReadDoc<GalleryData>("video_galleries", "main"),
        firestoreReadDoc<{ items?: UploadHistoryItem[] }>("video_links_state", "history"),
      ]);
      const localGallery = readGallery();
      if (remoteGallery && Array.isArray(remoteGallery.videos)) {
        const localIsEmpty = localGallery.videos.length === 0;
        const remoteNewer =
          remoteGallery.videos.length >= localGallery.videos.length &&
          (!localGallery.publicUpdatedAt ||
            (remoteGallery.publicUpdatedAt && remoteGallery.publicUpdatedAt > localGallery.publicUpdatedAt));
        if (localIsEmpty || remoteNewer) {
          writeGallery(remoteGallery, false);
        } else if (localGallery.videos.length > 0) {
          void syncGalleryToFirestoreRest(localGallery);
        }
      } else if (localGallery.videos.length > 0) {
        void syncGalleryToFirestoreRest(localGallery);
      }

      const localHistory = readHistory();
      if (remoteHistory && Array.isArray(remoteHistory.items) && remoteHistory.items.length > localHistory.length) {
        writeHistory(remoteHistory.items, false);
      } else if (localHistory.length > 0) {
        void syncHistoryToFirestoreRest(localHistory);
      }
    } catch {}
  })();

  const rawVideoMiddleware = express.raw({
    type: "*/*",
    limit: "2gb",
  });

  const rawChunkMiddleware = express.raw({
    type: "*/*",
    limit: "24mb",
  });

  // Stream self-hosted videos with full HTTP Range (206 Partial Content) support + permanent cloud mirror fallback
  app.get("/v/:filename", async (req, res) => {
    const filename = String(req.params.filename || "").trim();
    if (!isSafeHostedVideoFilename(filename)) {
      return res.status(404).send("Not found");
    }
    const resolvedBase = path.resolve(HOSTED_VIDEOS_DIR);
    const filePath = path.resolve(HOSTED_VIDEOS_DIR, path.basename(filename));
    if (!filePath.startsWith(resolvedBase + path.sep)) {
      return res.status(404).send("Video not found");
    }
    if (!fs.existsSync(filePath)) {
      const reg = readHostedRegistry();
      let backupUrl = reg[filename]?.backupUrl;
      if (!backupUrl) {
        const remote = await firestoreReadDoc<HostedMediaRecord>(
          "permanent_media_links",
          toSafeMediaDocId(filename)
        );
        if (remote?.backupUrl && isSafeHttpUrl(remote.backupUrl)) {
          backupUrl = remote.backupUrl;
          reg[filename] = remote;
          try {
            writeHostedRegistry(reg);
          } catch {}
        }
      }
      if (backupUrl && isSafeHttpUrl(backupUrl) && !backupUrl.includes(`/v/${filename}`)) {
        res.setHeader("Access-Control-Allow-Origin", "*");
        res.setHeader("Cross-Origin-Resource-Policy", "cross-origin");
        res.setHeader("Cache-Control", "public, max-age=86400");
        return res.redirect(302, backupUrl);
      }
      return res.status(404).send("Video not found");
    }

    const stat = fs.statSync(filePath);
    const totalSize = stat.size;
    const ext = path.extname(filePath).toLowerCase();
    const contentType = VIDEO_MIME_BY_EXT[ext] || "application/octet-stream";
    const rangeHeader = req.headers.range;

    res.setHeader("Accept-Ranges", "bytes");
    res.setHeader("Content-Type", contentType);
    if (isArchiveFilename(filePath)) {
      res.setHeader(
        "Content-Disposition",
        `attachment; filename="${path.basename(filePath)}"`
      );
    }
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Cross-Origin-Resource-Policy", "cross-origin");
    res.setHeader("Cache-Control", "public, max-age=86400");

    if (rangeHeader && /^bytes=\d*-\d*$/.test(rangeHeader)) {
      const [startStr, endStr] = rangeHeader.replace("bytes=", "").split("-");
      const start = startStr ? Math.max(0, Number.parseInt(startStr, 10)) : 0;
      const end = endStr
        ? Math.min(totalSize - 1, Number.parseInt(endStr, 10))
        : totalSize - 1;
      if (start >= totalSize || end < start || !Number.isFinite(start) || !Number.isFinite(end)) {
        res.status(416).setHeader("Content-Range", `bytes */${totalSize}`);
        return res.end();
      }
      const chunkSize = end - start + 1;
      res.status(206);
      res.setHeader("Content-Range", `bytes ${start}-${end}/${totalSize}`);
      res.setHeader("Content-Length", String(chunkSize));
      return fs.createReadStream(filePath, { start, end }).pipe(res);
    }

    res.setHeader("Content-Length", String(totalSize));
    return fs.createReadStream(filePath).pipe(res);
  });

  // Allowlisted external CDN asset proxy for CORS-restricted SVGA/PAG previews
  app.get("/api/video-links/asset-proxy", async (req, res) => {
    const rawUrl = typeof req.query.url === "string" ? req.query.url.trim() : "";
    const parsed = isAllowedExternalAssetUrl(rawUrl);
    if (!parsed) {
      return res.status(400).json({ error: "رابط غير مسموح به." });
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 20_000);
    try {
      const upstream = await fetch(parsed.toString(), {
        method: "GET",
        redirect: "manual",
        signal: controller.signal,
        headers: {
          "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64)",
        },
      });
      if (upstream.status >= 300 && upstream.status < 400) {
        return res.status(502).json({ error: "Upstream redirect rejected" });
      }
      if (!upstream.ok) {
        return res.status(upstream.status).json({ error: `Upstream HTTP ${upstream.status}` });
      }
      const lenHeader = Number(upstream.headers.get("content-length") || "0");
      if (lenHeader > 100 * 1024 * 1024) {
        return res.status(413).json({ error: "Asset too large" });
      }
      const arrBuf = await upstream.arrayBuffer();
      if (arrBuf.byteLength > 100 * 1024 * 1024) {
        return res.status(413).json({ error: "Asset too large" });
      }
      const buf = Buffer.from(arrBuf);
      res.setHeader("Content-Type", getSafeAssetMimeType(parsed.pathname, "application/octet-stream"));
      res.setHeader("Content-Length", String(buf.length));
      res.setHeader("Access-Control-Allow-Origin", "*");
      res.setHeader("Cache-Control", "public, max-age=86400");
      return res.send(buf);
    } catch {
      return res.status(502).json({ error: "Failed to fetch asset" });
    } finally {
      clearTimeout(timer);
    }
  });

  // Temporary compressed video download endpoint
  app.get("/api/video-links/temp-download/:token", (req, res) => {
    const token = String(req.params.token || "").trim();
    const item = tempDownloadMap.get(token);
    if (!item || !fs.existsSync(item.filePath)) {
      return res.status(404).send("Compressed file expired or not found");
    }
    const asciiName = item.filename.replace(/[^\x20-\x7E]/g, "_") || "compressed.mp4";
    res.setHeader("Content-Type", "video/mp4");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="${asciiName}"; filename*=UTF-8''${encodeURIComponent(item.filename)}`
    );
    return fs.createReadStream(item.filePath).pipe(res);
  });

  // Public shareable permanent client portfolio gallery pages (Firestore-backed)
  app.get(["/g", "/gallery", "/g/", "/gallery/"], async (req, res) => {
    let gallery = readGallery();
    if (gallery.videos.length === 0) {
      const remoteMain = await firestoreReadDoc<GalleryData>("video_galleries", "main");
      if (remoteMain && Array.isArray(remoteMain.videos) && remoteMain.videos.length > 0) {
        gallery = normalizeGalleryData(remoteMain);
        writeGallery(gallery, false);
      }
    }
    return sendCachedGalleryHtml(req, res, "main", gallery);
  });

  app.get("/g/:publicId", async (req, res) => {
    const publicId = String(req.params.publicId || "").trim();
    if (!isSafeGalleryId(publicId)) {
      return res.status(404).send("Gallery not found");
    }
    const resolvedBase = path.resolve(PUBLIC_GALLERIES_DIR);
    const snapshotPath = path.resolve(PUBLIC_GALLERIES_DIR, `${publicId}.json`);
    if (!snapshotPath.startsWith(resolvedBase + path.sep)) {
      return res.status(403).send("Forbidden");
    }
    let data: GalleryData | null = null;
    if (fs.existsSync(snapshotPath)) {
      data = normalizeGalleryData(readJsonFile<unknown>(snapshotPath, DEFAULT_GALLERY_DATA));
    } else {
      const current = readGallery();
      if (current.publicId === publicId) {
        data = current;
      }
    }
    if (!data || data.videos.length === 0) {
      const remoteDoc =
        (await firestoreReadDoc<GalleryData>("video_galleries", publicId)) ||
        (await firestoreReadDoc<GalleryData>("video_galleries", "main"));
      if (remoteDoc && (remoteDoc.publicId === publicId || !data)) {
        const normalizedRemote = normalizeGalleryData(remoteDoc);
        if (normalizedRemote.publicId === publicId || normalizedRemote.videos.length > 0) {
          data = normalizedRemote;
          try {
            fs.mkdirSync(PUBLIC_GALLERIES_DIR, { recursive: true });
            writeJsonFile(snapshotPath, { ...data, publicId });
          } catch {}
        }
      }
    }
    if (!data) {
      return res.status(404).send("Gallery not found");
    }
    return sendCachedGalleryHtml(req, res, `pub:${publicId}`, data);
  });

  app.get("/api/video-links/status", (_req, res) => {
    const gallery = readGallery();
    const history = readHistory();
    return res.json({
      ok: true,
      galleryCount: gallery.videos.length,
      historyCount: history.length,
    });
  });

  // Upload History endpoints
  app.get("/api/video-links/history", async (_req, res) => {
    let history = readHistory();
    if (history.length === 0) {
      const remote = await firestoreReadDoc<{ items?: UploadHistoryItem[] }>(
        "video_links_state",
        "history"
      );
      if (remote && Array.isArray(remote.items) && remote.items.length > 0) {
        writeHistory(remote.items, false);
        history = readHistory();
      }
    }
    return res.json(history);
  });

  app.post("/api/video-links/history/clear", (_req, res) => {
    writeHistory([]);
    return res.json({ ok: true });
  });

  // Live progress endpoint for long streaming / multi-GB uploads
  app.get("/api/video-links/progress", (req, res) => {
    const uploadId = String(req.query.uploadId || "").trim();
    if (!isSafeChunkUploadId(uploadId)) {
      return res.status(400).json({ error: "معرّف الرفع غير صالح." });
    }
    const state = uploadProgressMap.get(uploadId);
    if (!state) {
      return res.json({ ok: true, stage: "preparing", uploadedBytes: 0, totalBytes: 0, pct: 0 });
    }
    return res.json({ ok: true, ...state });
  });

  // Chunked Upload Step 1: Append raw slice (bypasses Cloud Run 32MB per-request limit, unlimited total size)
  app.post("/api/video-links/chunk", rawChunkMiddleware, (req, res) => {
    const uploadId = String(req.query.uploadId || "").trim();
    const index = Number.parseInt(String(req.query.index ?? "0"), 10);
    if (!isSafeChunkUploadId(uploadId)) {
      return res.status(400).json({ error: "معرّف الرفع غير صالح." });
    }
    const buf = Buffer.isBuffer(req.body) ? req.body : Buffer.from(req.body || "");
    if (!buf.length) {
      return res.status(400).json({ error: "الجزء المرفوع فارغ." });
    }

    const resolvedTmp = path.resolve(TMP_DIR);
    const partPath = path.resolve(TMP_DIR, `${uploadId}.part`);
    if (!partPath.startsWith(resolvedTmp + path.sep)) {
      return res.status(403).json({ error: "مسار غير مسموح به." });
    }
    if (index === 0 && fs.existsSync(partPath)) {
      try {
        fs.unlinkSync(partPath);
      } catch {}
    }

    fs.appendFileSync(partPath, buf);
    const currentSize = fs.existsSync(partPath) ? fs.statSync(partPath).size : buf.length;
    return res.json({ ok: true, receivedBytes: currentSize });
  });

  // Chunked Upload Step 2: Optionally compress + upload/host + record history
  app.post("/api/video-links/process", async (req, res) => {
    const body = (req.body && typeof req.body === "object" ? req.body : {}) as Record<
      string,
      unknown
    >;
    const uploadId = String(body.uploadId || "").trim();
    if (!isSafeChunkUploadId(uploadId)) {
      return res.status(400).json({ error: "معرّف الرفع غير صالح." });
    }

    const partPath = path.join(TMP_DIR, `${uploadId}.part`);
    if (!fs.existsSync(partPath)) {
      return res.status(404).json({ error: "ملف الرفع المؤقت غير موجود." });
    }

    const rawName = typeof body.name === "string" ? body.name : "video.mp4";
    const safeName = sanitizeVideoFilename(rawName);
    const mime =
      typeof body.mime === "string" && body.mime.trim()
        ? body.mime.trim().slice(0, 120)
        : "video/mp4";
    const mode =
      body.mode === "upload-only" || body.mode === "compress-only"
        ? body.mode
        : "compress-upload";
    const hostMode =
      body.hostMode === "catbox" || body.hostMode === "server" ? body.hostMode : "auto";
    const userhashHeader =
      typeof req.headers["x-catbox-userhash"] === "string"
        ? req.headers["x-catbox-userhash"]
        : "";
    const userhash = (userhashHeader || String(body.userhash || "")).trim().slice(0, 120);
    const { maxw, crf } = clampCompressOptions({ maxw: body.maxw, crf: body.crf });

    const isArchive = isArchiveFilename(safeName);
    const isDirectAsset = isDirectUploadAssetFilename(safeName);
    if ((isArchive || isDirectAsset) && mode === "compress-only") {
      try {
        if (fs.existsSync(partPath)) fs.unlinkSync(partPath);
      } catch {}
      return res.status(400).json({
        error: isArchive
          ? "الملفات المضغوطة يتم رفعها كرابط مباشر ولا تحتاج لضغط فيديو."
          : "ملفات الهدايا والصور المتحركة (GIF, WebP, APNG, PAG, SVGA) تُرفع مباشرة بصيغتها الأصلية ولا تحتاج لضغط MP4.",
      });
    }

    const ext = getSafeVideoExtension(safeName);
    const inFile = path.join(TMP_DIR, `${uploadId}-in${ext}`);
    const outFile = path.join(TMP_DIR, `${uploadId}-out.mp4`);
    const outFile2 = path.join(TMP_DIR, `${uploadId}-out2.mp4`);
    const thumbFile = path.join(TMP_DIR, `${uploadId}-thumb.jpg`);

    let cleanupOut = true;
    try {
      fs.renameSync(partPath, inFile);
      const originalSize = fs.statSync(inFile).size;
      let finalFilePath = inFile;
      let finalName = safeName;

      if (!isArchive && !isDirectAsset && (mode === "compress-upload" || mode === "compress-only")) {
        uploadProgressMap.set(uploadId, {
          stage: "compressing",
          uploadedBytes: 0,
          totalBytes: originalSize,
          pct: 0,
          updatedAt: Date.now(),
        });
        await runFfmpegCompress(inFile, outFile, maxw, crf);
        const compressedSize = fs.existsSync(outFile) ? fs.statSync(outFile).size : 0;
        if (compressedSize > 0 && (compressedSize < originalSize || ext !== ".mp4")) {
          finalFilePath = outFile;
          if (!finalName.toLowerCase().endsWith(".mp4")) {
            finalName = finalName.replace(/\.[^.]+$/, "") + ".mp4";
          }
        }
        // Second-pass compression if still above Catbox's 200 MB permanent limit
        const firstPassSize = fs.statSync(finalFilePath).size;
        if (
          mode === "compress-upload" &&
          hostMode !== "server" &&
          firstPassSize > CATBOX_MAX_UPLOAD_BYTES
        ) {
          const tightMaxw = Math.min(maxw, 540);
          const tightCrf = Math.max(crf, 33);
          await runFfmpegCompress(inFile, outFile2, tightMaxw, tightCrf).catch(() => {});
          const tightSize = fs.existsSync(outFile2) ? fs.statSync(outFile2).size : 0;
          if (tightSize > 0 && tightSize < firstPassSize) {
            finalFilePath = outFile2;
            if (!finalName.toLowerCase().endsWith(".mp4")) {
              finalName = finalName.replace(/\.[^.]+$/, "") + ".mp4";
            }
          }
        }
      }

      const finalSize = fs.statSync(finalFilePath).size;

      if (mode === "compress-only") {
        const dlToken = crypto.randomBytes(12).toString("hex");
        const savedTempPath = path.join(TMP_DIR, `dl_${dlToken}.mp4`);
        fs.copyFileSync(finalFilePath, savedTempPath);
        tempDownloadMap.set(dlToken, {
          filePath: savedTempPath,
          filename: finalName.toLowerCase().endsWith(".mp4")
            ? finalName
            : `${finalName.replace(/\.[^.]+$/, "")}.mp4`,
          expires: Date.now() + 15 * 60_000,
        });
        return res.json({
          ok: true,
          originalSize,
          finalSize,
          downloadUrl: `/api/video-links/temp-download/${dlToken}`,
        });
      }

      const baseUrl = resolvePublicBaseUrl(req);
      const effectiveMime = getSafeAssetMimeType(finalName, mime);
      uploadProgressMap.set(uploadId, {
        stage: "uploading",
        uploadedBytes: 0,
        totalBytes: finalSize,
        pct: 0,
        updatedAt: Date.now(),
      });
      const thumbTask =
        !isArchive && !isDirectAsset
          ? runFfmpegExtractThumb(finalFilePath, thumbFile)
              .then(async (ok) => {
                if (!ok) return undefined;
                const thumbBuf = fs.readFileSync(thumbFile);
                const thumbName = `${finalName.replace(/\.[^.]+$/, "") || "gift"}_thumb.jpg`;
                const upThumb = await uploadOrHostVideo({
                  buf: thumbBuf,
                  filename: thumbName,
                  mime: "image/jpeg",
                  userhash,
                  baseUrl,
                  hostMode,
                });
                return upThumb.link;
              })
              .catch(() => undefined)
          : Promise.resolve(undefined);

      const [{ link, provider, backupUrl, isPermanent }, thumbUrl] = await Promise.all([
        uploadOrHostVideoFile({
          filePath: finalFilePath,
          filename: finalName,
          mime: effectiveMime,
          userhash,
          baseUrl,
          hostMode,
          onProgress: (prov, uploadedBytes, totalBytes) => {
            const pct = totalBytes > 0 ? Math.min(99, Math.round((uploadedBytes / totalBytes) * 100)) : 0;
            uploadProgressMap.set(uploadId, {
              stage: "uploading",
              provider: prov,
              uploadedBytes,
              totalBytes,
              pct,
              updatedAt: Date.now(),
            });
          },
        }),
        thumbTask,
      ]);

      uploadProgressMap.set(uploadId, {
        stage: "done",
        provider,
        uploadedBytes: finalSize,
        totalBytes: finalSize,
        pct: 100,
        updatedAt: Date.now(),
      });

      const entry: UploadHistoryItem = {
        id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
        name: finalName,
        size: finalSize,
        link,
        ...(thumbUrl ? { thumb: thumbUrl } : {}),
        date: new Date().toISOString(),
      };
      const history = readHistory();
      history.unshift(entry);
      writeHistory(history);

      return res.json({
        ok: true,
        entry,
        thumb: thumbUrl,
        originalSize,
        finalSize,
        provider,
        ...(backupUrl ? { backupUrl } : {}),
        isPermanent,
      });
    } catch (err: unknown) {
      uploadProgressMap.set(uploadId, {
        stage: "error",
        uploadedBytes: 0,
        totalBytes: 0,
        pct: 0,
        updatedAt: Date.now(),
      });
      const msg = err instanceof Error ? err.message : "فشلت معالجة أو رفع الفيديو.";
      return res.status(502).json({ error: msg });
    } finally {
      setTimeout(() => uploadProgressMap.delete(uploadId), 15_000);
      try {
        if (fs.existsSync(partPath)) fs.unlinkSync(partPath);
      } catch {}
      try {
        if (fs.existsSync(inFile)) fs.unlinkSync(inFile);
      } catch {}
      try {
        if (fs.existsSync(thumbFile)) fs.unlinkSync(thumbFile);
      } catch {}
      if (cleanupOut) {
        try {
          if (fs.existsSync(outFile)) fs.unlinkSync(outFile);
        } catch {}
        try {
          if (fs.existsSync(outFile2)) fs.unlinkSync(outFile2);
        } catch {}
      }
    }
  });

  // Single-request Video Compression endpoint (for small/medium videos)
  app.post("/api/video-links/compress", rawVideoMiddleware, async (req, res) => {
    const rawName =
      typeof req.query.name === "string"
        ? req.query.name
        : String(req.headers["x-filename"] || "video.mp4");
    const safeName = sanitizeVideoFilename(rawName);
    const { maxw, crf } = clampCompressOptions({
      maxw: req.query.maxw,
      crf: req.query.crf,
    });
    const buf = Buffer.isBuffer(req.body) ? req.body : Buffer.from(req.body || "");

    if (!buf.length) {
      return res.status(400).json({ error: "الملف فارغ." });
    }

    const token = crypto.randomBytes(6).toString("hex");
    const ext = getSafeVideoExtension(safeName);
    const inFile = path.join(TMP_DIR, `${token}-in${ext}`);
    const outFile = path.join(TMP_DIR, `${token}-out.mp4`);

    try {
      fs.writeFileSync(inFile, buf);
      await runFfmpegCompress(inFile, outFile, maxw, crf);
      const compressed = fs.existsSync(outFile) ? fs.readFileSync(outFile) : Buffer.alloc(0);
      const useCompressed = compressed.length > 0 && compressed.length < buf.length;
      const resultBuf = useCompressed ? compressed : buf;

      res.setHeader("Content-Type", "video/mp4");
      res.setHeader("Content-Length", String(resultBuf.length));
      res.setHeader("X-Original-Size", String(buf.length));
      res.setHeader("X-New-Size", String(resultBuf.length));
      res.setHeader("Cache-Control", "no-store");
      return res.send(resultBuf);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "حدث خطأ أثناء ضغط الفيديو.";
      return res.status(500).json({ error: msg });
    } finally {
      try {
        if (fs.existsSync(inFile)) fs.unlinkSync(inFile);
      } catch {}
      try {
        if (fs.existsSync(outFile)) fs.unlinkSync(outFile);
      } catch {}
    }
  });

  // Single-request Upload (with Catbox + automatic server fallback)
  app.post("/api/video-links/upload", rawVideoMiddleware, async (req, res) => {
    const rawName =
      typeof req.query.name === "string"
        ? req.query.name
        : String(req.headers["x-filename"] || "video.mp4");
    const safeName = sanitizeVideoFilename(rawName);
    const mime =
      typeof req.query.type === "string" && req.query.type.trim()
        ? req.query.type.trim().slice(0, 120)
        : "video/mp4";
    const userhashHeader =
      typeof req.headers["x-catbox-userhash"] === "string"
        ? req.headers["x-catbox-userhash"]
        : "";
    const userhashQuery = typeof req.query.userhash === "string" ? req.query.userhash : "";
    const userhash = (userhashHeader || userhashQuery).trim().slice(0, 120);

    const buf = Buffer.isBuffer(req.body) ? req.body : Buffer.from(req.body || "");
    if (!buf.length) {
      return res.status(400).json({ error: "الملف فارغ." });
    }

    try {
      const { link, provider, backupUrl, isPermanent } = await uploadOrHostVideo({
        buf,
        filename: safeName,
        mime,
        userhash,
        baseUrl: resolvePublicBaseUrl(req),
        hostMode: "auto",
      });
      const entry: UploadHistoryItem = {
        id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
        name: safeName,
        size: buf.length,
        link,
        date: new Date().toISOString(),
      };
      const history = readHistory();
      history.unshift(entry);
      writeHistory(history);
      return res.json({ ...entry, provider, ...(backupUrl ? { backupUrl } : {}), isPermanent });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "فشل رفع الفيديو.";
      return res.status(502).json({ error: msg });
    }
  });

  // Client Portfolio Gallery CRUD APIs
  app.get("/api/video-links/gallery", async (req, res) => {
    const baseUrl = resolvePublicBaseUrl(req);
    let current = readGallery();
    if (current.videos.length === 0) {
      const remoteMain = await firestoreReadDoc<GalleryData>("video_galleries", "main");
      if (remoteMain && Array.isArray(remoteMain.videos) && remoteMain.videos.length > 0) {
        current = normalizeGalleryData(remoteMain);
        writeGallery(current, false);
      }
    }
    return res.json(adaptGalleryLinksToOrigin(current, baseUrl));
  });

  app.post("/api/video-links/gallery", (req, res) => {
    const patch = (req.body && typeof req.body === "object" ? req.body : {}) as Record<
      string,
      unknown
    >;
    const current = readGallery();

    if (typeof patch.title === "string" && patch.title.trim()) {
      current.title = patch.title.trim().slice(0, 120);
    }
    if (typeof patch.subtitle === "string") {
      current.subtitle = patch.subtitle.trim().slice(0, 240);
    }
    if (typeof patch.whatsapp === "string") {
      current.whatsapp = sanitizeWhatsappNumber(patch.whatsapp);
    }
    if (typeof patch.accent === "string") {
      current.accent = sanitizeHexColor(patch.accent, current.accent);
    }
    if (typeof patch.permanentBaseUrl === "string") {
      const nextPermanent = normalizePermanentBaseUrl(patch.permanentBaseUrl);
      if (nextPermanent) {
        current.permanentBaseUrl = nextPermanent;
      } else if (!patch.permanentBaseUrl.trim()) {
        delete current.permanentBaseUrl;
      }
      if (current.publicId && isSafeGalleryId(current.publicId)) {
        const origin = current.permanentBaseUrl || resolvePublicBaseUrl(req);
        current.publicUrl = `${origin}/g/${current.publicId}`;
        delete current.publicExpiresAt;
      }
    }
    if (Array.isArray(patch.categories)) {
      current.categories = normalizeCategories(patch.categories);
      const validIds = new Set(current.categories.map((c) => c.id));
      current.videos.forEach((v) => {
        if (!validIds.has(v.category)) v.category = "all";
      });
    }

    writeGallery(current);
    return res.json(adaptGalleryLinksToOrigin(readGallery(), resolvePublicBaseUrl(req)));
  });

  app.post("/api/video-links/gallery/add", (req, res) => {
    const body = (req.body && typeof req.body === "object" ? req.body : {}) as Record<
      string,
      unknown
    >;
    const link = typeof body.link === "string" ? body.link.trim() : "";
    if (!isSafeHttpUrl(link)) {
      return res.status(400).json({ error: "رابط الفيديو غير صالح (يجب أن يبدأ بـ http أو https)." });
    }

    const current = readGallery();
    const validIds = new Set(current.categories.map((c) => c.id));
    const category =
      typeof body.category === "string" && validIds.has(body.category)
        ? body.category
        : "all";
    const thumb =
      typeof body.thumb === "string" && isSafeHttpUrl(body.thumb)
        ? body.thumb.trim()
        : undefined;
    const video = {
      id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      name:
        typeof body.name === "string" && body.name.trim()
          ? body.name.trim().slice(0, 160)
          : "فيديو",
      link,
      ...(thumb ? { thumb } : {}),
      size: Number.isFinite(Number(body.size)) ? Math.max(0, Number(body.size)) : 0,
      category,
      date: new Date().toISOString(),
    };
    current.videos.unshift(video);
    writeGallery(current);
    return res.json(video);
  });

  app.post("/api/video-links/gallery/generate-thumbs", async (req, res) => {
    const userhashHeader =
      typeof req.headers["x-catbox-userhash"] === "string"
        ? req.headers["x-catbox-userhash"]
        : "";
    const userhash = userhashHeader.trim().slice(0, 120);
    const reqBody = (req.body && typeof req.body === "object" ? req.body : {}) as Record<
      string,
      unknown
    >;
    const reqLimit = Number.parseInt(String(reqBody.limit ?? "16"), 10);
    const batchLimit = Number.isFinite(reqLimit) ? Math.min(24, Math.max(1, reqLimit)) : 16;
    const baseUrl = resolvePublicBaseUrl(req);
    const current = readGallery();
    const pending = current.videos.filter(
      (v) =>
        !v.thumb &&
        isSafeHttpUrl(v.link) &&
        !isArchiveFilename(v.name) &&
        !isArchiveFilename(v.link) &&
        !isDirectUploadAssetFilename(v.name) &&
        !isDirectUploadAssetFilename(v.link)
    );
    const batch = pending.slice(0, batchLimit);
    let updatedCount = 0;

    let cursor = 0;
    const workerCount = Math.min(2, batch.length);
    await Promise.all(
      Array.from({ length: workerCount }, async () => {
        while (cursor < batch.length) {
          const vid = batch[cursor++];
          if (!vid) break;
          const tmpJpg = path.join(TMP_DIR, `th_${crypto.randomBytes(6).toString("hex")}.jpg`);
          try {
            const ok = await runFfmpegExtractThumb(vid.link, tmpJpg);
            if (ok && fs.existsSync(tmpJpg)) {
              const buf = fs.readFileSync(tmpJpg);
              const up = await uploadOrHostVideo({
                buf,
                filename: `${sanitizeVideoFilename(vid.name).replace(/\.[^.]+$/, "") || "gift"}_thumb.jpg`,
                mime: "image/jpeg",
                userhash,
                baseUrl,
                hostMode: "auto",
              });
              if (isSafeHttpUrl(up.link)) {
                vid.thumb = up.link;
                updatedCount++;
              }
            }
          } catch {}
          finally {
            try {
              if (fs.existsSync(tmpJpg)) fs.unlinkSync(tmpJpg);
            } catch {}
          }
        }
      })
    );

    if (updatedCount > 0) {
      writeGallery(current);
    }

    return res.json({
      ok: true,
      updatedCount,
      remainingCount: Math.max(0, pending.length - batch.length),
      gallery: adaptGalleryLinksToOrigin(readGallery(), baseUrl),
    });
  });

  app.post("/api/video-links/gallery/remove", (req, res) => {
    const body = (req.body && typeof req.body === "object" ? req.body : {}) as Record<
      string,
      unknown
    >;
    const targetId = typeof body.id === "string" ? body.id.trim() : "";
    if (!targetId) {
      return res.status(400).json({ error: "معرّف الفيديو مطلوب." });
    }
    const current = readGallery();
    current.videos = current.videos.filter((v) => v.id !== targetId);
    writeGallery(current);
    return res.json({ ok: true });
  });

  app.post("/api/video-links/gallery/clear", (req, res) => {
    const body = (req.body && typeof req.body === "object" ? req.body : {}) as Record<
      string,
      unknown
    >;
    const category = typeof body.category === "string" ? body.category.trim() : "all";
    const current = readGallery();
    if (!category || category === "all") {
      current.videos = [];
    } else {
      current.videos = current.videos.filter((v) => v.category !== category);
    }
    writeGallery(current);
    return res.json({
      ok: true,
      gallery: adaptGalleryLinksToOrigin(readGallery(), resolvePublicBaseUrl(req)),
    });
  });

  app.post("/api/video-links/gallery/move", (req, res) => {
    const body = (req.body && typeof req.body === "object" ? req.body : {}) as Record<
      string,
      unknown
    >;
    const targetId = typeof body.id === "string" ? body.id.trim() : "";
    const targetCategory = typeof body.category === "string" ? body.category.trim() : "";
    const current = readGallery();
    const video = current.videos.find((v) => v.id === targetId);
    if (!video) {
      return res.status(404).json({ error: "الفيديو غير موجود في المعرض." });
    }
    if (!current.categories.some((c) => c.id === targetCategory)) {
      return res.status(400).json({ error: "التصنيف غير موجود." });
    }
    video.category = targetCategory;
    writeGallery(current);
    return res.json({ ok: true });
  });

  app.post("/api/video-links/gallery/publish", async (req, res) => {
    const current = readGallery();
    const baseUrl = resolvePublicBaseUrl(req);
    const effectiveOrigin = normalizePermanentBaseUrl(current.permanentBaseUrl) || baseUrl;
    const adapted = adaptGalleryLinksToOrigin(current, effectiveOrigin);
    const publicId =
      current.publicId && isSafeGalleryId(current.publicId)
        ? current.publicId
        : `mt_${crypto.randomBytes(4).toString("hex")}`;
    const signature = computeGalleryContentSignature(current);

    fs.mkdirSync(PUBLIC_GALLERIES_DIR, { recursive: true });
    const resolvedBase = path.resolve(PUBLIC_GALLERIES_DIR);
    const snapshotPath = path.resolve(PUBLIC_GALLERIES_DIR, `${publicId}.json`);
    if (!snapshotPath.startsWith(resolvedBase + path.sep)) {
      return res.status(500).json({ error: "Invalid gallery path" });
    }

    const publicUrl = `${effectiveOrigin}/g/${publicId}`;
    current.publicId = publicId;
    current.publicUrl = publicUrl;
    current.publicSignature = signature;
    current.publicUpdatedAt = new Date().toISOString();
    delete current.publicExpiresAt;

    writeJsonFile(snapshotPath, { ...adapted, publicId, publicUrl, publicSignature: signature, publicUpdatedAt: current.publicUpdatedAt });
    writeGallery(current, false);
    await syncGalleryToFirestoreRest(current);

    return res.json({
      ok: true,
      publicId,
      publicUrl,
      isPermanent: true,
      provider: "server",
      gallery: adaptGalleryLinksToOrigin(readGallery(), effectiveOrigin),
    });
  });

  // Upgrade any temporary/expiring link (ship.place, gofile, buzzheavier, /v/, etc.) to permanent Catbox CDN + sync gallery/history
  app.post("/api/video-links/upgrade-permanent", async (req, res) => {
    const body = (req.body && typeof req.body === "object" ? req.body : {}) as Record<string, unknown>;
    const rawUrl = typeof body.url === "string" ? body.url.trim() : "";
    const rawName = typeof body.name === "string" ? body.name.trim() : "";
    const userhashHeader =
      typeof req.headers["x-catbox-userhash"] === "string"
        ? req.headers["x-catbox-userhash"]
        : "";
    const userhash = userhashHeader.trim().slice(0, 120);

    if (!isSafeHttpUrl(rawUrl)) {
      return res.status(400).json({ error: "الرابط غير صالح." });
    }
    let parsed: URL;
    try {
      parsed = new URL(rawUrl);
    } catch {
      return res.status(400).json({ error: "الرابط غير صالح." });
    }
    const host = parsed.hostname.toLowerCase();
    if (
      host === "localhost" ||
      host === "127.0.0.1" ||
      host === "::1" ||
      host.startsWith("10.") ||
      host.startsWith("192.168.") ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(host) ||
      host.startsWith("169.254.")
    ) {
      // Allow local /v/ files from disk directly if on same host
      if (!parsed.pathname.startsWith("/v/")) {
        return res.status(400).json({ error: "لا يمكن جلب روابط داخلية غير مسموح بها." });
      }
    }

    const token = crypto.randomBytes(6).toString("hex");
    const safeName = sanitizeVideoFilename(rawName || parsed.pathname.split("/").pop() || "video.mp4");
    const ext = getSafeVideoExtension(safeName);
    const tmpPath = path.join(TMP_DIR, `upg_${token}${ext}`);

    try {
      let sourcePath = tmpPath;
      let shouldDeleteTmp = true;

      if (parsed.pathname.startsWith("/v/")) {
        const fname = path.basename(parsed.pathname.slice(3));
        const localFile = path.resolve(HOSTED_VIDEOS_DIR, fname);
        if (
          isSafeHostedVideoFilename(fname) &&
          localFile.startsWith(path.resolve(HOSTED_VIDEOS_DIR) + path.sep) &&
          fs.existsSync(localFile)
        ) {
          sourcePath = localFile;
          shouldDeleteTmp = false;
        }
      }

      if (shouldDeleteTmp) {
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), 90_000);
        try {
          const upstream = await fetch(parsed.toString(), {
            method: "GET",
            signal: ctrl.signal,
            headers: { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64)" },
          });
          if (!upstream.ok) {
            return res.status(502).json({ error: `تعذر تنزيل الملف من الرابط الأصلي (HTTP ${upstream.status}).` });
          }
          const len = Number(upstream.headers.get("content-length") || "0");
          if (len > CATBOX_MAX_UPLOAD_BYTES) {
            return res.status(413).json({
              error: "حجم الملف أكبر من 200 ميجابايت؛ اضغط الفيديو أولاً ليصبح تحت 200 ميجابايت للرفع الدائم.",
            });
          }
          const arrBuf = await upstream.arrayBuffer();
          if (arrBuf.byteLength === 0) {
            return res.status(400).json({ error: "الملف المسترجع فارغ." });
          }
          if (arrBuf.byteLength > CATBOX_MAX_UPLOAD_BYTES) {
            return res.status(413).json({
              error: "حجم الملف أكبر من 200 ميجابايت؛ اضغط الفيديو أولاً ليصبح تحت 200 ميجابايت للرفع الدائم.",
            });
          }
          fs.writeFileSync(tmpPath, Buffer.from(arrBuf));
        } finally {
          clearTimeout(timer);
        }
      }

      const fileSize = fs.statSync(sourcePath).size;
      if (fileSize > CATBOX_MAX_UPLOAD_BYTES) {
        return res.status(413).json({
          error: "حجم الملف أكبر من 200 ميجابايت؛ اضغط الفيديو أولاً للرفع الدائم.",
        });
      }

      const mime = getSafeAssetMimeType(safeName, "video/mp4");
      const newUrl = await uploadCatboxStreamWithRetry({
        filePath: sourcePath,
        fileSize,
        filename: safeName,
        mime,
        userhash,
        maxAttempts: 3,
      });

      // Update gallery & history entries matching rawUrl
      const gallery = readGallery();
      let galleryChanged = false;
      gallery.videos = gallery.videos.map((v) => {
        if (v.link === rawUrl) {
          galleryChanged = true;
          return { ...v, link: newUrl };
        }
        return v;
      });
      if (galleryChanged) {
        writeGallery(gallery);
      }

      const history = readHistory();
      let historyChanged = false;
      const nextHistory = history.map((h) => {
        if (h.link === rawUrl) {
          historyChanged = true;
          return { ...h, link: newUrl };
        }
        return h;
      });
      if (historyChanged) {
        writeHistory(nextHistory);
      }

      const catFilename = newUrl.split("/").pop() || safeName;
      recordPermanentMediaLink({
        id: toSafeMediaDocId(catFilename),
        filename: catFilename,
        originalName: safeName,
        primaryUrl: newUrl,
        backupUrl: newUrl,
        provider: "catbox",
        mime,
        size: fileSize,
        isPermanent: true,
        createdAt: new Date().toISOString(),
      });

      return res.json({
        ok: true,
        oldUrl: rawUrl,
        newUrl,
        provider: "catbox",
        isPermanent: true,
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "فشلت ترقية الرابط إلى رابط دائم.";
      return res.status(502).json({ error: msg });
    } finally {
      try {
        if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
      } catch {}
    }
  });

  app.get("/api/video-links/gallery/export", (req, res) => {
    const adapted = adaptGalleryLinksToOrigin(readGallery(), resolvePublicBaseUrl(req));
    const html = renderPublicGalleryHtml(adapted);
    res.setHeader("Content-Type", "application/octet-stream");
    res.setHeader("Content-Disposition", 'attachment; filename="gallery.html"');
    res.setHeader("Cache-Control", "no-store");
    return res.send(html);
  });
}
