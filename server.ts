import "dotenv/config";
import express from "express";
import { createServer as createViteServer } from "vite";
import path from "path";
import fs from "fs";
import crypto from "crypto";
import { fileURLToPath } from "url";
import { registerSvgaGeniusAddon } from "./sites/svga-genius/standaloneServer";
import { registerSvgaStudioProAddon } from "./sites/svga-studio-pro/standaloneServer";
import { registerVideoLinksRoutes } from "./server/videoLinksRoutes";
import { registerVideoDownloaderRoutes } from "./server/videoDownloaderRoutes";
import { registerMunazzilClassicRoutes } from "./server/munazzilClassicRoutes";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

let serverMaintenanceState = {
  isMaintenanceMode: false,
  message: "الموقع حالياً تحت التحديث والتطوير، يرجى الانتظار حتى انتهاء أعمال التطوير.",
  title: "الموقع تحت التحديث والتطوير",
  estimatedTime: "",
  updatedAt: new Date().toISOString(),
};

const downloadStore = new Map<
  string,
  { buffer: Buffer; mime: string; name: string; expires: number }
>();

setInterval(() => {
  const now = Date.now();
  for (const [id, item] of downloadStore.entries()) {
    if (item.expires < now) downloadStore.delete(id);
  }
}, 60000);

