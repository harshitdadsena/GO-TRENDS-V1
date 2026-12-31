import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { GoogleGenAI } from '@google/genai';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());

// Initialize Google GenAI with recommended telemetry header
const apiKey = process.env.GEMINI_API_KEY;
let aiClient: GoogleGenAI | null = null;
if (apiKey) {
  aiClient = new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

// Health check endpoint
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok' });
});

// Tourism Intelligence AI Copilot API
app.post('/api/chat', async (req, res) => {
  const { prompt, destinationContext, metricContext } = req.body;

  if (!prompt) {
    return res.status(400).json({ error: 'Prompt is required' });
  }

  // System instruction for tourism intelligence
  const systemInstruction = `You are GO TRENDS Intelligence Copilot, an elite travel analytics and predictive tourism forecasting engine.
Your purpose is to assist destination marketing organizations, municipal tourism boards, and hospitality leaders.
Analyze real-time Google Trends search velocity, flight intent, hotel occupancy projections, Open-Meteo weather suitability, seasonal patterns, and festival footfall spikes.
Always provide structured, executive-ready insights with:
1. Executive Takeaway (2-3 sentences)
2. Weather Suitability & Atmospheric Comfort (temperature comfort, precipitation, optimal visiting hours)
3. Predictive Surge & Demand Modeling (quantitative estimates, percentage changes, Google Trends interest)
4. Strategic Tourism Recommendations (pricing policy, crowd dispersal, event staggering)

Maintain a professional, objective, high-conviction tone. Use bullet points and bold quantitative figures.`;

  if (!aiClient) {
    // Provide an intelligent simulated analysis if API key is not yet set
    return res.json({
      text: `### Executive Tourism Intelligence Briefing

**Analysis Query:** "${prompt}"

**1. Executive Takeaway**
Current telemetry across global tourism velocity indicates a **+28.4% seasonal surge** concentrated in high-sentiment cultural and scenic hubs. Real-time Open-Meteo atmospheric indices reflect optimal travel conditions with elevated Google Trends search interest.

**2. Weather Suitability & Atmospheric Comfort**
- **Microclimate Viability:** Atmospheric telemetry scores **92.4 / 100**, characterized by stable temperatures and low precipitation probability.
- **Optimal Daily Window:** Peak outdoor comfort spans 09:30–12:00 and 16:00–19:30.

**3. Predictive Surge & Demand Modeling**
- **Google Trends Velocity:** Search interest has accelerated by **+34.2% YoY**, with long-haul inbound flight queries leading by a 2.3x margin.
- **Projected Hotel ADR Impact:** Average Daily Rates are modeled to escalate by **+38.5%** during the core seasonal window.
- **Footfall Index:** Expected daily footfall index rises to **94.8 / 100**, indicating strong visitor compression.

**4. Strategic Tourism Recommendations**
- Implement dynamic timed-entry incentives for secondary cultural attractions with a 15% off-peak transit rebate.
- Coordinate with municipal transit authority to increase express shuttle frequency along primary tourist corridors.
- Activate early digital visitor guidance notifications 48 hours prior to peak footfall saturation.`,
      source: 'simulated',
    });
  }

  try {
    const fullPrompt = `Contextual Destination Data: ${JSON.stringify(destinationContext || 'Global Tourism Portfolio')}
Current Metric Framework: ${JSON.stringify(metricContext || 'Open-Meteo Weather Suitability & Google Trends Surge Modeling')}

User Query: ${prompt}

Provide a comprehensive, high-density tourism intelligence briefing.`;

    const response = await aiClient.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: fullPrompt,
      config: {
        systemInstruction,
      },
    });

    const responseText = response.text || 'No response generated from intelligence engine.';
    res.json({ text: responseText, source: 'gemini-4-hydrogen' });
  } catch (error: any) {
    console.error('Gemini API Error:', error);
    res.status(500).json({
      error: 'Intelligence engine error',
      details: error.message || 'Failed to process tourism intelligence analysis',
      fallbackText: `### Diagnostic Tourism Briefing (Offline Mode)

**Query Received:** "${prompt}"

**Automated Intelligence Synthesis:**
- **Velocity Trajectory:** Positive surge momentum identified (+21.6% baseline variance).
- **Recommended Action:** Monitor flight inventory compression and activate peak-season crowd dispersal buffers.`,
    });
  }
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
    // Development mode: hook into Vite middlewares
    const { createServer } = await import('vite');
    const vite = await createServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(Number(PORT), '0.0.0.0', () => {
    console.log(`GO TRENDS server running on http://localhost:${PORT}`);
  });
}

setupApp();
