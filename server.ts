import express from 'express';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { execFile } from 'child_process';
import { promisify } from 'util';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI } from '@google/genai';

const execFileAsync = promisify(execFile);

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

interface ServerUserRecord {
  id: string;
  name: string;
  email: string;
  phone: string;
  authProvider: 'google' | 'email_sms';
  status: 'active' | 'blocked';
  createdAt: string;
  updatedAt: string;
}

const ADMIN_EMAIL = 'juanjosearismendi33@gmail.com';
const DEV_ACCESS_PIN = process.env.DEV_ACCESS_PIN || '22812';
const userStore = new Map<string, ServerUserRecord>();
const revokedEmails = new Set<string>();
const revokedPhones = new Set<string>();
const voiceAudioCache = new Map<string, string>();
let serverVoiceCooldownUntil = 0;

interface ServerLiveBroadcast {
  id: string;
  type: 'weather_rain' | 'promo_bonus' | 'urgency_notice' | 'zone_alert';
  title: string;
  message: string;
  badgeText: string;
  zone: string;
  bonusUsd: number;
  durationMinutes: number;
  active: boolean;
  speakOnArrival: boolean;
  createdBy: string;
  expiresAtMs: number;
  createdAtMs: number;
}

interface ServerRuntimeConfig {
  id: string;
  weatherMultiplier: number;
  minBaseFareUsd: number;
  dispatchMode: 'normal' | 'short_routes_only' | 'weather_caution';
  statusNote: string;
  updatedBy: string;
  updatedAtMs: number;
}

let serverBroadcasts: ServerLiveBroadcast[] = [];
let serverRuntimeConfig: ServerRuntimeConfig = {
  id: 'global',
  weatherMultiplier: 1.0,
  minBaseFareUsd: 2.5,
  dispatchMode: 'normal',
  statusNote: '',
  updatedBy: 'Sistema Go Delivery',
  updatedAtMs: Date.now()
};

function pruneExpiredBroadcasts() {
  const now = Date.now();
  serverBroadcasts = serverBroadcasts.filter((b) => b.active && b.expiresAtMs > now);
}

