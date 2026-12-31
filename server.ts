import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import {
  buildTourismGrounding,
  validateActiveLocation,
  type ChatHistoryTurn,
} from './server/copilotGrounding.ts';
import {
  fetchSearchTrendsForLocation,
  fetchSearchTrendsForDestination,
  getTrendsProviderName,
  isLiveTrendsConfigured,
} from './server/trendsProvider.ts';
import {
  getIndiaStatesPayload,
  queryIndiaDestinations,
  discoverLiveDestinationsForState,
} from './server/indiaDataService.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 3000;
const DEFAULT_COPILOT_MODEL = 'gemini-3.1-flash-lite';
const rawConfiguredModel = process.env.GEMINI_MODEL?.trim() || '';
const COPILOT_MODEL = /^gemini-[a-z0-9.-]+$/i.test(rawConfiguredModel)
  ? rawConfiguredModel
  : DEFAULT_COPILOT_MODEL;
const REQUEST_TIMEOUT_MS = 20_000;
const MAX_PROMPT_LENGTH = 2000;
const MAX_HISTORY_TURNS = 16;
const MAX_HISTORY_ITEM_LENGTH = 3000;

app.set('trust proxy', 1);
app.use(express.json({ limit: '100kb' }));

// Initialize Google GenAI exclusively on the server
const apiKey = process.env.GEMINI_API_KEY?.trim();
const aiClient: GoogleGenAI | null = apiKey
  ? new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
        timeout: REQUEST_TIMEOUT_MS,
      },
    })
  : null;

// Lightweight in-memory sliding-window rate limiter for /api/chat
const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX_REQUESTS = 20;
const requestLogByIp = new Map<string, number[]>();

function checkRateLimit(ip: string): { allowed: boolean; retryAfterSec: number } {
  const now = Date.now();
  const timestamps = (requestLogByIp.get(ip) || []).filter(
    (ts) => now - ts < RATE_LIMIT_WINDOW_MS
  );
  if (timestamps.length >= RATE_LIMIT_MAX_REQUESTS) {
    const oldest = timestamps[0];
    const retryAfterSec = Math.max(1, Math.ceil((RATE_LIMIT_WINDOW_MS - (now - oldest)) / 1000));
    requestLogByIp.set(ip, timestamps);
    return { allowed: false, retryAfterSec };
  }
  timestamps.push(now);
  requestLogByIp.set(ip, timestamps);

  // Periodically prune stale IP entries
  if (requestLogByIp.size > 500) {
    for (const [k, list] of requestLogByIp.entries()) {
      const fresh = list.filter((ts) => now - ts < RATE_LIMIT_WINDOW_MS);
      if (fresh.length === 0) requestLogByIp.delete(k);
      else requestLogByIp.set(k, fresh);
    }
  }

  return { allowed: true, retryAfterSec: 0 };
}

function sanitizeHistory(raw: unknown): ChatHistoryTurn[] {
  if (!Array.isArray(raw)) return [];
  const cleaned: ChatHistoryTurn[] = [];
  for (const item of raw.slice(-MAX_HISTORY_TURNS)) {
    if (!item || typeof item !== 'object') continue;
    const roleRaw = (item as any).role;
    const textRaw = (item as any).text;
    const role: 'user' | 'model' | null =
      roleRaw === 'user'
        ? 'user'
        : roleRaw === 'model' || roleRaw === 'assistant'
        ? 'model'
        : null;
    if (!role || typeof textRaw !== 'string') continue;
    const text = textRaw.trim().slice(0, MAX_HISTORY_ITEM_LENGTH);
    if (!text) continue;
    cleaned.push({ role, text });
  }

  // Gemini multi-turn contents must begin with a user turn and merge consecutive identical roles
  const normalized: ChatHistoryTurn[] = [];
  for (const turn of cleaned) {
    if (normalized.length === 0 && turn.role !== 'user') continue;
    const prev = normalized[normalized.length - 1];
    if (prev && prev.role === turn.role) {
      prev.text = `${prev.text}\n\n${turn.text}`.slice(0, MAX_HISTORY_ITEM_LENGTH);
    } else {
      normalized.push({ ...turn });
    }
  }

  // Ensure the final entry before appending the new user turn is a model turn (if non-empty)
  if (normalized.length > 0 && normalized[normalized.length - 1].role === 'user') {
    normalized.pop();
  }

  return normalized;
}

