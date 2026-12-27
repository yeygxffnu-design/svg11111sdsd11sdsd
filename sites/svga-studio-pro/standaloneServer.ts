import type { Express } from 'express';
import express from 'express';
import { createServer as createViteServer } from 'vite';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..', '..');

interface IncomingLayerPayload {
  id: string;
  name: string;
  x: number;
  y: number;
  width: number;
  height: number;
  thumbnailBase64?: string;
  mimeType?: string;
}

const AI_CHOREOGRAPHY_THEMES: Array<{
  name: string;
  palette: string;
  sweepShape: string;
  particleStyle: string;
  sequenceHint: string;
  motionVibe: string;
}> = [
  {
    name: 'Royal Golden Gleam',
    palette: 'warm royal gold (#ffd86b, #fff6d6)',
    sweepShape: 'arc',
    particleStyle: 'sparkle emit gold (#ffe8a3)',
    sequenceHint: 'star1',
    motionVibe: 'elegant breathing scale + smooth golden arc sweep + subtle sway',
  },
  {
    name: 'Inferno Flame Surge',
    palette: 'molten fire orange & crimson (#ff6a00, #ffcc33)',
    sweepShape: 'line',
    particleStyle: 'flame embers (#ff7b1c, dot/sparkle)',
    sequenceHint: 'fire1',
    motionVibe: 'energetic pulsing flame glow + crisp diagonal fire sweep + lively wing/sway',
  },
  {
    name: 'Thunder Electric Pulse',
    palette: 'electric cyan & neon violet (#38bdf8, #a855f7)',
    sweepShape: 'line',
    particleStyle: 'electric star/sparkle wave (#67e8f9)',
    sequenceHint: 'lightning1',
    motionVibe: 'crisp fast metallic line sweep + electric ray glow + vivid dynamic flicker',
  },
  {
    name: 'Celestial Starlight Halo',
    palette: 'diamond white & silver blue (#e0f2fe, #ffffff)',
    sweepShape: 'circle',
    particleStyle: 'twinkle stars (#ffffff)',
    sequenceHint: 'star1',
    motionVibe: 'radiant circular ripple sweep + starry halo glow + gentle serene sway',
  },
  {
    name: 'Imperial Emerald Jewel',
    palette: 'vivid emerald jade & champagne (#34d399, #fde68a)',
    sweepShape: 'arc',
    particleStyle: 'emit sparkle (#6ee7b7)',
    sequenceHint: 'burst_white_6f',
    motionVibe: 'glittering sparkleGrain arc sweep + lush jade outer glow + soft pulse',
  },
  {
    name: 'Phoenix Solar Flare',
    palette: 'solar amber & crimson gold (#fb923c, #fde047)',
    sweepShape: 'vortex',
    particleStyle: 'vortex sparkle (#fbbf24)',
    sequenceHint: 'firework1',
    motionVibe: 'organic relaxed wing flap (wingEnabled=true on wings/side pieces) + vortex sweep',
  },
  {
    name: 'Arctic Crystal Frost',
    palette: 'glacier cyan & ice white (#7dd3fc, #f0f9ff)',
    sweepShape: 'arc',
    particleStyle: 'fall snowflake (#bae6fd)',
    sequenceHint: 'blue_water_16f',
    motionVibe: 'cool shimmering ice sweep + crystalline halo + gentle breeze sway',
  },
  {
    name: 'Rose Gold Glamour',
    palette: 'rose pink & pearl gold (#f472b6, #fce7f3)',
    sweepShape: 'line',
    particleStyle: 'emit heart/sparkle (#f9a8d4)',
    sequenceHint: 'star1',
    motionVibe: 'silky diagonal sparkleGrain sweep + romantic pink glow + soft breathing pulse',
  },
  {
    name: 'Cosmic Nebula Swirl',
    palette: 'nebula violet & magenta (#c084fc, #f0abfc)',
    sweepShape: 'vortex',
    particleStyle: 'vortex star (#d8b4fe)',
    sequenceHint: 'burst_white_6f',
    motionVibe: 'hypnotic vortex sweep + mystical glowing rays + subtle rhythmic sway',
  },
  {
    name: 'Crimson Dragon Prestige',
    palette: 'imperial ruby red & bright gold (#ef4444, #fbbf24)',
    sweepShape: 'circle',
    particleStyle: 'flame sparkle (#facc15)',
    sequenceHint: 'fire1',
    motionVibe: 'bold pulsing energy ring sweep + fierce ruby-gold glow + relaxed wing flap on wings',
  },
];