function normalizeNaturalSpanish(text: string): string {
  return text
    .replace(/\bpa['’]?\s+/gi, 'para ')
    .replace(/\bpal\b/gi, 'para el')
    .replace(/\s+/g, ' ')
    .trim();
}

function parseRetrySeconds(errMsg: string): number {
  const m = errMsg.match(/retry(?:Delay)?["']?\s*[:=]?\s*["']?(\d+(?:\.\d+)?)s/i);
  if (m) return Math.min(120, Math.max(15, Math.ceil(Number(m[1]))));
  return 60;
}

function getFirebaseApiKey(): string {
  try {
    const cfgPath = path.resolve(__dirname, 'firebase-applet-config.json');
    if (fs.existsSync(cfgPath)) {
      const parsed = JSON.parse(fs.readFileSync(cfgPath, 'utf-8'));
      return parsed.apiKey || '';
    }
  } catch {
    // Ignore read failure
  }
  return '';
}

function normalizeEmail(email: string): string {
  return String(email || '').trim().toLowerCase().slice(0, 160);
}

function normalizePhone(phone: string): string {
  return String(phone || '').replace(/[^\d+]/g, '').slice(0, 32);
}

async function verifyAdminBearerToken(authHeader: string | undefined): Promise<boolean> {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return false;
  const idToken = authHeader.slice(7).trim();
  if (!idToken) return false;

  const apiKey = getFirebaseApiKey();
  if (!apiKey) return false;

  try {
    const resp = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken })
      }
    );
    if (!resp.ok) return false;
    const data = (await resp.json()) as {
      users?: Array<{ email?: string; emailVerified?: boolean }>;
    };
    const user = data.users?.[0];
    return Boolean(
      user &&
        user.email?.toLowerCase() === ADMIN_EMAIL &&
        user.emailVerified === true
    );
  } catch {
    return false;
  }
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  // Public PWA / ZIP assets
  app.get(['/manifest.json', '/manifest.webmanifest'], (_req, res) => {
    const manifestPath = path.resolve(__dirname, 'public/manifest.json');
    if (fs.existsSync(manifestPath)) {
      res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
      res.setHeader('Access-Control-Allow-Origin', '*');
      return res.sendFile(manifestPath);
    }
    return res.status(404).end();
  });

  app.get('/manifest-dev.json', (_req, res) => {
    const manifestPath = path.resolve(__dirname, 'public/manifest-dev.json');
    if (fs.existsSync(manifestPath)) {
      res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
      res.setHeader('Access-Control-Allow-Origin', '*');
      return res.sendFile(manifestPath);
    }
    return res.status(404).end();
  });

  app.get('/sw.js', (_req, res) => {
    const swPath = path.resolve(__dirname, 'public/sw.js');
    if (fs.existsSync(swPath)) {
      res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      return res.sendFile(swPath);
    }
    return res.status(404).end();
  });

  app.get(['/Go-delivery-A1.zip', '/go-delivery-vercel.zip', '/go-delivery-project.zip'], async (_req, res) => {
    const zipScript = path.resolve(__dirname, 'scripts/build-update-zip.mjs');
    if (fs.existsSync(zipScript)) {
      try {
        await execFileAsync('node', [zipScript], { cwd: __dirname, timeout: 20000 });
      } catch (zipErr) {
        console.warn('No se pudo regenerar ZIP dinámico, usando copia existente:', zipErr);
      }
    }

    const preferredZip = path.resolve(__dirname, 'public/Go-delivery-A1.zip');
    const fallbackZip = path.resolve(__dirname, 'public/go-delivery-vercel.zip');
    const zipPath = fs.existsSync(preferredZip) ? preferredZip : fallbackZip;
    if (fs.existsSync(zipPath)) {
      const stat = fs.statSync(zipPath);
      res.setHeader('Content-Type', 'application/zip');
      res.setHeader('Content-Disposition', 'attachment; filename="Go-delivery-A1.zip"');
      res.setHeader('Content-Length', String(stat.size));
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      return fs.createReadStream(zipPath).pipe(res);
    }
    return res.status(404).json({ error: 'Archivo ZIP no encontrado' });
  });

  app.get(['/Godelivery.apk', '/app-debug.apk'], (_req, res) => {
    const candidates = [
      path.resolve(__dirname, 'public/Godelivery.apk'),
      path.resolve(__dirname, 'public/app-debug.apk'),
      path.resolve(__dirname, 'apk-output/Godelivery.apk'),
      path.resolve(__dirname, 'android/app/build/outputs/apk/debug/app-debug.apk')
    ];
    const apkPath = candidates.find((p) => fs.existsSync(p));
    if (apkPath) {
      const stat = fs.statSync(apkPath);
      res.setHeader('Content-Type', 'application/vnd.android.package-archive');
      res.setHeader('Content-Disposition', 'attachment; filename="Godelivery.apk"');
      res.setHeader('Content-Length', String(stat.size));
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      return fs.createReadStream(apkPath).pipe(res);
    }
    return res.status(404).json({ error: 'Godelivery.apk aún no generado en el servidor' });
  });

  // External Order Receiver Webhook
  app.all(['/api/orders/receive', '/api/orders/incoming'], (req, res) => {
    const origin = req.headers.origin;
    if (origin) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
    }
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

    if (req.method === 'OPTIONS') return res.status(204).end();

    if (req.method === 'POST') {
      const body = req.body || {};
      return res.status(200).json({
        success: true,
        message: 'Pedido recibido con éxito por Go Delivery Repartidor',
        receivedAt: new Date().toISOString(),
        orderId: body.id || `GD-${Math.floor(1000 + Math.random() * 9000)}`
      });
    }

    return res.status(200).json({
      status: 'online',
      endpoint: '/api/orders/receive',
      method: 'POST',
      description: 'Webhook para conectar app de pedidos con Go Delivery Repartidor'
    });
  });

  // Server-side Multi-Voice Synthesis (Gemini 3.8 Flash Lite TTS)
  const ALLOWED_TTS_VOICES = new Set(['Kore', 'Zephyr', 'Puck', 'Charon', 'Fenrir']);
  const VOICE_STYLE_MAP: Record<string, { voiceName: string; style: string }> = {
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

  app.post('/api/voice', async (req, res) => {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return res.status(503).json({ error: 'GEMINI_API_KEY not configured' });
    }

    const body = req.body || {};
    const cleanText = normalizeNaturalSpanish(String(body.text || '').slice(0, 320));
    const mood = body.mood === 'race' || body.mood === 'celebration' ? body.mood : 'normal';
    const preset = typeof body.voiceId === 'string' ? VOICE_STYLE_MAP[body.voiceId] : undefined;
    const requestedVoice =
      typeof body.voiceName === 'string' && ALLOWED_TTS_VOICES.has(body.voiceName)
        ? body.voiceName
        : undefined;
    const voiceName = preset?.voiceName || requestedVoice || 'Kore';
    const voiceKey = preset ? String(body.voiceId) : voiceName;

    if (!cleanText) {
      return res.status(400).json({ error: 'Text is required' });
    }

    const cacheKey = `${voiceKey}::${voiceName}::${mood}::${cleanText}`;
    const cached = voiceAudioCache.get(cacheKey);
    if (cached) {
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

    const baseStyle = preset?.style || VOICE_STYLE_MAP.kore_nina.style;
    const stylePrompt =
      mood === 'race'
        ? `${baseStyle}, enthusiastic race countdown excitement`
        : mood === 'celebration'
        ? `${baseStyle}, joyful celebratory tone`
        : baseStyle;

    try {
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
                  style: stylePrompt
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

      if (voiceAudioCache.size >= 60) {
        const oldestKey = voiceAudioCache.keys().next().value;
        if (oldestKey) voiceAudioCache.delete(oldestKey);
      }
      voiceAudioCache.set(cacheKey, base64Audio);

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
  });

  // Live Ephemeral Broadcasts & Runtime Config (Developer Mode -> Driver Mode)
  app.all('/api/broadcasts', async (req, res) => {
    const origin = req.headers.origin;
    if (origin) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
    }
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Dev-Pin');

    if (req.method === 'OPTIONS') return res.status(204).end();

    pruneExpiredBroadcasts();

    if (req.method === 'GET') {
      return res.status(200).json({
        success: true,
        broadcasts: serverBroadcasts,
        config: serverRuntimeConfig
      });
    }

    const body = req.body || {};
    if (req.method === 'POST' && body.action === 'verify_pin') {
      const valid = String(body.pin || '').trim() === DEV_ACCESS_PIN;
      return res.status(valid ? 200 : 401).json({ valid });
    }

    const pinHeader = String(req.headers['x-dev-pin'] || '').trim();
    const hasDevPin = pinHeader === DEV_ACCESS_PIN;
    const isAdmin = hasDevPin || (await verifyAdminBearerToken(req.headers.authorization));

    if (!isAdmin) {
      return res.status(401).json({ success: false, error: 'Clave de desarrollador requerida.' });
    }

    if (req.method === 'POST') {
      if (body.action === 'config') {
        serverRuntimeConfig = {
          id: 'global',
          weatherMultiplier: Math.min(3, Math.max(1, Number(body.weatherMultiplier) || 1)),
          minBaseFareUsd: Math.min(20, Math.max(1, Number(body.minBaseFareUsd) || 2.5)),
          dispatchMode:
            body.dispatchMode === 'short_routes_only' || body.dispatchMode === 'weather_caution'
              ? body.dispatchMode
              : 'normal',
          statusNote: String(body.statusNote || '').trim().slice(0, 160),
          updatedBy: String(body.updatedBy || 'Desarrollador').trim().slice(0, 160),
          updatedAtMs: Date.now()
        };
        return res.status(200).json({ success: true, config: serverRuntimeConfig });
      }

      const type: ServerLiveBroadcast['type'] =
        body.type === 'weather_rain' ||
        body.type === 'promo_bonus' ||
        body.type === 'urgency_notice' ||
        body.type === 'zone_alert'
          ? body.type
          : 'urgency_notice';

      const title = String(body.title || '').trim().slice(0, 100);
      const message = String(body.message || '').trim().slice(0, 320);
      if (!title || !message) {
        return res.status(400).json({ success: false, error: 'Título y mensaje son requeridos.' });
      }

      const durationMinutes = Math.min(720, Math.max(5, Number(body.durationMinutes) || 30));
      const bonusUsd = Math.min(50, Math.max(0, Number(body.bonusUsd) || 0));
      const now = Date.now();
      const id =
        String(body.id || '')
          .replace(/[^a-zA-Z0-9_-]/g, '')
          .slice(0, 64) || `bc_${now}_${Math.floor(Math.random() * 1000)}`;

      const item: ServerLiveBroadcast = {
        id,
        type,
        title,
        message,
        badgeText: String(body.badgeText || 'Aviso En Vivo').trim().slice(0, 32),
        zone: String(body.zone || 'Toda Ciudad Guayana').trim().slice(0, 80),
        bonusUsd,
        durationMinutes,
        active: true,
        speakOnArrival: Boolean(body.speakOnArrival),
        createdBy: String(body.createdBy || 'Desarrollador').trim().slice(0, 160),
        expiresAtMs: now + durationMinutes * 60_000,
        createdAtMs: now
      };

      serverBroadcasts = [item, ...serverBroadcasts.filter((b) => b.id !== id)].slice(0, 20);
      return res.status(200).json({ success: true, broadcast: item });
    }

    if (req.method === 'DELETE') {
      const id = String(req.query.id || '').trim();
      if (id === 'all') {
        serverBroadcasts = [];
      } else if (id) {
        serverBroadcasts = serverBroadcasts.filter((b) => b.id !== id);
      }
      return res.status(200).json({ success: true, broadcasts: serverBroadcasts });
    }

    return res.status(405).json({ error: 'Method not allowed' });
  });

  // Live Fleet Presence Telemetry (Connected Drivers -> Developer Live Map)
  const driverPresenceMap = new Map<
    string,
    {
      uid: string;
      name: string;
      phone: string;
      vehicleType: 'moto' | 'bici' | 'caminando' | 'auto' | 'furgon';
      vehicleModel: string;
      vehiclePlate: string;
      cityArea: string;
      status: 'online_available' | 'in_delivery' | 'offline_paused';
      isOnline: boolean;
      lat: number;
      lng: number;
      batteryLevel: number;
      hasActiveOrder: boolean;
      activeOrderId: string;
      activeOrderPickup: string;
      activeOrderDropoff: string;
      activeOrderPhase: number;
      activeOrderPayoutUsd: number;
      clientSessionId: string;
      updatedAtMs: number;
    }
  >();

  app.all('/api/drivers/presence', async (req, res) => {
    const origin = req.headers.origin;
    if (origin) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
    }
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Dev-Pin');

    if (req.method === 'OPTIONS') return res.status(204).end();

    const now = Date.now();
    for (const [k, v] of driverPresenceMap.entries()) {
      if (now - v.updatedAtMs > 2 * 60 * 60 * 1000) {
        driverPresenceMap.delete(k);
      }
    }

    if (req.method === 'GET') {
      const pinHeader = String(req.headers['x-dev-pin'] || '').trim();
      const hasDevPin = pinHeader === DEV_ACCESS_PIN;
      const isAdmin = hasDevPin || (await verifyAdminBearerToken(req.headers.authorization));
      if (!isAdmin) {
        return res.status(401).json({ success: false, error: 'Clave de desarrollador requerida.' });
      }
      return res.status(200).json({
        success: true,
        drivers: Array.from(driverPresenceMap.values())
      });
    }

    if (req.method === 'POST') {
      const body = req.body || {};
      const uid = String(body.uid || '')
        .replace(/[^a-zA-Z0-9_-]/g, '')
        .slice(0, 128);
      if (!uid) {
        return res.status(400).json({ success: false, error: 'uid requerido.' });
      }
      const lat = Number(body.lat);
      const lng = Number(body.lng);
      if (
        !Number.isFinite(lat) ||
        lat < -90 ||
        lat > 90 ||
        !Number.isFinite(lng) ||
        lng < -180 ||
        lng > 180
      ) {
        return res.status(400).json({ success: false, error: 'Coordenadas inválidas.' });
      }

      const vehicleType =
        body.vehicleType === 'bici' ||
        body.vehicleType === 'caminando' ||
        body.vehicleType === 'auto' ||
        body.vehicleType === 'furgon'
          ? body.vehicleType
          : 'moto';
      const status =
        body.status === 'in_delivery' || body.status === 'offline_paused'
          ? body.status
          : 'online_available';

      const record = {
        uid,
        name: String(body.name || 'Socio Go').trim().slice(0, 100) || 'Socio Go',
        phone: String(body.phone || '').trim().slice(0, 32),
        vehicleType,
        vehicleModel: String(body.vehicleModel || '').trim().slice(0, 80),
        vehiclePlate: String(body.vehiclePlate || '').trim().slice(0, 24),
        cityArea: String(body.cityArea || 'Ciudad Guayana').trim().slice(0, 80),
        status,
        isOnline: Boolean(body.isOnline),
        lat,
        lng,
        batteryLevel: Math.min(100, Math.max(0, Math.round(Number(body.batteryLevel) || 0))),
        hasActiveOrder: Boolean(body.hasActiveOrder),
        activeOrderId: String(body.activeOrderId || '').trim().slice(0, 64),
        activeOrderPickup: String(body.activeOrderPickup || '').trim().slice(0, 120),
        activeOrderDropoff: String(body.activeOrderDropoff || '').trim().slice(0, 120),
        activeOrderPhase: Math.min(4, Math.max(0, Math.round(Number(body.activeOrderPhase) || 0))),
        activeOrderPayoutUsd: Math.min(1000, Math.max(0, Number(body.activeOrderPayoutUsd) || 0)),
        clientSessionId: String(body.clientSessionId || uid).trim().slice(0, 64),
        updatedAtMs: now
      } as const;

      driverPresenceMap.set(uid, record);
      return res.status(200).json({ success: true, driver: record });
    }

    return res.status(405).json({ error: 'Method not allowed' });
  });

  // User Registration & Revocation API
  app.post('/api/users', (req, res) => {
    const body = req.body || {};
    const email = normalizeEmail(body.email);
    const phone = normalizePhone(body.phone);
    const name = String(body.name || '').trim().slice(0, 100) || email.split('@')[0] || 'Socio Go';
    const authProvider = body.authProvider === 'google' ? 'google' : 'email_sms';

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ success: false, error: 'Correo electrónico inválido.' });
    }
    if (phone.replace(/\D/g, '').length < 7) {
      return res.status(400).json({ success: false, error: 'Teléfono inválido.' });
    }

    if (revokedEmails.has(email) || revokedPhones.has(phone)) {
      return res.status(403).json({
        success: false,
        revoked: true,
        error: 'Este correo o teléfono fue eliminado por el administrador.'
      });
    }

    const id =
      String(body.uid || '').trim().slice(0, 128) ||
      crypto.createHash('sha256').update(`${email}:${phone}`).digest('hex').slice(0, 24);
    const now = new Date().toISOString();
    const existing = userStore.get(id);

    if (existing && existing.status === 'blocked') {
      return res.status(403).json({
        success: false,
        revoked: true,
        error: 'Cuenta suspendida por el administrador.'
      });
    }

    const record: ServerUserRecord = {
      id,
      name,
      email,
      phone,
      authProvider,
      status: 'active',
      createdAt: existing?.createdAt || now,
      updatedAt: now
    };
    userStore.set(id, record);
    return res.status(200).json({ success: true, user: record });
  });

  app.get('/api/users', async (req, res) => {
    const action = String(req.query.action || '');
    if (action === 'status') {
      const email = normalizeEmail(String(req.query.email || ''));
      const phone = normalizePhone(String(req.query.phone || ''));
      const revoked =
        (email && revokedEmails.has(email)) ||
        (phone && revokedPhones.has(phone)) ||
        Array.from(userStore.values()).some(
          (u) => ((email && u.email === email) || (phone && u.phone === phone)) && u.status === 'blocked'
        );
      return res.status(200).json({ active: !revoked, revoked });
    }

    const isAdmin = await verifyAdminBearerToken(req.headers.authorization);
    if (!isAdmin) {
      return res.status(401).json({ success: false, error: 'Autenticación de administrador requerida.' });
    }
    return res.status(200).json({ success: true, users: Array.from(userStore.values()) });
  });

  app.patch('/api/users', async (req, res) => {
    const isAdmin = await verifyAdminBearerToken(req.headers.authorization);
    if (!isAdmin) {
      return res.status(401).json({ success: false, error: 'Autenticación de administrador requerida.' });
    }
    const id = String(req.body?.id || '').trim();
    const target = userStore.get(id);
    if (!target) {
      return res.status(404).json({ success: false, error: 'Usuario no encontrado.' });
    }
    const nextStatus = req.body?.status === 'blocked' ? 'blocked' : 'active';
    target.status = nextStatus;
    target.updatedAt = new Date().toISOString();
    userStore.set(id, target);
    if (nextStatus === 'blocked') {
      revokedEmails.add(target.email);
      revokedPhones.add(target.phone);
    } else {
      revokedEmails.delete(target.email);
      revokedPhones.delete(target.phone);
    }
    return res.status(200).json({ success: true, user: target });
  });

  app.delete('/api/users', async (req, res) => {
    const isAdmin = await verifyAdminBearerToken(req.headers.authorization);
    if (!isAdmin) {
      return res.status(401).json({ success: false, error: 'Autenticación de administrador requerida.' });
    }
    const id = String(req.query.id || '').trim();
    const target = userStore.get(id);
    if (target) {
      revokedEmails.add(target.email);
      revokedPhones.add(target.phone);
      userStore.delete(id);
    }
    return res.status(200).json({ success: true });
  });

  const injectModeHtmlMeta = (html: string, isDevMode: boolean): string => {
    if (!isDevMode) return html;
    return html
      .replace(/href="\/manifest\.(?:json|webmanifest)"/gi, 'href="/manifest-dev.json"')
      .replace(/href="\.\/manifest\.(?:json|webmanifest)"/gi, 'href="/manifest-dev.json"')
      .replace(/href="\/apple-touch-icon\.png"/gi, 'href="/apple-touch-icon-dev.png"')
      .replace(/href="\/pwa-192x192\.png"/gi, 'href="/pwa-dev-192x192.png"')
      .replace(/href="\/pwa-512x512\.png"/gi, 'href="/pwa-dev-512x512.png"')
      .replace(/href="\/icon-driver\.svg"/gi, 'href="/icon-dev.svg"')
      .replace(/(name="theme-color"[^>]*content=")[^"]*(")/gi, '$1#FFD600$2')
      .replace(/(content=")[^"]*("[^>]*name="theme-color")/gi, '$1#FFD600$2')
      .replace(/(name="apple-mobile-web-app-title"[^>]*content=")[^"]*(")/gi, '$1Go Dev$2')
      .replace(/(name="application-name"[^>]*content=")[^"]*(")/gi, '$1Go Dev$2')
      .replace(/<title>[^<]*<\/title>/i, '<title>Go Delivery · Desarrollador</title>');
  };

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa'
    });
    app.use(async (req, res, next) => {
      if (
        req.method === 'GET' &&
        (req.path === '/' || req.path === '/index.html') &&
        req.query.mode === 'dev'
      ) {
        try {
          const template = fs.readFileSync(path.resolve(__dirname, 'index.html'), 'utf-8');
          const transformed = await vite.transformIndexHtml(req.originalUrl, template);
          res.status(200).setHeader('Content-Type', 'text/html; charset=utf-8');
          return res.end(injectModeHtmlMeta(transformed, true));
        } catch {
          return next();
        }
      }
      return next();
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir, { index: false }));
    app.get('*', (req, res) => {
      const indexPath = path.join(distDir, 'index.html');
      if (req.query.mode === 'dev' && fs.existsSync(indexPath)) {
        const html = fs.readFileSync(indexPath, 'utf-8');
        res.status(200).setHeader('Content-Type', 'text/html; charset=utf-8');
        return res.end(injectModeHtmlMeta(html, true));
      }
      return res.sendFile(indexPath);
    });
  }

  const PORT = Number(process.env.PORT) || 3000;
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Go Delivery Server running on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