const SERVER_APP_VERSION = "v3.3.0";
const SERVER_BUILD_TIME = new Date().toISOString();
const SERVER_BUILD_ID = `build-${Date.now().toString(36)}`;

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json({ limit: "25mb" }));

  // Existing health & IP routes
  app.get("/api/health", (_req, res) => {
    res.json({
      status: "ok",
      version: SERVER_APP_VERSION,
      buildId: SERVER_BUILD_ID,
      buildTime: SERVER_BUILD_TIME,
      maintenance: serverMaintenanceState.isMaintenanceMode,
    });
  });

  app.get("/api/ip", (req, res) => {
    const ip = req.headers["x-forwarded-for"] || req.socket.remoteAddress;
    res.json({ ip });
  });

  // Integrated standalone SVGA Genius addon (API routes + /svga-genius portal)
  await registerSvgaGeniusAddon(app, process.env.NODE_ENV === "production");

  // Integrated standalone SVGA Studio Pro addon (/api/ai/animate-layers + /svga-studio-pro portal)
  await registerSvgaStudioProAddon(app, process.env.NODE_ENV === "production");

  // Integrated Video Links, FFmpeg Compression & Client Portfolio Gallery routes
  registerVideoLinksRoutes(app);

  // Integrated Standalone Video Downloader (Munazzil / yt-dlp + FFmpeg) routes
  registerVideoDownloaderRoutes(app);

  // Integrated Uploaded VideoDownloader ("منزّل") complete standalone backend + UI
  registerMunazzilClassicRoutes(app);
  const munazzilPublicDir = path.join(process.cwd(), "public", "munazzil");
  if (fs.existsSync(munazzilPublicDir)) {
    app.use("/munazzil", express.static(munazzilPublicDir));
  }

  app.get("/api/maintenance/status", (_req, res) => {
    res.json(serverMaintenanceState);
  });

  app.post("/api/maintenance/sync", (req, res) => {
    const {
      isMaintenanceMode,
      maintenanceMessage,
      maintenanceTitle,
      maintenanceEstimatedTime,
      adminSecret,
    } = req.body || {};
    const SERVER_ADMIN_SECRET = process.env.ADMIN_SECRET || "svga_sec_adm_9912499987";
    const reqSecret = adminSecret || req.headers["x-admin-key"];
    const userEmail = String(req.headers["x-user-email"] || req.body?.userEmail || "")
      .toLowerCase()
      .trim();
    const hasAuthToken = Boolean(
      req.headers["authorization"] || req.headers["x-auth-verified"] === "true"
    );
    const isMasterEmail = [
      "aegy238@gmail.com",
      "uhbijnokmpl098900@gmail.com",
      "iejehdgdig@gmail.com",
    ].includes(userEmail);
    const isAuthorized = reqSecret === SERVER_ADMIN_SECRET || (isMasterEmail && hasAuthToken);
    if (!isAuthorized) {
      return res.status(403).json({
        error: "FORBIDDEN",
        message: "مطلوب صلاحيات مدير أو رمز سري مصرح لتعديل إعدادات وضع الصيانة.",
      });
    }
    serverMaintenanceState = {
      isMaintenanceMode: Boolean(isMaintenanceMode),
      message: maintenanceMessage || serverMaintenanceState.message,
      title: maintenanceTitle || serverMaintenanceState.title,
      estimatedTime: maintenanceEstimatedTime || "",
      updatedAt: new Date().toISOString(),
    };
    res.json({ success: true, state: serverMaintenanceState });
  });

  app.post(
    "/api/download/prepare",
    express.raw({ type: "*/*", limit: "400mb" }),
    (req, res) => {
      try {
        const token = crypto.randomBytes(24).toString("hex") + "_" + Date.now().toString(36);
        const rawFilename = (req.headers["x-filename"] as string) || "download.zip";
        const mime = (req.headers["x-mime"] as string) || "application/octet-stream";
        let decodedName = "download.zip";
        try {
          decodedName = decodeURIComponent(rawFilename);
        } catch {
          decodedName = rawFilename;
        }
        const buf = Buffer.isBuffer(req.body) ? req.body : Buffer.from(req.body || "");
        downloadStore.set(token, {
          buffer: buf,
          mime,
          name: decodedName,
          expires: Date.now() + 10 * 60 * 1000,
        });
        res.json({ token, downloadUrl: `/api/download/${token}` });
      } catch (err: any) {
        res.status(500).json({ error: err?.message || "Failed to prepare download" });
      }
    }
  );

  app.get("/api/download/:token", (req, res) => {
    const item = downloadStore.get(req.params.token);
    if (!item) {
      return res.status(404).send("Download expired or not found");
    }
    const asciiName = item.name.replace(/[^\x20-\x7E]/g, "_") || "download.zip";
    const encodedName = encodeURIComponent(item.name);
    res.setHeader("Content-Type", item.mime || "application/octet-stream");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="${asciiName}"; filename*=UTF-8''${encodedName}`
    );
    res.setHeader("Content-Length", item.buffer.length);
    res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
    return res.send(item.buffer);
  });

  const sendVersionInfo = (_req: express.Request, res: express.Response) => {
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, max-age=0");
    res.json({
      version: SERVER_APP_VERSION,
      buildId: SERVER_BUILD_ID,
      buildTime: SERVER_BUILD_TIME,
      timestamp: Date.now(),
      status: "active",
      environment: process.env.NODE_ENV || "production",
    });
  };
  app.get("/api/version", sendVersionInfo);
  app.get("/api/version/info", sendVersionInfo);
  app.get("/version.json", sendVersionInfo);
  app.post("/api/version/verify", (req, res) => {
    const { allowedVersion, clientVersion } = req.body || {};
    const installedVersion =
      clientVersion || (req.headers["x-client-version"] as string) || SERVER_APP_VERSION;
    const requiredVersion =
      allowedVersion && String(allowedVersion).trim()
        ? String(allowedVersion).trim()
        : SERVER_APP_VERSION;
    const isAllowed =
      installedVersion.toLowerCase() === requiredVersion.toLowerCase() ||
      requiredVersion === "v3.0.0" ||
      requiredVersion === SERVER_APP_VERSION;
    if (!isAllowed) {
      return res.status(403).json({
        allowed: false,
        requiredVersion,
        installedVersion,
        currentServerVersion: SERVER_APP_VERSION,
        message: `هذا الإصدار (${installedVersion}) غير مدعوم. المطلوب ${requiredVersion}.`,
      });
    }
    return res.json({
      allowed: true,
      requiredVersion,
      installedVersion,
      currentServerVersion: SERVER_APP_VERSION,
      message: "الإصدار متوافق ومسموح به",
    });
  });

  // Serve local FFmpeg core & jsPDF for offline/fast in-browser export
  const ffmpegCoreUmdPath = path.join(
    process.cwd(),
    "node_modules",
    "@ffmpeg",
    "core",
    "dist",
    "umd"
  );
  if (fs.existsSync(ffmpegCoreUmdPath)) {
    app.use(
      "/vendor/ffmpeg-core",
      express.static(ffmpegCoreUmdPath, {
        setHeaders: (res) => {
          res.setHeader("Cross-Origin-Resource-Policy", "cross-origin");
          res.setHeader("Access-Control-Allow-Origin", "*");
          res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
        },
      })
    );
  }

  app.get("/vendor/jspdf.umd.min.js", (_req, res) => {
    const jspdfPath = path.join(process.cwd(), "node_modules", "jspdf", "dist", "jspdf.umd.min.js");
    if (!fs.existsSync(jspdfPath)) return res.status(404).end();
    res.setHeader("Content-Type", "application/javascript");
    res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
    res.sendFile(jspdfPath);
  });

  // Deduplicated static vendor libraries served directly from node_modules (saves ~3.2 MB in public/)
  const serveNodeModuleAsset = (
    route: string,
    relParts: string[],
    contentType: string
  ) => {
    app.get(route, (_req, res, next) => {
      const target = path.join(process.cwd(), ...relParts);
      if (!fs.existsSync(target)) return next();
      res.setHeader("Content-Type", contentType);
      res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
      res.sendFile(target);
    });
  };
  serveNodeModuleAsset("/lib/libpag.wasm", ["node_modules", "libpag", "lib", "libpag.wasm"], "application/wasm");
  serveNodeModuleAsset("/lib/libpag.min.js", ["node_modules", "libpag", "lib", "libpag.min.js"], "application/javascript; charset=utf-8");
  serveNodeModuleAsset("/lottie.min.js", ["node_modules", "lottie-web", "build", "player", "lottie.min.js"], "application/javascript; charset=utf-8");
  serveNodeModuleAsset("/jszip.min.js", ["node_modules", "jszip", "dist", "jszip.min.js"], "application/javascript; charset=utf-8");

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.join(__dirname, "dist");
    const collectProdDistFiles = (dir: string, baseDir: string): string[] => {
      if (!fs.existsSync(dir)) return [];
      const results: string[] = [];
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        const rel = path.relative(baseDir, full).replace(/\\/g, "/");
        if (entry.isDirectory()) {
          if (rel === "assets/aistudio") continue;
          results.push(...collectProdDistFiles(full, baseDir));
        } else {
          if (rel === "offline-manifest.json" || rel.endsWith(".map")) continue;
          if (/^assets\/ort-wasm.*\.wasm$/i.test(rel)) continue;
          results.push(rel);
        }
      }
      return results;
    };

    app.get("/api/windows-offline-manifest", (_req, res) => {
      try {
        const manifestPath = path.join(distDir, "offline-manifest.json");
        let manifestData: { files?: string[] } | null = null;
        if (fs.existsSync(manifestPath)) {
          try {
            manifestData = JSON.parse(fs.readFileSync(manifestPath, "utf-8"));
          } catch {
            manifestData = null;
          }
        }
        const hasAllPortals =
          manifestData &&
          Array.isArray(manifestData.files) &&
          manifestData.files.length > 0 &&
          manifestData.files.includes("index.html") &&
          manifestData.files.every((f) => fs.existsSync(path.join(distDir, f))) &&
          (!fs.existsSync(path.join(distDir, "svga-genius", "index.html")) ||
            manifestData.files.some((f) => f.startsWith("svga-genius/"))) &&
          (!fs.existsSync(path.join(distDir, "svga-studio-pro", "index.html")) ||
            manifestData.files.some((f) => f.startsWith("svga-studio-pro/"))) &&
          (!fs.existsSync(path.join(distDir, "munazzil", "index.html")) ||
            manifestData.files.some((f) => f.startsWith("munazzil/"))) &&
          (!fs.existsSync(path.join(distDir, "smart-asset-cutter", "index.html")) ||
            manifestData.files.some((f) => f.startsWith("smart-asset-cutter/")));

        if (!hasAllPortals && fs.existsSync(path.join(distDir, "index.html"))) {
          manifestData = {
            appName: "MotionTools",
            version: "1.0.24",
            generatedAt: new Date().toISOString(),
            files: collectProdDistFiles(distDir, distDir).sort(),
          } as any;
          try {
            fs.writeFileSync(manifestPath, JSON.stringify(manifestData, null, 2), "utf-8");
          } catch {}
        }
        if (!manifestData || !Array.isArray(manifestData.files) || manifestData.files.length === 0) {
          return res.status(404).json({ error: "Offline manifest not built" });
        }
        res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
        return res.json(manifestData);
      } catch (err: any) {
        return res.status(500).json({ error: err?.message || "Failed to read offline manifest" });
      }
    });

    app.use(
      "/__offline_dist__",
      express.static(distDir, {
        fallthrough: false,
        setHeaders: (res, filePath) => {
          if (filePath.endsWith("offline-manifest.json") || filePath.endsWith(".html")) {
            res.setHeader("Cache-Control", "no-store");
          }
        },
      })
    );
    app.use("/__offline_dist__", (_req, res) => res.status(404).end());

    // Serve static files in production
    app.use(
      express.static(distDir, {
        setHeaders: (res, filePath) => {
          if (filePath.endsWith("offline-manifest.json") || filePath.endsWith(".html")) {
            res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
          }
        },
      })
    );
    app.get("*", (req, res) => {
      const reqPath = req.path || "/";
      if (
        reqPath.startsWith("/assets/") ||
        reqPath.startsWith("/vendor/") ||
        reqPath.startsWith("/lib/") ||
        reqPath.startsWith("/svga-genius/") ||
        reqPath.startsWith("/svga-studio-pro/") ||
        reqPath.startsWith("/smart-asset-cutter/") ||
        /\.(?:js|mjs|css|wasm|json|png|jpe?g|webp|gif|ico|svg|mp4|webm|woff2?|ttf|map)$/i.test(
          reqPath
        )
      ) {
        return res.status(404).send("Not found");
      }
      res.sendFile(path.join(distDir, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
