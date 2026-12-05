type BroadcastType = 'weather_rain' | 'promo_bonus' | 'urgency_notice' | 'zone_alert';

interface EphemeralBroadcast {
  id: string;
  type: BroadcastType;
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

interface RuntimeConfigState {
  id: string;
  weatherMultiplier: number;
  minBaseFareUsd: number;
  dispatchMode: 'normal' | 'short_routes_only' | 'weather_caution';
  statusNote: string;
  updatedBy: string;
  updatedAtMs: number;
}

const g = globalThis as unknown as {
  __gdBroadcasts?: EphemeralBroadcast[];
  __gdRuntimeConfig?: RuntimeConfigState;
};

if (!g.__gdBroadcasts) g.__gdBroadcasts = [];
if (!g.__gdRuntimeConfig) {
  g.__gdRuntimeConfig = {
    id: 'global',
    weatherMultiplier: 1.0,
    minBaseFareUsd: 2.5,
    dispatchMode: 'normal',
    statusNote: '',
    updatedBy: 'Sistema Go Delivery',
    updatedAtMs: Date.now()
  };
}

function pruneExpired() {
  const now = Date.now();
  g.__gdBroadcasts = (g.__gdBroadcasts || []).filter((b) => b.active && b.expiresAtMs > now);
}

function isAuthorizedDev(req: any): boolean {
  const expectedPin = process.env.DEV_ACCESS_PIN || '22812';
  const pinHeader = String(req.headers?.['x-dev-pin'] || '').trim();
  return pinHeader === expectedPin;
}

export default async function handler(req: any, res: any) {
  const origin = req.headers?.origin;
  if (origin) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
  }
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Dev-Pin');

  if (req.method === 'OPTIONS') return res.status(204).end();

  pruneExpired();

  if (req.method === 'GET') {
    return res.status(200).json({
      success: true,
      broadcasts: g.__gdBroadcasts,
      config: g.__gdRuntimeConfig
    });
  }

  const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};

  if (req.method === 'POST' && body.action === 'verify_pin') {
    const expectedPin = process.env.DEV_ACCESS_PIN || '22812';
    const valid = String(body.pin || '').trim() === expectedPin;
    return res.status(valid ? 200 : 401).json({ valid });
  }

  if (!isAuthorizedDev(req)) {
    return res.status(401).json({ success: false, error: 'Clave de desarrollador requerida.' });
  }

  if (req.method === 'POST') {
    if (body.action === 'config') {
      const mult = Math.min(3, Math.max(1, Number(body.weatherMultiplier) || 1));
      const minFare = Math.min(20, Math.max(1, Number(body.minBaseFareUsd) || 2.5));
      const mode =
        body.dispatchMode === 'short_routes_only' || body.dispatchMode === 'weather_caution'
          ? body.dispatchMode
          : 'normal';
      g.__gdRuntimeConfig = {
        id: 'global',
        weatherMultiplier: mult,
        minBaseFareUsd: minFare,
        dispatchMode: mode,
        statusNote: String(body.statusNote || '').trim().slice(0, 160),
        updatedBy: String(body.updatedBy || 'Desarrollador').trim().slice(0, 160),
        updatedAtMs: Date.now()
      };
      return res.status(200).json({ success: true, config: g.__gdRuntimeConfig });
    }

    const type: BroadcastType =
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

    const item: EphemeralBroadcast = {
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

    g.__gdBroadcasts = [item, ...(g.__gdBroadcasts || []).filter((b) => b.id !== id)].slice(0, 20);
    return res.status(200).json({ success: true, broadcast: item });
  }

  if (req.method === 'DELETE') {
    const id = String(req.query?.id || '').trim();
    if (id === 'all') {
      g.__gdBroadcasts = [];
    } else if (id) {
      g.__gdBroadcasts = (g.__gdBroadcasts || []).filter((b) => b.id !== id);
    }
    return res.status(200).json({ success: true, broadcasts: g.__gdBroadcasts });
  }

  return res.status(405).json({ error: 'Method not allowed' });
}
