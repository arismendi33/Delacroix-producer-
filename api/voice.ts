import { GoogleGenAI } from '@google/genai';

type VoiceMood = 'normal' | 'race' | 'celebration';
type AllowedGeminiVoice = 'Kore' | 'Zephyr' | 'Puck' | 'Charon' | 'Fenrir';

const ALLOWED_VOICES = new Set<AllowedGeminiVoice>(['Kore', 'Zephyr', 'Puck', 'Charon', 'Fenrir']);
const VOICE_STYLE_MAP: Record<string, { voiceName: AllowedGeminiVoice; style: string }> = {
  kore_nina: {
    voiceName: 'Kore',
    style: 'Sweet, bright, tender childlike young girl voice with a warm friendly tone speaking clear natural Venezuelan Spanish'
  },
  zephyr_juvenil: {
    voiceName: 'Zephyr',
    style: 'Warm, smooth, friendly young Venezuelan woman voice, natural, clear and relaxed for GPS navigation'
  },
  kore_calida: {
    voiceName: 'Kore',
    style: 'Warm, sweet, natural adult Venezuelan female co-pilot voice with clear conversational diction'
  },
  puck_dinamica: {
    voiceName: 'Puck',
    style: 'Upbeat, bright, energetic Venezuelan Spanish narrator voice with cheerful enthusiasm'
  },
  charon_serena: {
    voiceName: 'Charon',
    style: 'Calm, deep, reassuring Venezuelan Spanish guide voice with steady clear articulation'
  },
  fenrir_firme: {
    voiceName: 'Fenrir',
    style: 'Confident, clear, resonant Venezuelan male voice speaking natural Spanish'
  }
};

const VOICE_CACHE_LIMIT = 80;
const serverAudioCache = new Map<string, string>();
let serverVoiceCooldownUntil = 0;

function parseRetrySeconds(errMsg: string): number {
  const m = errMsg.match(/retry(?:Delay)?["']?\s*[:=]?\s*["']?(\d+(?:\.\d+)?)s/i);
  if (m) return Math.min(120, Math.max(15, Math.ceil(Number(m[1]))));
  return 60;
}

function normalizeNaturalSpanish(text: string): string {
  return text
    .replace(/\bpa['’]?\s+/gi, 'para ')
    .replace(/\bpal\b/gi, 'para el')
    .replace(/\s+/g, ' ')
    .trim();
}

function resolveVoiceConfig(voiceIdRaw: unknown, voiceNameRaw: unknown, mood: VoiceMood) {
  const preset = typeof voiceIdRaw === 'string' ? VOICE_STYLE_MAP[voiceIdRaw] : undefined;
  const requestedVoice = typeof voiceNameRaw === 'string' && ALLOWED_VOICES.has(voiceNameRaw as AllowedGeminiVoice)
    ? (voiceNameRaw as AllowedGeminiVoice)
    : undefined;
  const voiceName: AllowedGeminiVoice = preset?.voiceName || requestedVoice || 'Kore';
  const baseStyle = preset?.style || VOICE_STYLE_MAP.kore_nina.style;

  const style =
    mood === 'race'
      ? `${baseStyle}, enthusiastic race countdown excitement`
      : mood === 'celebration'
      ? `${baseStyle}, joyful celebratory tone`
      : baseStyle;

  return { voiceId: preset ? String(voiceIdRaw) : voiceName, voiceName, style };
}

export default async function handler(req: any, res: any) {
  const origin = req.headers?.origin;
  if (origin) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
  }
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res.status(503).json({ error: 'GEMINI_API_KEY not configured' });
  }

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
    const cleanText = normalizeNaturalSpanish(String(body.text || '').slice(0, 320));
    const mood: VoiceMood =
      body.mood === 'race' || body.mood === 'celebration' ? body.mood : 'normal';
    const { voiceId, voiceName, style } = resolveVoiceConfig(body.voiceId, body.voiceName, mood);

    if (!cleanText) {
      return res.status(400).json({ error: 'Text is required' });
    }

    const cacheKey = `${voiceId}::${voiceName}::${mood}::${cleanText}`;
    const cached = serverAudioCache.get(cacheKey);
    if (cached) {
      res.setHeader('Cache-Control', 'public, max-age=86400');
      return res.status(200).json({ audioBase64: cached, mimeType: 'audio/wav', cached: true });
    }

    const now = Date.now();
    if (now < serverVoiceCooldownUntil) {
      const retryAfterSeconds = Math.max(1, Math.ceil((serverVoiceCooldownUntil - now) / 1000));
      res.setHeader('Retry-After', String(retryAfterSeconds));
      return res.status(429).json({
        error: 'TTS rate limit cooldown active',
        retryAfterSeconds
      });
    }

    const ai = new GoogleGenAI({
      apiKey,
      apiVersion: 'v1beta',
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build'
        }
      }
    });

    const response = await ai.models.generateContent({
      model: 'gemini-3.8-flash-lite-tts',
      contents: [
        {
          role: 'user',
          parts: [
            {
              text: cleanText,
              speechMetadata: {
                style
              }
            }
          ]
        }
      ],
      config: {
        responseModalities: ['AUDIO'],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: { voiceName }
          }
        }
      }
    });

    const base64Audio =
      response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;

    if (!base64Audio) {
      return res.status(502).json({ error: 'No audio returned by TTS model' });
    }

    if (serverAudioCache.size >= VOICE_CACHE_LIMIT) {
      const oldestKey = serverAudioCache.keys().next().value;
      if (oldestKey) serverAudioCache.delete(oldestKey);
    }
    serverAudioCache.set(cacheKey, base64Audio);

    res.setHeader('Cache-Control', 'public, max-age=86400');
    return res.status(200).json({ audioBase64: base64Audio, mimeType: 'audio/wav' });
  } catch (err: any) {
    const errMsg = String(err?.message || err || '');
    const isRateLimit =
      err?.status === 429 ||
      errMsg.includes('429') ||
      errMsg.includes('RESOURCE_EXHAUSTED');

    if (isRateLimit) {
      const retryAfterSeconds = parseRetrySeconds(errMsg);
      serverVoiceCooldownUntil = Date.now() + retryAfterSeconds * 1000;
      res.setHeader('Retry-After', String(retryAfterSeconds));
      return res.status(429).json({
        error: 'TTS quota temporarily limited',
        retryAfterSeconds
      });
    }

    console.warn('[TTS /api/voice] fallback:', errMsg);
    return res.status(502).json({ error: 'Failed to synthesize voice' });
  }
}
