import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  User as FirebaseUser
} from 'firebase/auth';
import {
  getFirestore,
  doc,
  getDocFromServer,
  setDoc,
  updateDoc,
  deleteDoc,
  collection,
  getDocs,
  onSnapshot,
  query,
  where,
  serverTimestamp,
  Timestamp
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export const ADMIN_EMAIL = 'juanjosearismendi33@gmail.com';
export const FIREBASE_CONSOLE_DATA_URL = `https://console.firebase.google.com/project/${firebaseConfig.projectId}/firestore/databases/${firebaseConfig.firestoreDatabaseId}/data`;

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write'
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email
        })) || []
    },
    operationType,
    path
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

// Startup Firestore connectivity validation
export async function testConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

void testConnection();

export interface RegisteredUserRecord {
  uid: string;
  name: string;
  email: string;
  phone: string;
  authProvider: 'google' | 'email_sms';
  role: 'driver' | 'client' | 'admin';
  status: 'active' | 'blocked';
  createdAt?: Timestamp | string | null;
  updatedAt?: Timestamp | string | null;
}

export async function signInWithGooglePopup(): Promise<FirebaseUser> {
  const credential = await signInWithPopup(auth, googleProvider);
  return credential.user;
}

export async function signOutFirebase(): Promise<void> {
  try {
    await signOut(auth);
  } catch (err) {
    console.warn('Error al cerrar sesión Firebase:', err);
  }
}

export async function registerOrSyncUserInFirestore(params: {
  uid: string;
  name: string;
  email: string;
  phone: string;
  authProvider?: 'google' | 'email_sms';
}): Promise<RegisteredUserRecord> {
  const uid = params.uid.trim();
  const safeName = params.name.trim().slice(0, 100) || 'Socio Go';
  const safeEmail = params.email.trim().toLowerCase().slice(0, 160);
  const safePhone = params.phone.trim().slice(0, 32);
  const authProvider = params.authProvider || 'google';

  const revokedPath = `revoked_accounts/${uid}`;
  try {
    const revokedSnap = await getDocFromServer(doc(db, 'revoked_accounts', uid));
    if (revokedSnap.exists()) {
      throw new Error('ACCOUNT_REVOKED');
    }
  } catch (error) {
    if (error instanceof Error && error.message === 'ACCOUNT_REVOKED') {
      throw error;
    }
    // Missing revocation doc can surface as permission-denied on non-existent docs if not owner; handled below
  }

  const userPath = `users/${uid}`;
  try {
    const userRef = doc(db, 'users', uid);
    const existingSnap = await getDocFromServer(userRef);

    if (existingSnap.exists()) {
      const existingData = existingSnap.data() as RegisteredUserRecord;
      if (existingData.status === 'blocked') {
        throw new Error('ACCOUNT_REVOKED');
      }
      await updateDoc(userRef, {
        name: safeName,
        phone: safePhone,
        updatedAt: serverTimestamp()
      });
      return {
        ...existingData,
        name: safeName,
        phone: safePhone
      };
    }

    const payload = {
      uid,
      name: safeName,
      email: safeEmail,
      phone: safePhone,
      authProvider,
      role: 'driver' as const,
      status: 'active' as const,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    };

    await setDoc(userRef, payload);
    return {
      uid,
      name: safeName,
      email: safeEmail,
      phone: safePhone,
      authProvider,
      role: 'driver',
      status: 'active'
    };
  } catch (error) {
    if (error instanceof Error && error.message === 'ACCOUNT_REVOKED') {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, userPath);
  }
}

export function subscribeUserAccessStatus(
  uid: string,
  onRevoked: (reason: string) => void
): () => void {
  let hasSeenUserDoc = false;

  const unsubUser = onSnapshot(
    doc(db, 'users', uid),
    (snap) => {
      if (snap.exists()) {
        hasSeenUserDoc = true;
        const data = snap.data() as RegisteredUserRecord;
        if (data.status === 'blocked') {
          onRevoked('Tu acceso fue suspendido por el administrador.');
        }
      } else if (hasSeenUserDoc) {
        onRevoked('Tu cuenta fue eliminada de la base de datos.');
      }
    },
    (error) => {
      handleFirestoreError(error, OperationType.GET, `users/${uid}`);
    }
  );

  const unsubRevoked = onSnapshot(
    doc(db, 'revoked_accounts', uid),
    (snap) => {
      if (snap.exists()) {
        onRevoked('Tu cuenta fue revocada por el administrador.');
      }
    },
    (error) => {
      handleFirestoreError(error, OperationType.GET, `revoked_accounts/${uid}`);
    }
  );

  return () => {
    unsubUser();
    unsubRevoked();
  };
}

