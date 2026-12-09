import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { GoogleGenAI } from '@google/genai';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(express.json({ limit: '2mb' }));

function createGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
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

interface ChatTurn {
  role: 'user' | 'model';
  text: string;
}

interface GroundedPlace {
  title: string;
  uri: string;
  reviewSnippets: string[];
}

function extractGroundedPlaces(response: any): GroundedPlace[] {
  const chunks = response?.candidates?.[0]?.groundingMetadata?.groundingChunks;
  if (!Array.isArray(chunks)) return [];
  const seen = new Set<string>();
  const places: GroundedPlace[] = [];

  for (const chunk of chunks) {
    const maps = chunk?.maps;
    if (!maps?.uri) continue;
    if (seen.has(maps.uri)) continue;
    seen.add(maps.uri);

    const snippets: string[] = [];
    const rawSnippets = maps?.placeAnswerSources?.reviewSnippets;
    if (Array.isArray(rawSnippets)) {
      for (const s of rawSnippets) {
        const text = typeof s === 'string' ? s : s?.content || s?.text || s?.snippet;
        if (typeof text === 'string' && text.trim()) {
          snippets.push(text.trim());
        }
      }
    }

    places.push({
      title: typeof maps.title === 'string' && maps.title.trim() ? maps.title.trim() : 'View on Google Maps',
      uri: maps.uri,
      reviewSnippets: snippets.slice(0, 2),
    });
  }
  return places;
}

function formatGeminiError(error: any, fallback: string): { status: number; message: string } {
  const raw = String(error?.message || '');
  const numericStatus = Number(error?.status);
  if (numericStatus === 429 || raw.includes('RESOURCE_EXHAUSTED') || raw.includes('429')) {
    return {
      status: 429,
      message:
        'Gemini API quota limit reached for the current key. Upgrade or select a billing-enabled API key in Settings > Secrets, or try again shortly.',
    };
  }
  if (numericStatus === 403 || numericStatus === 400 || raw.includes('API_KEY_INVALID') || raw.includes('PERMISSION_DENIED')) {
    return {
      status: numericStatus || 403,
      message: 'Please check your Gemini API key in Settings > Secrets and try again.',
    };
  }
  return {
    status: numericStatus >= 400 && numericStatus < 600 ? numericStatus : 500,
    message: fallback,
  };
}

// Multi-turn Gemini Local Concierge with Google Maps Grounding (gemini-4-hydrogen)
app.post('/api/gemini/chat', async (req, res) => {
  try {
    const ai = createGeminiClient();
    if (!ai) {
      return res.status(503).json({
        error: 'Gemini API key is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets.',
      });
    }

    const { history, message, lat, lng, hobbies, locationLabel } = req.body as {
      history?: ChatTurn[];
      message?: string;
      lat?: number;
      lng?: number;
      hobbies?: string[];
      locationLabel?: string;
    };

    if (!message || typeof message !== 'string' || !message.trim()) {
      return res.status(400).json({ error: 'Message is required.' });
    }

    const safeLat = typeof lat === 'number' && Number.isFinite(lat) ? lat : 37.7609;
    const safeLng = typeof lng === 'number' && Number.isFinite(lng) ? lng : -122.4269;
    const hobbyContext = Array.isArray(hobbies) && hobbies.length > 0
      ? `The user enjoys: ${hobbies.slice(0, 8).join(', ')}.`
      : '';
    const areaContext = typeof locationLabel === 'string' && locationLabel.trim()
      ? `Their current neighborhood is ${locationLabel.trim()}.`
      : '';

    const systemInstruction = [
      'You are Roamline Guide, a friendly and practical local hangout concierge inside a GPS friend-discovery app.',
      'Help the user discover real nearby cafes, parks, trails, studios, and activity spots to meet friends who share their hobbies and lifestyle.',
      'Use Google Maps grounding to cite real, up-to-date places around their coordinates.',
      'Keep replies crisp, warm, and scannable (under 160 words unless asked for an itinerary), with clear place names and why each spot fits the vibe.',
      areaContext,
      hobbyContext,
    ]
      .filter(Boolean)
      .join(' ');

    const contents: Array<{ role: 'user' | 'model'; parts: Array<{ text: string }> }> = [];
    if (Array.isArray(history)) {
      for (const turn of history.slice(-12)) {
        if ((turn.role === 'user' || turn.role === 'model') && typeof turn.text === 'string' && turn.text.trim()) {
          contents.push({
            role: turn.role,
            parts: [{ text: turn.text.trim() }],
          });
        }
      }
    }
    contents.push({
      role: 'user',
      parts: [{ text: message.trim() }],
    });

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents,
      config: {
        systemInstruction,
        tools: [{ googleMaps: {} }],
        toolConfig: {
          retrievalConfig: {
            latLng: {
              latitude: safeLat,
              longitude: safeLng,
            },
          },
        },
      },
    });

    const reply = response.text?.trim() || 'Here are a few nearby spots worth checking out.';
    const places = extractGroundedPlaces(response);

    return res.json({ reply, places });
  } catch (error: any) {
    console.error('Gemini chat error:', error);
    const formatted = formatGeminiError(error, 'Failed to generate local guide response.');
    return res.status(formatted.status).json({ error: formatted.message });
  }
});