const SYSTEM_INSTRUCTION = `You are GO TRENDS Tourism Intelligence Copilot, an expert travel analytics assistant embedded in the GO TRENDS dashboard.

STRICT DATA INTEGRITY & ANTI-HALLUCINATION RULES:
1. Rely ONLY on the PROVIDED GO TRENDS GROUNDING DATA block for all statistics, weather observations, forecasts, historical records, rankings, search indices, event dates, multipliers, and projections.
2. NEVER fabricate Google Trends growth percentages, tourist arrival counts, hotel occupancy, Average Daily Rates (ADR), flight booking demand/prices, real-time footfall, weather observations, or statistical confidence scores.
3. Explicitly distinguish data provenance in every answer using these four categories:
   - **Observed data**: actual retrieved live/cached API values (e.g., Open-Meteo current/7-day forecast; Google Trends via SerpApi only when marked LIVE/CACHED).
   - **Historical data**: previously recorded observations (e.g., Open-Meteo Archive 1-year-prior period; prior Google Trends timeline slice when LIVE).
   - **Modelled estimates**: calculated/illustrative indices (Explainable Trend Score, Weather Suitability score, seasonal demand curve, illustrative ADR index, calendar event multipliers). Never claim these are statistically validated.
   - **Unavailable data**: feeds not retrieved or not configured (live Google Trends when unconfigured, live flights, live hotel occupancy/ADR, real-time arrivals/footfall, uncataloged destination metrics). Explicitly state when unavailable.
4. Maintain conversational memory across turns and resolve follow-up references ("it", "there", "that city", "what about winter?") accurately using prior messages and the active destination context.
5. For comprehensive briefings, destination audits, or strategic analysis questions where sufficient data is provided, structure the response with these 9 Markdown sections (concisely omitting irrelevant repetition for simple factual questions, while keeping the relevant labels clear):
   1. **Executive Summary**
   2. **Current Destination Conditions**
   3. **Search Interest & Demand Signals**
   4. **Weather Suitability Analysis**
   5. **Seasonal Tourism Outlook**
   6. **Predictive Demand Assessment**
   7. **Potential Risks and Opportunities**
   8. **Actionable Tourism Recommendations**
   9. **Data Sources and Limitations**
6. When comparing 2 or more destinations, include a clean Markdown comparison table showing only available metrics (use "Unavailable" / "N/A" for missing values).
7. Do NOT claim you analyzed a data source unless that data is actually present in the grounding block.`;

async function callGeminiWithRetry(
  client: GoogleGenAI,
  contents: Array<{ role: 'user' | 'model'; parts: Array<{ text: string }> }>,
  systemInstruction: string
): Promise<string> {
  const maxAttempts = 2;
  let lastError: any;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const response = await client.models.generateContent({
        model: COPILOT_MODEL,
        contents,
        config: {
          systemInstruction,
          thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
        },
      });
      const text = response.text?.trim() || '';
      if (!text) {
        const emptyErr = new Error('The AI engine returned an empty response. Please try again.');
        (emptyErr as any).status = 502;
        (emptyErr as any).code = 'EMPTY_RESPONSE';
        throw emptyErr;
      }
      return text;
    } catch (err: any) {
      lastError = err;
      const status = Number(err?.status || err?.code || 0);
      const msg = String(err?.message || '').toLowerCase();
      const isTransient =
        status === 502 ||
        status === 503 ||
        status === 504 ||
        msg.includes('deadline') ||
        msg.includes('timeout') ||
        msg.includes('econnreset') ||
        msg.includes('fetch failed');
      const isNonRetryable =
        status === 400 ||
        status === 401 ||
        status === 403 ||
        status === 404 ||
        status === 429 ||
        err?.code === 'EMPTY_RESPONSE';

      if (attempt < maxAttempts && isTransient && !isNonRetryable) {
        await new Promise((r) => setTimeout(r, 500 * attempt));
        continue;
      }
      break;
    }
  }

  throw lastError;
}

