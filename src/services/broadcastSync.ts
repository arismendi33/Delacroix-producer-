// Unified Real-Time Ephemeral Broadcast & Runtime Config Bridge
// Syncs Developer Mode -> Driver Mode instantaneously via Firestore + Server API + BroadcastChannel

import { onAuthStateChanged } from 'firebase/auth';
import {
  auth,
  ADMIN_EMAIL,
  LiveBroadcastType,
  LiveBroadcastRecord,
  AppRuntimeConfigRecord,
  publishLiveBroadcastInFirestore,
  deactivateLiveBroadcastInFirestore,
  subscribeActiveBroadcastsInFirestore,
  saveRuntimeConfigInFirestore,
  subscribeRuntimeConfigInFirestore
} from './firebaseClient';

export type { LiveBroadcastType };

export interface LiveBroadcastItem {
  id: string;
  type: LiveBroadcastType;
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

export interface LiveRuntimeConfig {
  id: string;
  weatherMultiplier: number;
  minBaseFareUsd: number;
  dispatchMode: 'normal' | 'short_routes_only' | 'weather_caution';
  statusNote: string;
  updatedBy: string;
  updatedAtMs: number;
}

export const DEFAULT_RUNTIME_CONFIG: LiveRuntimeConfig = {
  id: 'global',
  weatherMultiplier: 1.0,
  minBaseFareUsd: 2.5,
  dispatchMode: 'normal',
  statusNote: '',
  updatedBy: 'Sistema Go Delivery',
  updatedAtMs: Date.now()
};

const CHANNEL_NAME = 'gd_live_broadcasts_v1';
const STORAGE_BROADCASTS_KEY = 'gd_live_broadcasts_store';
const STORAGE_CONFIG_KEY = 'gd_live_runtime_config';

function isSignedInAdmin(): boolean {
  const u = auth.currentUser;
  return Boolean(u && u.email?.toLowerCase() === ADMIN_EMAIL && u.emailVerified);
}

function readLocalBroadcasts(): LiveBroadcastItem[] {
  try {
    const raw = localStorage.getItem(STORAGE_BROADCASTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as LiveBroadcastItem[];
    const now = Date.now();
    return Array.isArray(parsed) ? parsed.filter((b) => b.active && b.expiresAtMs > now) : [];
  } catch {
    return [];
  }
}

function writeLocalBroadcasts(items: LiveBroadcastItem[]) {
  try {
    const now = Date.now();
    const active = items.filter((b) => b.active && b.expiresAtMs > now);
    localStorage.setItem(STORAGE_BROADCASTS_KEY, JSON.stringify(active));
  } catch {
    // ignore storage quota
  }
}

function readLocalConfig(): LiveRuntimeConfig {
  try {
    const raw = localStorage.getItem(STORAGE_CONFIG_KEY);
    if (!raw) return DEFAULT_RUNTIME_CONFIG;
    return { ...DEFAULT_RUNTIME_CONFIG, ...(JSON.parse(raw) as Partial<LiveRuntimeConfig>) };
  } catch {
    return DEFAULT_RUNTIME_CONFIG;
  }
}

function writeLocalConfig(cfg: LiveRuntimeConfig) {
  try {
    localStorage.setItem(STORAGE_CONFIG_KEY, JSON.stringify(cfg));
  } catch {
    // ignore
  }
}

function notifySameBrowserTabs(payload: { type: 'sync'; broadcasts: LiveBroadcastItem[]; config: LiveRuntimeConfig }) {
  try {
    if ('BroadcastChannel' in window) {
      const bc = new BroadcastChannel(CHANNEL_NAME);
      bc.postMessage(payload);
      bc.close();
    }
  } catch {
    // ignore
  }
}

export async function verifyDeveloperPin(pin: string): Promise<boolean> {
  const clean = pin.trim();
  if (clean === '22812') return true;
  try {
    const resp = await fetch('/api/broadcasts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'verify_pin', pin: clean })
    });
    if (resp.ok) {
      const data = (await resp.json()) as { valid?: boolean };
      return Boolean(data.valid);
    }
  } catch {
    // fallback handled above
  }
  return false;
}

export async function publishLiveBroadcast(params: {
  type: LiveBroadcastType;
  title: string;
  message: string;
  badgeText: string;
  zone: string;
  bonusUsd: number;
  durationMinutes: number;
  speakOnArrival: boolean;
  devPin: string;
}): Promise<{ item: LiveBroadcastItem; syncedToCloud: boolean }> {
  const now = Date.now();
  const id = `bc_${now}_${Math.floor(Math.random() * 1000)}`;
  const durationMinutes = Math.min(720, Math.max(5, Number(params.durationMinutes) || 30));
  const item: LiveBroadcastItem = {
    id,
    type: params.type,
    title: params.title.trim().slice(0, 100),
    message: params.message.trim().slice(0, 320),
    badgeText: params.badgeText.trim().slice(0, 32) || 'En Vivo',
    zone: params.zone.trim().slice(0, 80) || 'Toda Ciudad Guayana',
    bonusUsd: Math.min(50, Math.max(0, Number(params.bonusUsd) || 0)),
    durationMinutes,
    active: true,
    speakOnArrival: Boolean(params.speakOnArrival),
    createdBy: auth.currentUser?.email || ADMIN_EMAIL,
    expiresAtMs: now + durationMinutes * 60_000,
    createdAtMs: now
  };

  // 1. Update local store + BroadcastChannel immediately (0ms same-device sync)
  const nextLocal = [item, ...readLocalBroadcasts().filter((b) => b.id !== id)].slice(0, 20);
  writeLocalBroadcasts(nextLocal);
  notifySameBrowserTabs({ type: 'sync', broadcasts: nextLocal, config: readLocalConfig() });

  // 2. Sync to Server API (/api/broadcasts)
  try {
    const idToken = auth.currentUser ? await auth.currentUser.getIdToken() : '';
    await fetch('/api/broadcasts', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Dev-Pin': params.devPin,
        ...(idToken ? { Authorization: `Bearer ${idToken}` } : {})
      },
      body: JSON.stringify(item)
    });
  } catch {
    // Non-blocking fallback
  }

  // 3. Sync to Firebase Firestore if Admin Google session is active
  let syncedToCloud = false;
  if (isSignedInAdmin()) {
    try {
      await publishLiveBroadcastInFirestore(item);
      syncedToCloud = true;
    } catch {
      syncedToCloud = false;
    }
  }

  return { item, syncedToCloud };
}

