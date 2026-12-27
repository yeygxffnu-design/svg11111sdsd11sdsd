# LIBRARIES.md — Ahmed SVGA Motion Agent Technical Stack & Open-Source Audit

This document records the verified open-source libraries, official SVGA reference repositories, licenses, compatibility analysis, and real integration architecture used to build **Ahmed SVGA Motion Agent**.

---

## 1. Official SVGA Ecosystem Reference Repositories

| Repository | GitHub URL | Language | License | Status & Relevance |
| :--- | :--- | :--- | :--- | :--- |
| **SVGAPlayer-Web-Lite** | https://github.com/svga/SVGAPlayer-Web-Lite | TypeScript / JavaScript | Apache-2.0 | Official lightweight Web SVGA 2.0 runtime & Protobuf schema (`svga.proto`). Installed in this project as `svga.lite` (`^1.6.1`) and used as schema reference for `MovieEntity`, `SpriteEntity`, `FrameEntity`, `Transform`, `Layout`, `ShapeEntity`, and `AudioEntity`. |
| **SVGAPlayer-Android** | https://github.com/svga/SVGAPlayer-Android | Kotlin / Java | Apache-2.0 | Official Android SVGA 1.x/2.0 player reference. Confirms strict compliance requirements for SVGA 2.0 binary output (zlib-deflated `MovieEntity` protobuf, positive `viewBoxWidth`/`viewBoxHeight`, normalized affine `Transform` `[a, b, c, d, tx, ty]`, and valid PNG/WebP byte blobs in `images` map). |
| **SVGAPlayer-iOS** | https://github.com/svga/SVGAPlayer-iOS | Objective-C / Swift | Apache-2.0 | Official iOS SVGA 1.x/2.0 player reference. Confirms `clipPath` SVG syntax, `matteKey` compositing, and `alpha` range `[0..1]` requirements for cross-platform mobile playback. |

---

## 2. Core Installed Open-Source Libraries (Production Dependencies)

### 2.1 `protobufjs` (`^8.8.1`)
- **GitHub**: https://github.com/protobufjs/protobuf.js
- **Language**: JavaScript / TypeScript
- **License**: BSD-3-Clause
- **Status**: Actively maintained industry-standard Protocol Buffers runtime for JS/Node.
- **Role in Ahmed SVGA Motion Agent**: Parses SVGA 2.0 `com.opensource.svga.MovieEntity` definitions (`src/svga-proto.ts`) to decode and losslessly re-encode `MovieParams`, `images`, `sprites`, `frames`, `shapes`, `matteKey`, and `audios`.
- **Install**: `npm install protobufjs`

### 2.2 `pako` (`^3.0.3`)
- **GitHub**: https://github.com/nodeca/pako
- **Language**: JavaScript
- **License**: MIT AND Zlib
- **Status**: Mature, battle-tested pure-JS zlib port running identically in browser and Node.js.
- **Role in Ahmed SVGA Motion Agent**: Inflates (`pako.inflate`) SVGA 2.0 zlib streams (`0x78 0x9C / 0x01 / 0x5E / 0xDA`) and re-deflates (`pako.deflate`) edited `MovieEntity` protobuf payloads into valid `.svga` binaries.
- **Install**: `npm install pako`

### 2.3 `jszip` (`^3.10.2`)
- **GitHub**: https://github.com/Stuk/jszip
- **Language**: JavaScript / TypeScript
- **License**: MIT OR GPL-3.0-or-later
- **Status**: Widely adopted ZIP archive reader/writer for browser and Node.js.
- **Role in Ahmed SVGA Motion Agent**: Reads legacy **SVGA 1.x** archives (`PK\x03\x04` signature containing `movie.spec` JSON + embedded PNG assets) and normalizes them into the unified lossless `SvgaMotionDocument` representation so SVGA 1.x files can be redesigned and exported cleanly as SVGA 2.0.
- **Install**: `npm install jszip`

### 2.4 `upng-js` (`^2.1.0`)
- **GitHub**: https://github.com/photopea/UPNG.js
- **Language**: JavaScript
- **License**: MIT
- **Status**: Fast, zero-dependency PNG encoder/decoder created by Photopea; supports RGBA alpha channels and works in both Browser and Node.js (enabling headless `node:test` verification).
- **Role in Ahmed SVGA Motion Agent**: Decodes embedded SVGA PNG layers into raw RGBA buffers for pixel-accurate alpha-preserving color/material transfer, alpha channel inspection, center-hole occupancy analysis, background removal, and crisp PNG re-encoding.
- **Install**: `npm install upng-js`

### 2.5 `svga.lite` (`^1.6.1`)
- **GitHub**: https://github.com/svga/SVGAPlayer-Web-Lite
- **Language**: TypeScript
- **License**: Apache-2.0
- **Role in Ahmed SVGA Motion Agent**: Official SVGA 2.0 Web Lite package retained in project dependencies for compatibility verification alongside our custom lossless Canvas 2D renderer (`MotionAgentPreviewStage`) which adds synchronized Original-vs-Draft frame locking, speed control (`0.25x–2x`), and live per-part bounding-box highlighting (`Locate part`).
- **Install**: `npm install svga.lite`