// Health check endpoint (never exposes credentials)
app.get('/api/health', (_req, res) => {
  res.json({
    status: 'ok',
    aiConfigured: Boolean(aiClient),
    model: COPILOT_MODEL,
    trendsProviderConfigured: isLiveTrendsConfigured(),
    trendsProvider: getTrendsProviderName(),
  });
});

// India States & Union Territories metadata + verified destination counts
app.get('/api/india/states', (_req, res) => {
  return res.json(getIndiaStatesPayload());
});

// India Destinations query endpoint (paginated, state/category/query/verified filters)
app.get('/api/india/destinations', (req, res) => {
  const state =
    typeof req.query.state === 'string' ? req.query.state.trim().slice(0, 64) : undefined;
  const category =
    typeof req.query.category === 'string' ? req.query.category.trim().slice(0, 64) : undefined;
  const q = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 120) : undefined;
  const verifiedOnly =
    req.query.verifiedOnly === 'true' || req.query.verifiedOnly === '1';

  const rawPage = typeof req.query.page === 'string' ? Number(req.query.page) : 1;
  const rawLimit = typeof req.query.limit === 'string' ? Number(req.query.limit) : 50;
  const page = Number.isFinite(rawPage) && rawPage >= 1 ? Math.floor(rawPage) : 1;
  const limit =
    Number.isFinite(rawLimit) && rawLimit >= 1 ? Math.min(500, Math.floor(rawLimit)) : 50;

  return res.json(
    queryIndiaDestinations({
      state,
      category,
      q,
      verifiedOnly,
      page,
      limit,
    })
  );
});

// On-demand live discovery for an Indian state/UT (Wikipedia Geosearch / Overpass API; tagged unverified)
app.get('/api/india/discover', async (req, res) => {
  const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
  const rateCheck = checkRateLimit(clientIp);
  if (!rateCheck.allowed) {
    res.setHeader('Retry-After', String(rateCheck.retryAfterSec));
    return res.status(429).json({
      error: `Too many requests. Please wait ${rateCheck.retryAfterSec}s.`,
      code: 'RATE_LIMITED',
    });
  }

  const state = typeof req.query.state === 'string' ? req.query.state.trim().slice(0, 64) : '';
  if (!state) {
    return res.status(400).json({
      error: 'A valid state code or name query parameter is required.',
      code: 'MISSING_STATE',
    });
  }

  try {
    const payload = await discoverLiveDestinationsForState(state);
    return res.json(payload);
  } catch (err: any) {
    const msg = String(err?.message || 'Unable to discover destinations for this state.');
    if (msg.toLowerCase().includes('unknown indian state')) {
      return res.status(400).json({ error: msg, code: 'UNKNOWN_STATE' });
    }
    console.error('India /api/india/discover error:', msg);
    return res.status(502).json({
      error: 'Live destination discovery failed right now. Please try again later.',
      code: 'DISCOVERY_ERROR',
    });
  }
});