const AI_ANIMATION_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    themeSummary: {
      type: Type.STRING,
      description: 'Very short 1-sentence summary.',
    },
    layerPlans: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          layerId: { type: Type.STRING },
          recognizedAs: { type: Type.STRING },
          basic: {
            type: Type.OBJECT,
            properties: {
              floatEnabled: { type: Type.BOOLEAN },
              swayEnabled: { type: Type.BOOLEAN },
              swaySpeed: { type: Type.NUMBER },
              swayAmplitude: { type: Type.NUMBER },
              scaleEnabled: { type: Type.BOOLEAN },
              scaleSpeed: { type: Type.NUMBER },
              scaleAmplitude: { type: Type.NUMBER },
              rotateEnabled: { type: Type.BOOLEAN },
              rotateSpeed: { type: Type.NUMBER },
              rotateDirection: { type: Type.INTEGER },
              wingEnabled: { type: Type.BOOLEAN },
              wingSpeed: { type: Type.NUMBER },
              wingAmplitude: { type: Type.NUMBER },
              wingSoftness: { type: Type.NUMBER },
            },
            required: ['floatEnabled', 'swayEnabled', 'scaleEnabled', 'rotateEnabled', 'wingEnabled'],
          },
          sweep: {
            type: Type.OBJECT,
            properties: {
              enabled: { type: Type.BOOLEAN },
              clipped: { type: Type.BOOLEAN },
              shape: { type: Type.STRING, description: 'line | arc | circle | vortex' },
              color: { type: Type.STRING },
              speed: { type: Type.NUMBER },
              width: { type: Type.NUMBER },
              angle: { type: Type.NUMBER },
              feather: { type: Type.NUMBER },
              brighten: { type: Type.BOOLEAN },
              sparkleGrain: { type: Type.BOOLEAN },
            },
            required: ['enabled', 'shape', 'color'],
          },
          glow: {
            type: Type.OBJECT,
            properties: {
              enabled: { type: Type.BOOLEAN },
              primaryColor: { type: Type.STRING },
              intensity: { type: Type.NUMBER },
              rayCount: { type: Type.INTEGER },
              rayLength: { type: Type.NUMBER },
              dynamicFlicker: { type: Type.BOOLEAN },
            },
            required: ['enabled', 'primaryColor'],
          },
          displacement: {
            type: Type.OBJECT,
            properties: {
              enabled: { type: Type.BOOLEAN },
              waveType: { type: Type.STRING },
              amplitude: { type: Type.NUMBER },
              frequency: { type: Type.NUMBER },
              speed: { type: Type.NUMBER },
            },
            required: ['enabled'],
          },
        },
        required: ['layerId', 'recognizedAs', 'basic', 'sweep', 'glow', 'displacement'],
      },
    },
    particles: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          name: { type: Type.STRING },
          sourceLayerId: { type: Type.STRING },
          mode: { type: Type.STRING, description: 'fall | emit | flame | wave | vortex | twinkle' },
          shape: { type: Type.STRING, description: 'sparkle | star | dot | snowflake | bubble | heart' },
          color: { type: Type.STRING },
          count: { type: Type.INTEGER },
          size: { type: Type.NUMBER },
          speed: { type: Type.NUMBER },
          guidePath: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                x: { type: Type.NUMBER },
                y: { type: Type.NUMBER },
              },
              required: ['x', 'y'],
            },
          },
        },
        required: ['name', 'mode', 'shape', 'color', 'count'],
      },
    },
    tyndallLight: {
      type: Type.OBJECT,
      properties: {
        enabled: { type: Type.BOOLEAN },
        originX: { type: Type.NUMBER },
        originY: { type: Type.NUMBER },
        rayCount: { type: Type.INTEGER },
        length: { type: Type.NUMBER },
        direction: { type: Type.NUMBER },
        spreadAngle: { type: Type.NUMBER },
        intensity: { type: Type.NUMBER },
        nearColor: { type: Type.STRING },
        farColor: { type: Type.STRING },
      },
      required: ['enabled'],
    },
    sequences: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          presetId: { type: Type.STRING },
          x: { type: Type.NUMBER },
          y: { type: Type.NUMBER },
          size: { type: Type.NUMBER },
          rotation: { type: Type.NUMBER },
          opacity: { type: Type.NUMBER },
        },
        required: ['presetId', 'x', 'y', 'size'],
      },
    },
  },
  required: ['themeSummary', 'layerPlans', 'particles', 'tyndallLight', 'sequences'],
};

function getGeminiClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error('GEMINI_API_KEY is not configured in the server environment.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

/**
 * Registers the isolated SVGA Studio Pro addon on the main Express server:
 * - Backend route `POST /api/ai/animate-layers`
 * - Redirect `/svga-studio-pro` -> `/svga-studio-pro/`
 * - Dev Vite middleware at `/svga-studio-pro/` or Prod static serving from `dist/svga-studio-pro/`
 */
export async function registerSvgaStudioProAddon(app: Express, isProduction: boolean): Promise<void> {
  app.post('/api/ai/animate-layers', async (req, res) => {
    try {
      const {
        canvasWidth = 420,
        canvasHeight = 420,
        locale = 'ar',
        variationIndex = 0,
        variationSeed = Math.floor(Math.random() * 1_000_000) + 1,
        layers = [],
      } = req.body as {
        canvasWidth?: number;
        canvasHeight?: number;
        locale?: string;
        variationIndex?: number;
        variationSeed?: number;
        layers?: IncomingLayerPayload[];
      };

      if (!Array.isArray(layers) || layers.length === 0) {
        return res.status(400).json({ error: 'No image layers provided for AI analysis.' });
      }

      const ai = getGeminiClient();
      const safeVarIdx = Math.abs(Math.floor(Number(variationIndex) || 0));
      const safeSeed = Math.max(1, Math.floor(Number(variationSeed) || 1));
      const theme = AI_CHOREOGRAPHY_THEMES[safeVarIdx % AI_CHOREOGRAPHY_THEMES.length];
      const langText = locale === 'ar' ? 'Arabic' : locale === 'en' ? 'English' : 'Chinese';

      const parts: Array<
        | { text: string }
        | { inlineData: { mimeType: string; data: string } }
      > = [
        {
          text: `Fast SVGA motion choreographer (${canvasWidth}x${canvasHeight}). Write themeSummary & recognizedAs in concise ${langText}.
STYLE DIRECTIVE FOR THIS RUN (#${safeVarIdx + 1} — "${theme.name}", seed ${safeSeed}):
- Palette: ${theme.palette}
- Primary sweep shape: ${theme.sweepShape} (always clipped=true, speed 0.8-1.6, angle varied)
- Particles: ${theme.particleStyle} (1-2 layers, 3-4 guidePath points inside 0..${canvasWidth})
- Sequence accent: 1-2 from [star1, lightning1, firework1, burst_white_6f, fire1, blue_water_16f, smoke1] favoring ${theme.sequenceHint}
- Motion vibe: ${theme.motionVibe}
STRICT RULES:
1) NEVER move/translate pieces: floatEnabled MUST be false for EVERY layer!
2) Portraits/faces/avatars: keep completely still (all motion & effects false).
3) Wings/feathers/ears: use wingEnabled=true (wingAmplitude 6-12, wingSoftness 55-80) OR gentle swayEnabled=true.
4) Badges/frames/VIP/text/metal/gems: in-place clipped sweep (${theme.sweepShape}) + matching glow + optional subtle scale (0.02-0.05).
5) Enable Tyndall light from brightest focal gem/ornament using theme colors.
Layers (top to bottom):`,
        },
      ];

      for (const layer of layers.slice(0, 12)) {
        parts.push({
          text: `ID:"${layer.id}" Name:"${layer.name}" Pos:(${Math.round(layer.x)},${Math.round(layer.y)}) Size:${Math.round(layer.width)}x${Math.round(layer.height)}`,
        });
        if (layer.thumbnailBase64) {
          parts.push({
            inlineData: {
              mimeType: layer.mimeType || 'image/png',
              data: layer.thumbnailBase64,
            },
          });
        }
      }

      const modelCandidates: Array<{ model: string; thinkingLevel: ThinkingLevel }> = [
        { model: 'gemini-3.1-flash-lite', thinkingLevel: ThinkingLevel.MINIMAL },
        { model: 'gemini-4-hydrogen', thinkingLevel: ThinkingLevel.LOW },
      ];

      let rawText = '';
      let lastErr: unknown = null;
      for (const candidate of modelCandidates) {
        try {
          const response = await ai.models.generateContent({
            model: candidate.model,
            contents: { parts },
            config: {
              responseMimeType: 'application/json',
              responseSchema: AI_ANIMATION_RESPONSE_SCHEMA,
              seed: safeSeed,
              thinkingConfig: { thinkingLevel: candidate.thinkingLevel },
            },
          });
          rawText = (response.text ?? '').trim();
          if (rawText) break;
        } catch (err: unknown) {
          lastErr = err;
          const errMsg = err instanceof Error ? err.message : String(err);
          const isTransient =
            errMsg.includes('503') ||
            errMsg.includes('UNAVAILABLE') ||
            errMsg.includes('429') ||
            errMsg.includes('high demand') ||
            errMsg.includes('404') ||
            errMsg.includes('NOT_FOUND');
          if (!isTransient) {
            throw err;
          }
        }
      }

      if (!rawText) {
        if (lastErr) throw lastErr;
        return res.status(502).json({ error: 'Gemini returned an empty response.' });
      }

      const plan = JSON.parse(rawText);
      return res.json({ plan, themeName: theme.name, variationIndex: safeVarIdx });
    } catch (err: unknown) {
      const rawMessage = err instanceof Error ? err.message : 'Failed to generate AI animation plan.';
      let friendlyMessage = rawMessage;
      try {
        const parsed = JSON.parse(rawMessage) as { error?: { message?: string } };
        if (parsed?.error?.message) {
          friendlyMessage = parsed.error.message;
        }
      } catch {
        // Keep rawMessage when not JSON
      }
      const status =
        rawMessage.includes('API_KEY') || rawMessage.includes('PERMISSION_DENIED')
          ? 403
          : rawMessage.includes('503') || rawMessage.includes('UNAVAILABLE')
          ? 503
          : 500;
      return res.status(status).json({ error: friendlyMessage });
    }
  });

  function sanitizeSvgMarkupServer(raw: string): string {
    if (!raw || typeof raw !== 'string') return '';
    let svg = raw.trim();
    if (!/<svg[\s>]/i.test(svg)) return '';
    if (svg.length > 120_000) {
      svg = svg.slice(0, 120_000);
    }
    svg = svg
      .replace(/<script[\s\S]*?<\/script>/gi, '')
      .replace(/<script[^>]*\/>/gi, '')
      .replace(/<foreignObject[\s\S]*?<\/foreignObject>/gi, '')
      .replace(/<iframe[\s\S]*?<\/iframe>/gi, '')
      .replace(/<object[\s\S]*?<\/object>/gi, '')
      .replace(/<embed[^>]*>/gi, '')
      .replace(/\s+on[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
      .replace(/(?:href|xlink:href)\s*=\s*(?:"\s*javascript:[^"]*"|'\s*javascript:[^']*')/gi, '')
      .replace(/(?:href|xlink:href)\s*=\s*(?:"\s*data:text\/html[^"]*"|'\s*data:text\/html[^']*')/gi, '');
    return svg;
  }

  const AI_EFFECTS_ASSISTANT_SCHEMA = {
    type: 'object',
    properties: {
      summary: {
        type: 'string',
        description: 'Short clear summary of all planned effects in the requested language.',
      },
      palette: {
        type: 'object',
        properties: {
          primary: { type: 'string' },
          secondary: { type: 'string' },
          accent: { type: 'string' },
        },
        required: ['primary', 'secondary', 'accent'],
      },
      items: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            kind: {
              type: 'string',
              description:
                'wings_pair | sequence | particle | lightning | flame_path | light | custom_svg',
            },
            label: { type: 'string' },
            category: {
              type: 'string',
              description:
                'fire | lightning | magic | sparkle | fireworks | water | smoke | hearts | royal | cosmic | neon | petals | mythic',
            },
            query: {
              type: 'string',
              description: 'English/Arabic keyword query to match the best library preset.',
            },
            placement: {
              type: 'string',
              description: 'top | bottom | left | right | around | center | behind | front',
            },
            layerOrder: {
              type: 'string',
              description: 'front | back',
            },
            targetLayerId: { type: 'string' },
            sizeRatio: {
              type: 'number',
              description: 'Relative size vs target or canvas (0.15 to 1.35).',
            },
            offsetXRatio: {
              type: 'number',
              description: 'Normalized horizontal shift (-0.5 to 0.5).',
            },
            offsetYRatio: {
              type: 'number',
              description: 'Normalized vertical shift (-0.5 to 0.5).',
            },
            opacity: {
              type: 'number',
              description: '0.15 to 1.0',
            },
            speed: {
              type: 'number',
              description: '0.4 to 2.5 cycles multiplier',
            },
            rotation: {
              type: 'number',
              description: 'Degrees -180 to 180',
            },
            reverse: { type: 'boolean' },
            primaryColor: { type: 'string' },
            secondaryColor: { type: 'string' },
            accentColor: { type: 'string' },
            particleMode: {
              type: 'string',
              description: 'fall | emit | flame | wave | vortex | twinkle',
            },
            particleShape: {
              type: 'string',
              description: 'star | sparkle | dot | bubble | heart | snowflake',
            },
            particleCount: { type: 'integer' },
            customSvg: {
              type: 'string',
              description:
                'Optional complete standalone transparent animated SVG (viewBox="0 0 200 200", xmlns="http://www.w3.org/2000/svg") with SMIL <animate>/<animateTransform> or CSS @keyframes. NO <script> tags, NO event handlers.',
            },
          },
          required: [
            'kind',
            'label',
            'category',
            'placement',
            'layerOrder',
            'sizeRatio',
            'opacity',
            'speed',
            'primaryColor',
            'secondaryColor',
          ],
        },
      },
    },
    required: ['summary', 'palette', 'items'],
  };

  app.post('/api/ai/effects-assistant', async (req, res) => {
    try {
      const body = req.body as {
        prompt?: string;
        locale?: string;
        canvasWidth?: number;
        canvasHeight?: number;
        durationSec?: number;
        targetLayerId?: string | null;
        canvasSnapshotBase64?: string;
        canvasSnapshotMime?: string;
        customSvgHint?: string;
        layers?: Array<{
          id: string;
          name: string;
          type: string;
          x: number;
          y: number;
          width: number;
          height: number;
        }>;
      };

      const prompt = typeof body.prompt === 'string' ? body.prompt.trim().slice(0, 1500) : '';
      if (!prompt) {
        return res.status(400).json({ error: 'Please write an effect request first.' });
      }

      const ai = getGeminiClient();
      const canvasWidth = Math.max(64, Math.min(2048, Number(body.canvasWidth) || 420));
      const canvasHeight = Math.max(64, Math.min(2048, Number(body.canvasHeight) || 420));
      const durationSec = Math.max(0.5, Math.min(30, Number(body.durationSec) || 3));
      const locale = body.locale === 'en' ? 'en' : body.locale === 'zh' ? 'zh' : 'ar';
      const langText = locale === 'ar' ? 'Arabic' : locale === 'en' ? 'English' : 'Chinese';

      const layersList = Array.isArray(body.layers) ? body.layers.slice(0, 20) : [];
      const layersSummary = layersList
        .map(
          (l) =>
            `- id="${String(l.id).slice(0, 80)}" name="${String(l.name).slice(0, 60)}" type=${String(
              l.type
            ).slice(0, 20)} pos=(${Math.round(Number(l.x) || 0)},${Math.round(
              Number(l.y) || 0
            )}) size=${Math.round(Number(l.width) || 0)}x${Math.round(Number(l.height) || 0)}`
        )
        .join('\n');

      const safeTargetId =
        typeof body.targetLayerId === 'string' && body.targetLayerId.trim()
          ? body.targetLayerId.trim().slice(0, 80)
          : '';
      const hasSvgHint = typeof body.customSvgHint === 'string' && body.customSvgHint.trim().length > 0;

      const instruction = `You are a senior motion graphics & SVGA VFX director inside an interactive animation editor (${canvasWidth}x${canvasHeight}px, duration ${durationSec}s, seamless loop).
Parse the user's Arabic or English request into independent animated effect layers (NEVER static images!).
Respond strictly in valid JSON matching the schema. Write "summary" and each item "label" in concise ${langText}.
Rules:
1) Split multi-part requests into separate independent items (up to 6 items). Example: "golden wings on sides + fire below + stars around" => 3 distinct items: wings_pair (placement="around", layerOrder="back"), sequence or flame_path (placement="bottom", category="fire"), particle (placement="around", particleShape="star", particleMode="twinkle").
2) Wings MUST always use kind="wings_pair" (creates mirrored left+right flapping wings behind the frame).
3) Fire/flame below a frame MUST use placement="bottom" and layerOrder="back" or subtle bottom "front" so the main portrait/center stays unobstructed!
4) Lightning around an element MUST use kind="lightning" with placement="around".
5) Smoke matching the design MUST use category="smoke", placement="behind", layerOrder="back", and palette colors harmonized with the attached image snapshot (if provided).
6) Twinkling stars/sparkles/hearts/snowflakes around the frame work best with kind="particle" (or "sequence" if explosive/burst).
7) When the user asks for a unique custom vector motif not covered by fire/wings/stars/lightning/smoke/magic/water/hearts/petals, OR explicitly asks to generate SVG animation, use kind="custom_svg" and output a clean transparent animated SVG in "customSvg" with viewBox="0 0 200 200" using SMIL (<animate>, <animateTransform>, <animateMotion>) with repeatCount="indefinite" and dur="${durationSec}s". NEVER include <script>, <foreignObject>, external URLs, or event handler attributes.
8) Preserve existing layers and anchor carefully around targetLayerId="${safeTargetId || 'canvas'}".
9) Always pick rich hex colors (#RRGGBB) harmonized with the attached design snapshot.`;

      const textPrompt = `User request: "${prompt}"
${hasSvgHint ? `User supplied an SVG/path hint (${body.customSvgHint!.slice(0, 1200)})` : ''}
Current project layers:
${layersSummary || '(empty canvas)'}`;

      const inputBlocks: Array<
        { type: 'image'; mime_type: string; data: string } | { type: 'text'; text: string }
      > = [];

      if (
        typeof body.canvasSnapshotBase64 === 'string' &&
        body.canvasSnapshotBase64.length > 32 &&
        body.canvasSnapshotBase64.length < 2_500_000
      ) {
        const mime =
          body.canvasSnapshotMime === 'image/jpeg' || body.canvasSnapshotMime === 'image/webp'
            ? body.canvasSnapshotMime
            : 'image/png';
        inputBlocks.push({
          type: 'image',
          mime_type: mime,
          data: body.canvasSnapshotBase64,
        });
      }
      inputBlocks.push({ type: 'text', text: textPrompt });

      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        input: inputBlocks,
        system_instruction: instruction,
        generation_config: { thinking_level: 'low' },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: AI_EFFECTS_ASSISTANT_SCHEMA,
        },
        store: false,
      });

      const rawText = (interaction.output_text ?? '').trim();
      if (!rawText) {
        return res.status(502).json({ error: 'Gemini returned an empty response.' });
      }

      const parsed = JSON.parse(rawText) as {
        summary?: string;
        palette?: { primary?: string; secondary?: string; accent?: string };
        items?: Array<Record<string, unknown>>;
      };

      const sanitizedItems = (Array.isArray(parsed.items) ? parsed.items : [])
        .slice(0, 6)
        .map((item) => {
          const copy: Record<string, unknown> = { ...item };
          if (typeof copy.customSvg === 'string') {
            copy.customSvg = sanitizeSvgMarkupServer(copy.customSvg);
          }
          return copy;
        });

      return res.json({
        summary: typeof parsed.summary === 'string' ? parsed.summary : '',
        palette: parsed.palette ?? {
          primary: '#fbbf24',
          secondary: '#f97316',
          accent: '#fef08a',
        },
        items: sanitizedItems,
      });
    } catch (err: unknown) {
      const rawMessage = err instanceof Error ? err.message : 'Failed to plan AI effects.';
      const status =
        rawMessage.includes('API_KEY') || rawMessage.includes('PERMISSION_DENIED')
          ? 403
          : rawMessage.includes('RESOURCE_EXHAUSTED') || rawMessage.includes('429')
          ? 429
          : rawMessage.includes('503') || rawMessage.includes('UNAVAILABLE')
          ? 503
          : 500;
      return res.status(status).json({ error: rawMessage });
    }
  });

  app.use((req, res, next) => {
    const cleanUrl = (req.originalUrl || '').split('?')[0];
    if (cleanUrl === '/svga-studio-pro') {
      const qs = req.originalUrl.includes('?') ? req.originalUrl.slice(req.originalUrl.indexOf('?')) : '';
      return res.redirect(302, `/svga-studio-pro/${qs}`);
    }
    next();
  });

  // Reuse root shared icon if requested under /svga-studio-pro/icon.svg
  const sharedBaseDir = isProduction
    ? path.join(ROOT_DIR, 'dist')
    : path.join(ROOT_DIR, 'public');
  app.use('/svga-studio-pro', (req, res, next) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') return next();
    if (req.path === '/icon.svg') {
      const iconFile = path.join(sharedBaseDir, 'icon.svg');
      if (fs.existsSync(iconFile)) {
        return res.sendFile(iconFile);
      }
    }
    next();
  });

  if (isProduction) {
    const prodDir = path.join(ROOT_DIR, 'dist', 'svga-studio-pro');
    if (fs.existsSync(prodDir)) {
      app.use('/svga-studio-pro', express.static(prodDir));
      app.get('/svga-studio-pro/*', (req, res) => {
        if (
          req.path.includes('/assets/') ||
          /\.(?:js|mjs|css|wasm|json|png|jpe?g|webp|gif|ico|svg|mp4|webm|woff2?|ttf|map)$/i.test(
            req.path
          )
        ) {
          return res.status(404).send('Not found');
        }
        res.sendFile(path.join(prodDir, 'index.html'));
      });
    }
    return;
  }

  const studioProVite = await createViteServer({
    configFile: path.join(__dirname, 'vite.config.ts'),
    base: '/svga-studio-pro/',
    server: {
      middlewareMode: true,
      hmr: false,
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
    appType: 'spa',
  });

  app.use((req, res, next) => {
    if (req.path === '/svga-studio-pro/' || req.path.startsWith('/svga-studio-pro/')) {
      return studioProVite.middlewares(req, res, next);
    }
    next();
  });
}