export async function fetchAllRegisteredUsers(): Promise<RegisteredUserRecord[]> {
  const path = 'users';
  try {
    const snapshot = await getDocs(collection(db, path));
    return snapshot.docs.map((d) => d.data() as RegisteredUserRecord);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function setUserBlockedStatus(
  targetUser: RegisteredUserRecord,
  blocked: boolean
): Promise<void> {
  const userPath = `users/${targetUser.uid}`;
  try {
    await updateDoc(doc(db, 'users', targetUser.uid), {
      status: blocked ? 'blocked' : 'active',
      updatedAt: serverTimestamp()
    });
    if (blocked) {
      await setDoc(doc(db, 'revoked_accounts', targetUser.uid), {
        uid: targetUser.uid,
        email: targetUser.email,
        phone: targetUser.phone,
        reason: 'Acceso bloqueado por administrador',
        revokedBy: auth.currentUser?.email || ADMIN_EMAIL,
        revokedAt: serverTimestamp()
      });
    } else {
      await deleteDoc(doc(db, 'revoked_accounts', targetUser.uid));
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, userPath);
  }
}

export async function deleteUserAndRevokeAccess(targetUser: RegisteredUserRecord): Promise<void> {
  const revokedPath = `revoked_accounts/${targetUser.uid}`;
  const userPath = `users/${targetUser.uid}`;
  try {
    await setDoc(doc(db, 'revoked_accounts', targetUser.uid), {
      uid: targetUser.uid,
      email: targetUser.email,
      phone: targetUser.phone,
      reason: 'Usuario eliminado permanentemente por administrador',
      revokedBy: auth.currentUser?.email || ADMIN_EMAIL,
      revokedAt: serverTimestamp()
    });
    await deleteDoc(doc(db, 'users', targetUser.uid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `${revokedPath} -> ${userPath}`);
  }
}

// =========================================================================
// Live Ephemeral Broadcasts & Runtime Config (Modo Desarrollador -> Entregador)
// =========================================================================

export type LiveBroadcastType = 'weather_rain' | 'promo_bonus' | 'urgency_notice' | 'zone_alert';

export interface LiveBroadcastRecord {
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
  createdAt?: Timestamp | string | null;
  updatedAt?: Timestamp | string | null;
}

export interface AppRuntimeConfigRecord {
  id: string;
  weatherMultiplier: number;
  minBaseFareUsd: number;
  dispatchMode: 'normal' | 'short_routes_only' | 'weather_caution';
  statusNote: string;
  updatedBy: string;
  updatedAt?: Timestamp | string | null;
}

export async function publishLiveBroadcastInFirestore(
  input: Omit<LiveBroadcastRecord, 'createdAt' | 'updatedAt'>
): Promise<void> {
  const path = `live_broadcasts/${input.id}`;
  try {
    await setDoc(doc(db, 'live_broadcasts', input.id), {
      id: input.id.slice(0, 128),
      type: input.type,
      title: input.title.trim().slice(0, 100),
      message: input.message.trim().slice(0, 320),
      badgeText: input.badgeText.trim().slice(0, 32),
      zone: input.zone.trim().slice(0, 80),
      bonusUsd: Math.min(50, Math.max(0, Number(input.bonusUsd) || 0)),
      durationMinutes: Math.min(720, Math.max(5, Number(input.durationMinutes) || 30)),
      active: Boolean(input.active),
      speakOnArrival: Boolean(input.speakOnArrival),
      createdBy: (auth.currentUser?.email || input.createdBy || ADMIN_EMAIL).slice(0, 160),
      expiresAtMs: Number(input.expiresAtMs),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deactivateLiveBroadcastInFirestore(id: string): Promise<void> {
  const path = `live_broadcasts/${id}`;
  try {
    await deleteDoc(doc(db, 'live_broadcasts', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function subscribeActiveBroadcastsInFirestore(
  onData: (items: LiveBroadcastRecord[]) => void
): () => void {
  const path = 'live_broadcasts';
  const q = query(collection(db, path), where('active', '==', true));
  return onSnapshot(
    q,
    (snapshot) => {
      const now = Date.now();
      const items = snapshot.docs
        .map((d) => d.data() as LiveBroadcastRecord)
        .filter((item) => item.active && item.expiresAtMs > now);
      onData(items);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function saveRuntimeConfigInFirestore(
  cfg: Omit<AppRuntimeConfigRecord, 'updatedAt'>
): Promise<void> {
  const path = `app_runtime_config/${cfg.id || 'global'}`;
  try {
    await setDoc(doc(db, 'app_runtime_config', cfg.id || 'global'), {
      id: (cfg.id || 'global').slice(0, 64),
      weatherMultiplier: Math.min(3.0, Math.max(1.0, Number(cfg.weatherMultiplier) || 1.0)),
      minBaseFareUsd: Math.min(20.0, Math.max(1.0, Number(cfg.minBaseFareUsd) || 2.5)),
      dispatchMode: cfg.dispatchMode,
      statusNote: (cfg.statusNote || '').trim().slice(0, 160),
      updatedBy: (auth.currentUser?.email || cfg.updatedBy || ADMIN_EMAIL).slice(0, 160),
      updatedAt: serverTimestamp()
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function subscribeRuntimeConfigInFirestore(
  onData: (cfg: AppRuntimeConfigRecord | null) => void
): () => void {
  const path = 'app_runtime_config/global';
  return onSnapshot(
    doc(db, 'app_runtime_config', 'global'),
    (snap) => {
      if (snap.exists()) {
        onData(snap.data() as AppRuntimeConfigRecord);
      } else {
        onData(null);
      }
    },
    (error) => {
      handleFirestoreError(error, OperationType.GET, path);
    }
  );
}

// =========================================================================
// Live Fleet Telemetry (Connected Drivers & Active Delivery Status)
// =========================================================================

export type DriverPresenceStatus = 'online_available' | 'in_delivery' | 'offline_paused';
export type DriverVehicleType = 'moto' | 'bici' | 'caminando' | 'auto' | 'furgon';

export interface DriverPresenceRecord {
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
  updatedAt?: Timestamp | string | null;
}

export async function upsertDriverPresenceInFirestore(
  input: Omit<DriverPresenceRecord, 'updatedAt'>
): Promise<void> {
  const currentUid = auth.currentUser?.uid;
  if (!currentUid) return;
  const safeUid = currentUid.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
  const path = `driver_presence/${safeUid}`;
  const clampedLat = Math.min(90, Math.max(-90, Number(input.lat) || 8.2965));
  const clampedLng = Math.min(180, Math.max(-180, Number(input.lng) || -62.7315));
  const safeVehicle: DriverVehicleType =
    input.vehicleType === 'bici' ||
    input.vehicleType === 'caminando' ||
    input.vehicleType === 'auto' ||
    input.vehicleType === 'furgon'
      ? input.vehicleType
      : 'moto';

  try {
    await setDoc(doc(db, 'driver_presence', safeUid), {
      uid: safeUid,
      name: (input.name || 'Socio Go').trim().slice(0, 100),
      phone: (input.phone || '').trim().slice(0, 32),
      vehicleType: safeVehicle,
      vehicleModel: (input.vehicleModel || '').trim().slice(0, 80),
      vehiclePlate: (input.vehiclePlate || '').trim().slice(0, 24),
      cityArea: (input.cityArea || 'Ciudad Guayana').trim().slice(0, 80),
      status: input.status,
      isOnline: Boolean(input.isOnline),
      lat: clampedLat,
      lng: clampedLng,
      batteryLevel: Math.min(100, Math.max(0, Math.round(Number(input.batteryLevel) || 0))),
      hasActiveOrder: Boolean(input.hasActiveOrder),
      activeOrderId: (input.activeOrderId || '').trim().slice(0, 64),
      activeOrderPickup: (input.activeOrderPickup || '').trim().slice(0, 120),
      activeOrderDropoff: (input.activeOrderDropoff || '').trim().slice(0, 120),
      activeOrderPhase: Math.min(4, Math.max(0, Math.round(Number(input.activeOrderPhase) || 0))),
      activeOrderPayoutUsd: Math.min(1000, Math.max(0, Number(input.activeOrderPayoutUsd) || 0)),
      clientSessionId: (input.clientSessionId || safeUid).trim().slice(0, 64),
      updatedAtMs: Math.max(1, Number(input.updatedAtMs) || Date.now()),
      updatedAt: serverTimestamp()
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function subscribeAllDriversPresenceAdminInFirestore(
  onData: (drivers: DriverPresenceRecord[]) => void
): () => void {
  const path = 'driver_presence';
  return onSnapshot(
    collection(db, path),
    (snapshot) => {
      const items = snapshot.docs.map((d) => d.data() as DriverPresenceRecord);
      onData(items);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}