### 2.6 `svg-pathdata` (`^9.0.0`)
- **GitHub**: https://github.com/nfroidure/svg-pathdata
- **Language**: TypeScript
- **License**: MIT
- **Role in Ahmed SVGA Motion Agent**: Parses SVG `clipPath` and vector shape paths when analyzing bounds and preserving masks inside SVGA frames.
- **Install**: `npm install svg-pathdata`

### 2.7 `lucide-react` (`^0.546.0`)
- **GitHub**: https://github.com/lucide-icons/lucide
- **Language**: TypeScript / React
- **License**: ISC
- **Role in Ahmed SVGA Motion Agent**: Crisp, uniform vector studio iconography across playback controls, part inspector, asset library, and billing drawer.
- **Install**: `npm install lucide-react`

---

## 3. AI Planning & Visual Asset Generation Architecture (Free/Open-Source Transparency)

### 3.1 `@google/genai` (`^2.32.0` installed) — Server-Side Planning
- **GitHub**: https://github.com/googleapis/js-genai
- **Language**: TypeScript
- **License**: Apache-2.0
- **Model Used**: `gemini-4-hydrogen` (Free-tier Gemini text/structured-JSON model — requires NO paid billing upgrade).
- **Integration**: Runs strictly **server-side** in `server.ts` (`POST /api/motion-agent/plan` and `POST /api/motion-agent/adjust-plan`) using `process.env.GEMINI_API_KEY`. Analyzes the user's Arabic or English redesign brief plus the SVGA's real parsed parts manifest, producing structured bilingual Remake Plans (`Colors`, `Style`, `Shapes`, `Layers`, `Motion`, `Preservation`, `Checks`) and per-part redesign directives (`partDirectives`).

### 3.2 Open-Source Local Transparent PNG Synthesis, Recolor & Background Removal Engine
- **Why this choice was made (Requirement 19)**: External diffusion/raster image APIs (such as paid image-generation models or paid Remove.bg APIs) require paid API billing keys. Rather than silently failing or forcing paid subscriptions, **Ahmed SVGA Motion Agent** implements a zero-cost, open-source, deterministic + Gemini-directed **Multi-Candidate Asset Engine** (`src/utils/motionAgentAssetEngine.ts`) built on HTML5 Canvas 2D + `upng-js`:
  1. **Alpha-Preserving Material & Palette Transfer**: Remaps every original part's luminance, metallic sheen, and chromatic balance into the Gemini-planned palette (e.g., emerald/silver → volcanic basalt + molten copper + ember highlights) while keeping 100% of original transparent pixels (`alpha === 0`) crisp.
  2. **Category-Aware Procedural Part Synthesis**: Generates tailored transparent PNG replacement candidates (`New part`, `Candidate 2`, `Candidate 3`) for detected part categories (`Wings`, `Crowns`, `Frames`, `Rings`, `Flames`, `Sparks`, `Crystals`, `Decorations`, `Backgrounds`) sized to each part's exact aspect ratio and honoring `keepCenterClear`.
  3. **Local Flood-Fill + Soft-Feather Background Remover**: Allows users to upload any custom PNG/JPG in the `Upload PNG` tab and strip solid/near-solid backgrounds locally into clean transparent PNGs with zero external API cost.
  4. **Optional Future Extension**: Because the asset pipeline accepts standard RGBA `Uint8Array` PNG buffers per `imageKey`, an optional paid raster image-generation model (e.g., `gemini-3.1-flash-lite-image`) can be plugged into the same candidate slot at any time if a paid Gemini API key is activated.

---

## 4. Compatibility Matrix

| Component | Browser (Web / Electron) | Node.js Unit Tests (`node:test`) | SVGA 1.x | SVGA 2.0 |
| :--- | :---: | :---: | :---: | :---: |
| Magic-byte validation & parser (`motionAgentSvgaEngine.ts`) | Yes | Yes | Yes (ZIP + `movie.spec`) | Yes (zlib / raw Protobuf) |
| Affine transform composer (`Offset`, `Scale`, `Angle`) | Yes | Yes | Converted cleanly | Lossless |
| Shared-asset instance splitter (`Detach Instance`) | Yes | Yes | Yes | Yes |
| SVGA 2.0 binary re-encoder & integrity verifier | Yes | Yes | Upgrades to SVGA 2.0 | Lossless SVGA 2.0 |
| Alpha-preserving PNG recolorer (`upng-js`) | Yes | Yes | Yes | Yes |
| Procedural Canvas candidate generator & live player | Yes | Fallback PNG bytes | Yes | Yes |
| Server-side Gemini 4 Hydrogen planner (`server.ts`) | via `/api/motion-agent/*` | N/A (server) | Yes | Yes |
