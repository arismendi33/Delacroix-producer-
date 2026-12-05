// Real-Time Fleet Telemetry & Driver Location Bridge
// Syncs connected drivers' GPS coordinates & delivery status to Developer Live Fleet Map

import { onAuthStateChanged } from 'firebase/auth';
import {
  auth,
  ADMIN_EMAIL,
  DriverPresenceRecord,
  DriverPresenceStatus,
  DriverVehicleType,
  upsertDriverPresenceInFirestore,
  subscribeAllDriversPresenceAdminInFirestore
} from './firebaseClient';

export type { DriverPresenceStatus, DriverVehicleType };

export interface DriverPresenceItem {
  uid: string;
  name: string;
  phone: string;
  vehicleType: DriverVehicleType;
  vehicleModel: string;
  vehiclePlate: string;
  cityArea: string;
  status: DriverPresenceStatus;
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

const CHANNEL_NAME = 'gd_driver_presence_v1';
const LOCAL_FLEET_KEY = 'gd_fleet_presence_map_v1';
const SESSION_KEY = 'gd_presence_session_id';

export function getOrCreatePresenceSessionId(): string {
  try {
    let existing = sessionStorage.getItem(SESSION_KEY);
    if (!existing) {
      existing = `sess_${Math.random().toString(36).slice(2, 10)}`;
      sessionStorage.setItem(SESSION_KEY, existing);
    }
    return existing;
  } catch {
    return 'sess_local';
  }
}

function readLocalFleetMap(): Record<string, DriverPresenceItem> {
  try {
    const raw = localStorage.getItem(LOCAL_FLEET_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, DriverPresenceItem>;
    const now = Date.now();
    const fresh: Record<string, DriverPresenceItem> = {};
    Object.values(parsed).forEach((item) => {
      if (item && item.uid && now - item.updatedAtMs < 2 * 60 * 60 * 1000) {
        fresh[item.uid] = item;
      }
    });
    return fresh;
  } catch {
    return {};
  }
}

function writeLocalFleetItem(item: DriverPresenceItem) {
  try {
    const map = readLocalFleetMap();
    map[item.uid] = item;
    localStorage.setItem(LOCAL_FLEET_KEY, JSON.stringify(map));
  } catch {
    // ignore storage limits
  }
}

let lastServerPushAt = 0;
let lastFirestorePushAt = 0;

export async function publishDriverPresence(
  item: DriverPresenceItem,
  options?: { force?: boolean }
): Promise<void> {
  const safeUid =
    (auth.currentUser?.uid || item.uid || 'driver_local')
      .replace(/[^a-zA-Z0-9_-]/g, '')
      .slice(0, 128) || 'driver_local';

  const normalized: DriverPresenceItem = {
    ...item,
    uid: safeUid,
    updatedAtMs: Date.now()
  };

  // 1. Same-browser instant sync (0ms)
  writeLocalFleetItem(normalized);
  try {
    if ('BroadcastChannel' in window) {
      const bc = new BroadcastChannel(CHANNEL_NAME);
      bc.postMessage({ type: 'presence', driver: normalized });
      bc.close();
    }
  } catch {
    // ignore
  }

  const now = Date.now();
  const force = Boolean(options?.force);

  // 2. Push to Server API (/api/drivers/presence)
  if (force || now - lastServerPushAt >= 4000) {
    lastServerPushAt = now;
    try {
      await fetch('/api/drivers/presence', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(normalized)
      });
    } catch {
      // non-blocking
    }
  }

  // 3. Push to Firestore (only when authenticated)
  if (auth.currentUser && (force || now - lastFirestorePushAt >= 7000)) {
    lastFirestorePushAt = now;
    try {
      await upsertDriverPresenceInFirestore(normalized);
    } catch {
      // handled inside firebaseClient via handleFirestoreError
    }
  }
}

export function subscribeFleetPresence(
  devPin: string,
  onDrivers: (drivers: DriverPresenceItem[]) => void
): () => void {
  const localMap = new Map<string, DriverPresenceItem>(Object.entries(readLocalFleetMap()));
  const serverMap = new Map<string, DriverPresenceItem>();
  const firestoreMap = new Map<string, DriverPresenceItem>();

  const emit = () => {
    const merged = new Map<string, DriverPresenceItem>();
    const addOrKeepNewest = (d: DriverPresenceItem) => {
      if (!d?.uid) return;
      const prev = merged.get(d.uid);
      if (!prev || d.updatedAtMs >= prev.updatedAtMs) {
        merged.set(d.uid, d);
      }
    };

    localMap.forEach(addOrKeepNewest);
    serverMap.forEach(addOrKeepNewest);
    firestoreMap.forEach(addOrKeepNewest);

    const priorityRank = (status: DriverPresenceStatus) => {
      if (status === 'in_delivery') return 0;
      if (status === 'online_available') return 1;
      return 2;
    };

    const sorted = Array.from(merged.values()).sort((a, b) => {
      const rankDiff = priorityRank(a.status) - priorityRank(b.status);
      if (rankDiff !== 0) return rankDiff;
      return b.updatedAtMs - a.updatedAtMs;
    });

    onDrivers(sorted);
  };

  emit();

  // 1. Instant BroadcastChannel & Storage listener
  let bc: BroadcastChannel | null = null;
  try {
    if ('BroadcastChannel' in window) {
      bc = new BroadcastChannel(CHANNEL_NAME);
      bc.onmessage = (ev) => {
        if (ev.data?.type === 'presence' && ev.data?.driver?.uid) {
          localMap.set(ev.data.driver.uid, ev.data.driver as DriverPresenceItem);
          emit();
        }
      };
    }
  } catch {
    // ignore
  }

  const onStorage = (e: StorageEvent) => {
    if (e.key === LOCAL_FLEET_KEY) {
      const latest = readLocalFleetMap();
      Object.values(latest).forEach((d) => localMap.set(d.uid, d));
      emit();
    }
  };
  window.addEventListener('storage', onStorage);

  // 2. Server API poll (/api/drivers/presence) every 3.5s
  const pollServer = async () => {
    try {
      const idToken = auth.currentUser ? await auth.currentUser.getIdToken() : '';
      const resp = await fetch('/api/drivers/presence', {
        headers: {
          'X-Dev-Pin': devPin || '22812',
          ...(idToken ? { Authorization: `Bearer ${idToken}` } : {})
        }
      });
      if (!resp.ok) return;
      const data = (await resp.json()) as { drivers?: DriverPresenceItem[] };
      if (Array.isArray(data.drivers)) {
        serverMap.clear();
        data.drivers.forEach((d) => serverMap.set(d.uid, d));
        emit();
      }
    } catch {
      // ignore offline failure
    }
  };
  void pollServer();
  const pollTimer = setInterval(() => void pollServer(), 3500);

  // 3. Firestore live listener (only when signed in as verified Admin)
  let unsubFs: (() => void) | null = null;
  const unsubAuth = onAuthStateChanged(auth, (fbUser) => {
    if (unsubFs) {
      unsubFs();
      unsubFs = null;
    }
    const isAdmin =
      Boolean(fbUser) &&
      fbUser?.email?.toLowerCase() === ADMIN_EMAIL &&
      fbUser?.emailVerified === true;
    if (isAdmin) {
      unsubFs = subscribeAllDriversPresenceAdminInFirestore((records: DriverPresenceRecord[]) => {
        firestoreMap.clear();
        records.forEach((r) => {
          firestoreMap.set(r.uid, {
            uid: r.uid,
            name: r.name,
            phone: r.phone,
            vehicleType: r.vehicleType,
            vehicleModel: r.vehicleModel,
            vehiclePlate: r.vehiclePlate,
            cityArea: r.cityArea,
            status: r.status,
            isOnline: r.isOnline,
            lat: r.lat,
            lng: r.lng,
            batteryLevel: r.batteryLevel,
            hasActiveOrder: r.hasActiveOrder,
            activeOrderId: r.activeOrderId,
            activeOrderPickup: r.activeOrderPickup,
            activeOrderDropoff: r.activeOrderDropoff,
            activeOrderPhase: r.activeOrderPhase,
            activeOrderPayoutUsd: r.activeOrderPayoutUsd,
            clientSessionId: r.clientSessionId,
            updatedAtMs: r.updatedAtMs
          });
        });
        emit();
      });
    } else {
      firestoreMap.clear();
      emit();
    }
  });

  return () => {
    bc?.close();
    window.removeEventListener('storage', onStorage);
    clearInterval(pollTimer);
    unsubAuth();
    if (unsubFs) unsubFs();
  };
}
