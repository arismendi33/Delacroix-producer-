interface ServerDriverPresence {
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

const g = globalThis as unknown as {
  __gdDriverPresenceMap?: Map<string, ServerDriverPresence>;
};

if (!g.__gdDriverPresenceMap) {
  g.__gdDriverPresenceMap = new Map<string, ServerDriverPresence>();
}

const STALE_TTL_MS = 2 * 60 * 60 * 1000;

function pruneStalePresence() {
  const now = Date.now();
  const map = g.__gdDriverPresenceMap!;
  for (const [k, v] of map.entries()) {
    if (now - v.updatedAtMs > STALE_TTL_MS) {
      map.delete(k);
    }
  }
}

export default async function handler(req: any, res: any) {
  const origin = req.headers?.origin;
  if (origin) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
  }
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Dev-Pin');

  if (req.method === 'OPTIONS') return res.status(204).end();

  pruneStalePresence();

  if (req.method === 'GET') {
    const expectedPin = process.env.DEV_ACCESS_PIN || '22812';
    const pinHeader = String(req.headers?.['x-dev-pin'] || '').trim();
    if (pinHeader !== expectedPin) {
      return res.status(401).json({ success: false, error: 'Clave de desarrollador requerida.' });
    }
    return res.status(200).json({
      success: true,
      drivers: Array.from(g.__gdDriverPresenceMap!.values())
    });
  }

  if (req.method === 'POST') {
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
    const uid = String(body.uid || '')
      .replace(/[^a-zA-Z0-9_-]/g, '')
      .slice(0, 128);
    if (!uid) {
      return res.status(400).json({ success: false, error: 'uid requerido.' });
    }

    const lat = Number(body.lat);
    const lng = Number(body.lng);
    if (!Number.isFinite(lat) || lat < -90 || lat > 90 || !Number.isFinite(lng) || lng < -180 || lng > 180) {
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

    const record: ServerDriverPresence = {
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
      updatedAtMs: Date.now()
    };

    g.__gdDriverPresenceMap!.set(uid, record);
    return res.status(200).json({ success: true, driver: record });
  }

  return res.status(405).json({ error: 'Method not allowed' });
}