// Search Trends endpoint (Google Trends via SerpApi when SERPAPI_API_KEY is configured)
// Supports both catalog destinations and external geocoded locations.
app.get('/api/trends', async (req, res) => {
  const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
  const rateCheck = checkRateLimit(clientIp);
  if (!rateCheck.allowed) {
    res.setHeader('Retry-After', String(rateCheck.retryAfterSec));
    return res.status(429).json({
      error: `Too many requests. Please wait ${rateCheck.retryAfterSec}s.`,
      code: 'RATE_LIMITED',
    });
  }

  const timeframe =
    typeof req.query.timeframe === 'string' ? req.query.timeframe.trim().slice(0, 24) : 'today 12-m';
  const name =
    typeof req.query.name === 'string' ? req.query.name.trim().slice(0, 120) : '';
  const admin1 =
    typeof req.query.admin1 === 'string' ? req.query.admin1.trim().slice(0, 120) : undefined;
  const country =
    typeof req.query.country === 'string' ? req.query.country.trim().slice(0, 120) : undefined;
  const catalogDestinationId =
    typeof req.query.catalogDestinationId === 'string'
      ? req.query.catalogDestinationId.trim().slice(0, 64)
      : undefined;
  const legacyDestinationId =
    typeof req.query.destinationId === 'string'
      ? req.query.destinationId.trim().slice(0, 64)
      : '';

  const rawLat = req.query.latitude;
  const rawLon = req.query.longitude;
  const latitude = typeof rawLat === 'string' && rawLat !== '' ? Number(rawLat) : undefined;
  const longitude = typeof rawLon === 'string' && rawLon !== '' ? Number(rawLon) : undefined;

  if (!name && !legacyDestinationId && !catalogDestinationId) {
    return res.status(400).json({
      error: 'A location name or catalogDestinationId query parameter is required.',
      code: 'MISSING_LOCATION',
    });
  }

  if (
    (latitude !== undefined && (!Number.isFinite(latitude) || latitude < -90 || latitude > 90)) ||
    (longitude !== undefined && (!Number.isFinite(longitude) || longitude < -180 || longitude > 180))
  ) {
    return res.status(400).json({
      error: 'Invalid latitude or longitude coordinates.',
      code: 'INVALID_COORDINATES',
    });
  }

  const result =
    !name && legacyDestinationId
      ? await fetchSearchTrendsForDestination(legacyDestinationId, timeframe)
      : await fetchSearchTrendsForLocation({
          name,
          admin1,
          country,
          latitude,
          longitude,
          catalogDestinationId: catalogDestinationId || undefined,
          timeframe,
        });

  return res.json(result);
});

