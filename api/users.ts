import crypto from 'crypto';
import fs from 'fs';
import path from 'path';

interface BackendUserRecord {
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
const memoryUsers = new Map<string, BackendUserRecord>();
const memoryRevokedEmails = new Set<string>();
const memoryRevokedPhones = new Set<string>();

function getFirebaseApiKey(): string {
  try {
    const cfgPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (fs.existsSync(cfgPath)) {
      const parsed = JSON.parse(fs.readFileSync(cfgPath, 'utf-8'));
      return parsed.apiKey || '';
    }
  } catch {
    // Fallback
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

export default async function handler(req: any, res: any) {
  const origin = req.headers?.origin;
  if (origin) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
  }
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }

  const parsedUrl = new URL(req.url || '/api/users', 'http://localhost');
  const action = parsedUrl.searchParams.get('action') || '';

  // POST /api/users?action=register
  if (req.method === 'POST' && (action === 'register' || !action)) {
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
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

    if (memoryRevokedEmails.has(email) || memoryRevokedPhones.has(phone)) {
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
    const existing = memoryUsers.get(id);

    if (existing && existing.status === 'blocked') {
      return res.status(403).json({
        success: false,
        revoked: true,
        error: 'Cuenta suspendida por el administrador.'
      });
    }

    const record: BackendUserRecord = {
      id,
      name,
      email,
      phone,
      authProvider,
      status: 'active',
      createdAt: existing?.createdAt || now,
      updatedAt: now
    };
    memoryUsers.set(id, record);
    return res.status(200).json({ success: true, user: record });
  }

  // GET /api/users?action=status&email=...&phone=...
  if (req.method === 'GET' && action === 'status') {
    const email = normalizeEmail(parsedUrl.searchParams.get('email') || '');
    const phone = normalizePhone(parsedUrl.searchParams.get('phone') || '');
    const revoked =
      (email && memoryRevokedEmails.has(email)) ||
      (phone && memoryRevokedPhones.has(phone)) ||
      Array.from(memoryUsers.values()).some(
        (u) => ((email && u.email === email) || (phone && u.phone === phone)) && u.status === 'blocked'
      );

    return res.status(200).json({ active: !revoked, revoked });
  }

  // Admin-protected endpoints below
  const isAdmin = await verifyAdminBearerToken(req.headers?.authorization);
  if (!isAdmin) {
    return res.status(401).json({ success: false, error: 'Se requiere autenticación de administrador.' });
  }

  if (req.method === 'GET') {
    return res.status(200).json({ success: true, users: Array.from(memoryUsers.values()) });
  }

  if (req.method === 'PATCH') {
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
    const id = String(body.id || '').trim();
    const target = memoryUsers.get(id);
    if (!target) {
      return res.status(404).json({ success: false, error: 'Usuario no encontrado.' });
    }
    const nextStatus = body.status === 'blocked' ? 'blocked' : 'active';
    target.status = nextStatus;
    target.updatedAt = new Date().toISOString();
    memoryUsers.set(id, target);
    if (nextStatus === 'blocked') {
      memoryRevokedEmails.add(target.email);
      memoryRevokedPhones.add(target.phone);
    } else {
      memoryRevokedEmails.delete(target.email);
      memoryRevokedPhones.delete(target.phone);
    }
    return res.status(200).json({ success: true, user: target });
  }

  if (req.method === 'DELETE') {
    const id = String(parsedUrl.searchParams.get('id') || '').trim();
    const target = memoryUsers.get(id);
    if (target) {
      memoryRevokedEmails.add(target.email);
      memoryRevokedPhones.add(target.phone);
      memoryUsers.delete(id);
    }
    return res.status(200).json({ success: true });
  }

  return res.status(405).json({ success: false, error: 'Método no permitido.' });
}