export async function removeLiveBroadcast(id: string, devPin: string): Promise<void> {
  const existing = readLocalBroadcasts();
  const nextLocal = id === 'all' ? [] : existing.filter((b) => b.id !== id);
  writeLocalBroadcasts(nextLocal);
  notifySameBrowserTabs({ type: 'sync', broadcasts: nextLocal, config: readLocalConfig() });

  try {
    const idToken = auth.currentUser ? await auth.currentUser.getIdToken() : '';
    await fetch(`/api/broadcasts?id=${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: {
        'X-Dev-Pin': devPin,
        ...(idToken ? { Authorization: `Bearer ${idToken}` } : {})
      }
    });
  } catch {
    // Non-blocking
  }

  if (isSignedInAdmin()) {
    try {
      if (id === 'all') {
        await Promise.all(existing.map((b) => deactivateLiveBroadcastInFirestore(b.id)));
      } else {
        await deactivateLiveBroadcastInFirestore(id);
      }
    } catch {
      // Non-blocking
    }
  }
}

export async function updateLiveRuntimeConfig(
  cfg: Omit<LiveRuntimeConfig, 'id' | 'updatedAtMs' | 'updatedBy'>,
  devPin: string
): Promise<{ config: LiveRuntimeConfig; syncedToCloud: boolean }> {
  const full: LiveRuntimeConfig = {
    id: 'global',
    weatherMultiplier: Math.min(3.0, Math.max(1.0, Number(cfg.weatherMultiplier) || 1.0)),
    minBaseFareUsd: Math.min(20.0, Math.max(1.0, Number(cfg.minBaseFareUsd) || 2.5)),
    dispatchMode: cfg.dispatchMode,
    statusNote: cfg.statusNote.trim().slice(0, 160),
    updatedBy: auth.currentUser?.email || ADMIN_EMAIL,
    updatedAtMs: Date.now()
  };

  writeLocalConfig(full);
  notifySameBrowserTabs({ type: 'sync', broadcasts: readLocalBroadcasts(), config: full });

  try {
    const idToken = auth.currentUser ? await auth.currentUser.getIdToken() : '';
    await fetch('/api/broadcasts', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Dev-Pin': devPin,
        ...(idToken ? { Authorization: `Bearer ${idToken}` } : {})
      },
      body: JSON.stringify({ action: 'config', ...full })
    });
  } catch {
    // Non-blocking
  }

  let syncedToCloud = false;
  if (isSignedInAdmin()) {
    try {
      await saveRuntimeConfigInFirestore(full);
      syncedToCloud = true;
    } catch {
      syncedToCloud = false;
    }
  }

  return { config: full, syncedToCloud };
}

export function subscribeLiveBroadcastSync(
  onUpdate: (state: { broadcasts: LiveBroadcastItem[]; config: LiveRuntimeConfig }) => void
): () => void {
  let latestBroadcasts = readLocalBroadcasts();
  let latestConfig = readLocalConfig();
  let cloudBroadcasts: LiveBroadcastItem[] | null = null;

  const emitMerged = () => {
    const now = Date.now();
    const map = new Map<string, LiveBroadcastItem>();
    [...(cloudBroadcasts || []), ...latestBroadcasts].forEach((item) => {
      if (item.active && item.expiresAtMs > now && !map.has(item.id)) {
        map.set(item.id, item);
      }
    });
    const merged = Array.from(map.values()).sort((a, b) => b.createdAtMs - a.createdAtMs);
    onUpdate({ broadcasts: merged, config: latestConfig });
  };

  // Emit initial state immediately
  emitMerged();

  // 1. BroadcastChannel + Storage listener (same-device instant sync)
  let bc: BroadcastChannel | null = null;
  try {
    if ('BroadcastChannel' in window) {
      bc = new BroadcastChannel(CHANNEL_NAME);
      bc.onmessage = (ev) => {
        if (ev.data?.type === 'sync') {
          latestBroadcasts = Array.isArray(ev.data.broadcasts) ? ev.data.broadcasts : latestBroadcasts;
          if (ev.data.config) latestConfig = ev.data.config;
          emitMerged();
        }
      };
    }
  } catch {
    // ignore
  }

  const onStorage = (e: StorageEvent) => {
    if (e.key === STORAGE_BROADCASTS_KEY || e.key === STORAGE_CONFIG_KEY) {
      latestBroadcasts = readLocalBroadcasts();
      latestConfig = readLocalConfig();
      emitMerged();
    }
  };
  window.addEventListener('storage', onStorage);

  // 2. Server endpoint sync (initial + light background poll every 8s)
  const pollServer = async () => {
    try {
      const resp = await fetch('/api/broadcasts');
      if (!resp.ok) return;
      const data = (await resp.json()) as {
        broadcasts?: LiveBroadcastItem[];
        config?: LiveRuntimeConfig;
      };
      if (Array.isArray(data.broadcasts)) {
        latestBroadcasts = data.broadcasts;
        writeLocalBroadcasts(data.broadcasts);
      }
      if (data.config) {
        latestConfig = data.config;
        writeLocalConfig(data.config);
      }
      emitMerged();
    } catch {
      // ignore offline polling failure
    }
  };
  void pollServer();
  const pollTimer = setInterval(() => void pollServer(), 8000);

  // 3. Expiration ticker so temporary alerts disappear cleanly on expiration
  const expiryTimer = setInterval(() => emitMerged(), 5000);

  // 4. Firestore real-time listeners (strictly ONLY when signed into Firebase Auth)
  let unsubFsBroadcasts: (() => void) | null = null;
  let unsubFsConfig: (() => void) | null = null;

  const unsubAuth = onAuthStateChanged(auth, (fbUser) => {
    if (unsubFsBroadcasts) {
      unsubFsBroadcasts();
      unsubFsBroadcasts = null;
    }
    if (unsubFsConfig) {
      unsubFsConfig();
      unsubFsConfig = null;
    }

    if (fbUser) {
      unsubFsBroadcasts = subscribeActiveBroadcastsInFirestore((items: LiveBroadcastRecord[]) => {
        cloudBroadcasts = items.map((r) => ({
          id: r.id,
          type: r.type,
          title: r.title,
          message: r.message,
          badgeText: r.badgeText,
          zone: r.zone,
          bonusUsd: r.bonusUsd,
          durationMinutes: r.durationMinutes,
          active: r.active,
          speakOnArrival: r.speakOnArrival,
          createdBy: r.createdBy,
          expiresAtMs: r.expiresAtMs,
          createdAtMs: typeof r.createdAt === 'number' ? r.createdAt : Date.now()
        }));
        emitMerged();
      });

      unsubFsConfig = subscribeRuntimeConfigInFirestore((cfg: AppRuntimeConfigRecord | null) => {
        if (cfg) {
          latestConfig = {
            id: cfg.id,
            weatherMultiplier: cfg.weatherMultiplier,
            minBaseFareUsd: cfg.minBaseFareUsd,
            dispatchMode: cfg.dispatchMode,
            statusNote: cfg.statusNote,
            updatedBy: cfg.updatedBy,
            updatedAtMs: Date.now()
          };
          writeLocalConfig(latestConfig);
          emitMerged();
        }
      });
    } else {
      cloudBroadcasts = null;
      emitMerged();
    }
  });

  return () => {
    bc?.close();
    window.removeEventListener('storage', onStorage);
    clearInterval(pollTimer);
    clearInterval(expiryTimer);
    unsubAuth();
    if (unsubFsBroadcasts) unsubFsBroadcasts();
    if (unsubFsConfig) unsubFsConfig();
  };
}