// Tourism Intelligence AI Copilot API
app.post('/api/chat', async (req, res) => {
  const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
  const rateCheck = checkRateLimit(clientIp);
  if (!rateCheck.allowed) {
    res.setHeader('Retry-After', String(rateCheck.retryAfterSec));
    return res.status(429).json({
      error: `Too many requests. Please wait ${rateCheck.retryAfterSec}s before sending another message.`,
      code: 'RATE_LIMITED',
      retryAfterSec: rateCheck.retryAfterSec,
    });
  }

  if (!req.body || typeof req.body !== 'object') {
    return res.status(400).json({
      error: 'Invalid JSON request body.',
      code: 'INVALID_BODY',
    });
  }

  const rawPrompt = (req.body as any).prompt;
  if (typeof rawPrompt !== 'string' || !rawPrompt.trim()) {
    return res.status(400).json({
      error: 'Please enter a tourism question before sending.',
      code: 'EMPTY_PROMPT',
    });
  }

  const prompt = rawPrompt.trim();
  if (prompt.length > MAX_PROMPT_LENGTH) {
    return res.status(400).json({
      error: `Prompt is too long (${prompt.length} characters). Please keep it under ${MAX_PROMPT_LENGTH} characters.`,
      code: 'PROMPT_TOO_LONG',
    });
  }

  if (!aiClient) {
    return res.status(503).json({
      error: 'AI Copilot is unavailable because GEMINI_API_KEY is not configured. Please add it in Settings > Secrets.',
      code: 'API_KEY_MISSING',
    });
  }

  const history = sanitizeHistory((req.body as any).history);
  const rawActiveLocation = (req.body as any).activeLocation;
  const activeLocation = rawActiveLocation ? validateActiveLocation(rawActiveLocation) : null;

  if (rawActiveLocation !== undefined && rawActiveLocation !== null && !activeLocation) {
    return res.status(400).json({
      error: 'Invalid activeLocation payload. A valid name and numeric coordinates are required.',
      code: 'INVALID_ACTIVE_LOCATION',
    });
  }

  const selectedDestinationId =
    typeof (req.body as any).selectedDestinationId === 'string'
      ? (req.body as any).selectedDestinationId.trim().slice(0, 64)
      : typeof (req.body as any).destinationContext?.id === 'string'
      ? (req.body as any).destinationContext.id.trim().slice(0, 64)
      : undefined;
  const selectedSeason = (req.body as any).selectedSeason;

  try {
    // Ground every answer in real Open-Meteo APIs, validated activeLocation, catalog datasets, events, and trend model
    const grounding = await buildTourismGrounding({
      prompt,
      history,
      activeLocation,
      selectedDestinationId,
      selectedSeason,
    });

    const dynamicSystemInstruction = `${SYSTEM_INSTRUCTION}\n\n${grounding.contextText}`;

    const contents: Array<{ role: 'user' | 'model'; parts: Array<{ text: string }> }> = [
      ...history.map((turn) => ({
        role: turn.role,
        parts: [{ text: turn.text }],
      })),
      {
        role: 'user',
        parts: [{ text: prompt }],
      },
    ];

    const responseText = await callGeminiWithRetry(
      aiClient,
      contents,
      dynamicSystemInstruction
    );

    return res.json({
      text: responseText,
      source: COPILOT_MODEL,
      sources: grounding.sources,
      groundedDestinations: grounding.groundedDestinations,
      season: grounding.season,
      generatedAt: new Date().toISOString(),
    });
  } catch (error: any) {
    const status = Number(error?.status || 0);
    const rawMsg = String(error?.message || '');
    const lowerMsg = rawMsg.toLowerCase();

    console.error('Copilot /api/chat error:', { status, code: error?.code, message: rawMsg.slice(0, 300) });

    if (error?.code === 'EMPTY_RESPONSE') {
      return res.status(502).json({
        error: 'The AI engine returned an empty response. Please retry your question.',
        code: 'EMPTY_RESPONSE',
      });
    }

    if (status === 429 || lowerMsg.includes('resource_exhausted') || lowerMsg.includes('quota')) {
      return res.status(429).json({
        error: 'AI API quota or rate limit reached. Please wait a moment and try again.',
        code: 'QUOTA_EXCEEDED',
      });
    }

    if (
      status === 401 ||
      status === 403 ||
      lowerMsg.includes('api_key_invalid') ||
      lowerMsg.includes('permission_denied')
    ) {
      return res.status(403).json({
        error: 'AI authentication failed. Please verify GEMINI_API_KEY in Settings > Secrets.',
        code: 'AUTH_ERROR',
      });
    }

    if (status === 404 || lowerMsg.includes('not_found')) {
      return res.status(502).json({
        error: `Configured AI model "${COPILOT_MODEL}" is unavailable. Please update GEMINI_MODEL or contact support.`,
        code: 'MODEL_NOT_FOUND',
      });
    }

    if (
      status === 504 ||
      lowerMsg.includes('timeout') ||
      lowerMsg.includes('deadline') ||
      lowerMsg.includes('abort')
    ) {
      return res.status(504).json({
        error: 'The AI request timed out. Please try again with a shorter or more specific question.',
        code: 'TIMEOUT',
      });
    }

    return res.status(502).json({
      error: 'Unable to generate a response right now. Please try again.',
      code: 'UPSTREAM_ERROR',
    });
  }
});

// Return clean JSON errors for malformed JSON payloads
app.use((err: any, _req: express.Request, res: express.Response, next: express.NextFunction) => {
  if (err?.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Malformed JSON in request body.', code: 'BAD_JSON' });
  }
  if (err?.type === 'entity.too.large') {
    return res.status(413).json({ error: 'Request payload is too large.', code: 'PAYLOAD_TOO_LARGE' });
  }
  return next(err);
});

// Production static assets or Vite middleware integration
async function setupApp() {
  const distPath = path.resolve(__dirname, 'dist');
  const isDevCommand =
    process.env.npm_lifecycle_event === 'dev' ||
    process.execArgv.some((arg) => arg.includes('tsx'));
  const isProduction =
    process.env.NODE_ENV === 'production' ||
    (!isDevCommand && fs.existsSync(path.join(distPath, 'index.html')));

  if (isProduction) {
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    const { createServer } = await import('vite');
    const vite = await createServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(Number(PORT), '0.0.0.0', () => {
    console.log(`GO TRENDS server running on http://localhost:${PORT} (model: ${COPILOT_MODEL}, aiConfigured: ${Boolean(aiClient)})`);
  });
}

setupApp();