// Dedicated Google Maps Grounding lookup for quick hobby spot discovery
app.post('/api/gemini/nearby-places', async (req, res) => {
  try {
    const ai = createGeminiClient();
    if (!ai) {
      return res.status(503).json({
        error: 'Gemini API key is not configured on the server.',
      });
    }

    const { category, lat, lng, locationLabel } = req.body as {
      category?: string;
      lat?: number;
      lng?: number;
      locationLabel?: string;
    };

    const queryCategory = typeof category === 'string' && category.trim() ? category.trim() : 'specialty coffee shops';
    const safeLat = typeof lat === 'number' && Number.isFinite(lat) ? lat : 37.7609;
    const safeLng = typeof lng === 'number' && Number.isFinite(lng) ? lng : -122.4269;

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: `Find 4 great real places for "${queryCategory}" near ${locationLabel || 'my current location'} for meeting up with friends. Give a 1-sentence reason for each.`,
      config: {
        systemInstruction: 'You are a concise local scout. Return grounded, accurate nearby spots using Google Maps data.',
        tools: [{ googleMaps: {} }],
        toolConfig: {
          retrievalConfig: {
            latLng: {
              latitude: safeLat,
              longitude: safeLng,
            },
          },
        },
      },
    });

    return res.json({
      summary: response.text?.trim() || '',
      places: extractGroundedPlaces(response),
    });
  } catch (error: any) {
    console.error('Gemini nearby-places error:', error);
    const formatted = formatGeminiError(error, 'Failed to fetch nearby grounded places.');
    return res.status(formatted.status).json({ error: formatted.message });
  }
});

// Fast quick-caption suggestions for Instant Pic studio (gemini-3.1-flash-lite)
app.post('/api/gemini/quick-caption', async (req, res) => {
  try {
    const ai = createGeminiClient();
    if (!ai) {
      return res.status(503).json({
        error: 'Gemini API key is not configured on the server.',
      });
    }

    const { locationTag, weatherTag, moodTag, filterName } = req.body as {
      locationTag?: string;
      weatherTag?: string;
      moodTag?: string;
      filterName?: string;
    };

    const prompt = `Write 1 short, natural, friendly social photo caption (under 14 words, no hashtags, no quotes) for an instant pic taken at ${locationTag || 'the neighborhood'} during ${weatherTag || 'a nice day'} with a ${moodTag || 'chill'} mood and ${filterName || 'natural'} photo look.`;

    const response = await ai.models.generateContent({
      model: 'gemini-3.1-flash-lite',
      contents: prompt,
      config: {
        systemInstruction: 'Return only the single caption sentence with no markdown, no quotes, and no hashtags.',
      },
    });

    const caption = (response.text || '').trim().replace(/^["']|["']$/g, '');
    return res.json({ caption });
  } catch (error: any) {
    console.error('Gemini quick-caption error:', error);
    const formatted = formatGeminiError(error, 'Could not generate caption right now.');
    return res.status(formatted.status).json({ error: formatted.message });
  }
});

async function startServer() {
  const PORT = 3000;

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Roamline server listening on http://localhost:${PORT}`);
  });
}

startServer();
