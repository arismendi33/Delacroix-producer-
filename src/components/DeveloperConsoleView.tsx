import React, { useState, useEffect, useCallback } from 'react';
import {
  CloudRain,
  Zap,
  AlertTriangle,
  Megaphone,
  Send,
  Trash2,
  Sliders,
  Users,
  Code2,
  ArrowLeft,
  Clock,
  CheckCircle2,
  RefreshCw,
  ExternalLink,
  Copy,
  Check,
  Search,
  Ban,
  Download,
  Smartphone,
  Activity,
  Volume2,
  PlusCircle,
  ShieldAlert,
  MapPin
} from 'lucide-react';
import { DriverOrder } from '../types';
import {
  LiveBroadcastItem,
  LiveBroadcastType,
  LiveRuntimeConfig,
  publishLiveBroadcast,
  removeLiveBroadcast,
  updateLiveRuntimeConfig
} from '../services/broadcastSync';
import {
  DriverPresenceItem,
  subscribeFleetPresence
} from '../services/driverPresenceSync';
import { DeveloperFleetMap } from './DeveloperFleetMap';
import {
  auth,
  ADMIN_EMAIL,
  FIREBASE_CONSOLE_DATA_URL,
  RegisteredUserRecord,
  signInWithGooglePopup,
  fetchAllRegisteredUsers,
  setUserBlockedStatus,
  deleteUserAndRevokeAccess
} from '../services/firebaseClient';
import { GoogleLogoSvg } from './BrandSvgIcons';
import { soundEngine } from '../utils/soundEffects';
import { downloadVerifiedProjectZip } from '../utils/zipDownloader';
import { checkForOtaUpdates, APP_VERSION } from '../utils/otaManager';
import { PWAInstallButton } from './PWAInstallButton';
import { VercelExportModal } from './VercelExportModal';
import { ApkDownloadModal } from './ApkDownloadModal';

interface DeveloperConsoleViewProps {
  devPin: string;
  broadcasts: LiveBroadcastItem[];
  runtimeConfig: LiveRuntimeConfig;
  exchangeRate: number;
  onExitDeveloperMode: () => void;
  onDispatchTestOrder: (order: DriverOrder) => void;
  onOpenVoicePicker?: () => void;
}

type DevTab = 'fleet_map' | 'broadcasts' | 'operations' | 'users' | 'api_apk';

const PRESETS: Array<{
  id: string;
  label: string;
  type: LiveBroadcastType;
  badgeText: string;
  title: string;
  message: string;
  bonusUsd: number;
  durationMinutes: number;
}> = [
  {
    id: 'rain',
    label: 'Lluvia Fuerte',
    type: 'weather_rain',
    badgeText: 'Alerta Lluvia',
    title: 'Lluvia intensa en Ciudad Guayana',
    message:
      'Precipitación activa en Puerto Ordaz y San Félix. Maneja con precaución y recibe bono temporal por lluvia en cada entrega.',
    bonusUsd: 1.5,
    durationMinutes: 60
  },
  {
    id: 'flash',
    label: 'Bono Hora Pico',
    type: 'promo_bonus',
    badgeText: 'Promo Flash',
    title: 'Bono temporal de alta demanda',
    message:
      'Alta cantidad de pedidos en Alta Vista y Unare. Cada carrera completada recibe bono extra momentáneo.',
    bonusUsd: 1.0,
    durationMinutes: 45
  },
  {
    id: 'traffic',
    label: 'Vía / Desvío',
    type: 'zone_alert',
    badgeText: 'Aviso Vial',
    title: 'Tráfico o vía cerrada temporal',
    message:
      'Se reporta retención temporal en avenida principal. Toma rutas alternas para llegar sin retrasos a la casa del cliente.',
    bonusUsd: 0,
    durationMinutes: 30
  },
  {
    id: 'custom',
    label: 'Mensaje Libre',
    type: 'urgency_notice',
    badgeText: 'Aviso En Vivo',
    title: 'Comunicado temporal del equipo',
    message: '',
    bonusUsd: 0,
    durationMinutes: 30
  }
];

export const DeveloperConsoleView: React.FC<DeveloperConsoleViewProps> = ({
  devPin,
  broadcasts,
  runtimeConfig,
  exchangeRate,
  onExitDeveloperMode,
  onDispatchTestOrder,
  onOpenVoicePicker
}) => {
  const [activeTab, setActiveTab] = useState<DevTab>('fleet_map');
  const [fleetDrivers, setFleetDrivers] = useState<DriverPresenceItem[]>([]);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  useEffect(() => {
    const unsub = subscribeFleetPresence(devPin, (list) => {
      setFleetDrivers(list);
    });
    return unsub;
  }, [devPin]);

  // Tab 1: Ephemeral Broadcast Composer
  const [bcType, setBcType] = useState<LiveBroadcastType>('weather_rain');
  const [bcBadge, setBcBadge] = useState('Alerta Lluvia');
  const [bcTitle, setBcTitle] = useState('Lluvia intensa en Ciudad Guayana');
  const [bcMessage, setBcMessage] = useState(
    'Precipitación activa en Puerto Ordaz y San Félix. Maneja con precaución y recibe bono temporal por lluvia en cada entrega.'
  );
  const [bcZone, setBcZone] = useState('Toda Ciudad Guayana');
  const [bcBonus, setBcBonus] = useState('1.5');
  const [bcDuration, setBcDuration] = useState(60);
  const [bcSpeak, setBcSpeak] = useState(true);
  const [sendingBc, setSendingBc] = useState(false);

  // Tab 2: Runtime Operations State
  const [weatherMult, setWeatherMult] = useState(runtimeConfig.weatherMultiplier);
  const [minFare, setMinFare] = useState(runtimeConfig.minBaseFareUsd);
  const [dispatchMode, setDispatchMode] = useState<LiveRuntimeConfig['dispatchMode']>(
    runtimeConfig.dispatchMode
  );
  const [statusNote, setStatusNote] = useState(runtimeConfig.statusNote);
  const [savingConfig, setSavingConfig] = useState(false);

  // Tab 3: Firebase Users Management
  const [users, setUsers] = useState<RegisteredUserRecord[]>([]);
  const [usersLoading, setUsersLoading] = useState(false);
  const [userSearch, setUserSearch] = useState('');
  const [usersError, setUsersError] = useState('');
  const [confirmDeleteUid, setConfirmDeleteUid] = useState<string | null>(null);
  const [isAdminAuthed, setIsAdminAuthed] = useState<boolean>(
    auth.currentUser?.email?.toLowerCase() === ADMIN_EMAIL && Boolean(auth.currentUser?.emailVerified)
  );

  // Tab 4: API Tester, Order Dispatch & APK/Dual Links
  const [testStore, setTestStore] = useState('Burger King Alta Vista');
  const [testDropoff, setTestDropoff] = useState('Urb. Los Olivos, Puerto Ordaz');
  const [testPayout, setTestPayout] = useState('4.80');
  const [apiResults, setApiResults] = useState<Record<string, string>>({});
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [downloadingZip, setDownloadingZip] = useState(false);
  const [zipFeedback, setZipFeedback] = useState<string | null>(null);
  const [isExportModalOpen, setIsExportModalOpen] = useState(false);
  const [isApkModalOpen, setIsApkModalOpen] = useState(false);
  const [otaMessage, setOtaMessage] = useState<string | null>(null);

  useEffect(() => {
    setWeatherMult(runtimeConfig.weatherMultiplier);
    setMinFare(runtimeConfig.minBaseFareUsd);
    setDispatchMode(runtimeConfig.dispatchMode);
    setStatusNote(runtimeConfig.statusNote);
  }, [runtimeConfig]);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3800);
  };

  const handleDownloadFullUpdate = async () => {
    if (downloadingZip) return;
    soundEngine.unlock();
    soundEngine.playAdvanceChime();
    setDownloadingZip(true);
    setZipFeedback(null);
    const r = await downloadVerifiedProjectZip('Go-delivery-A1.zip');
    setDownloadingZip(false);
    const msg = r.ok
      ? `Toda la actualización descargada (${r.sizeMb || ''} MB) en Go-delivery-A1.zip.`
      : r.error || 'Error al descargar el paquete de actualización.';
    setZipFeedback(msg);
    showToast(msg);
  };

  const handleApplyPreset = (preset: (typeof PRESETS)[number]) => {
    soundEngine.vibrate(12);
    setBcType(preset.type);
    setBcBadge(preset.badgeText);
    setBcTitle(preset.title);
    setBcMessage(preset.message);
    setBcBonus(String(preset.bonusUsd));
    setBcDuration(preset.durationMinutes);
  };

  const handleSendBroadcast = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bcTitle.trim() || !bcMessage.trim()) {
      showToast('Escribe título y mensaje temporal.');
      return;
    }
    setSendingBc(true);
    soundEngine.unlock();
    try {
      const res = await publishLiveBroadcast({
        type: bcType,
        title: bcTitle,
        message: bcMessage,
        badgeText: bcBadge,
        zone: bcZone,
        bonusUsd: Number(bcBonus) || 0,
        durationMinutes: bcDuration,
        speakOnArrival: bcSpeak,
        devPin
      });
      soundEngine.playAdvanceChime();
      showToast(
        res.syncedToCloud
          ? 'Enviado en vivo a todos los entregadores (Nube + Local).'
          : 'Enviado al instante en modo entregador local/servidor.'
      );
    } finally {
      setSendingBc(false);
    }
  };

  const handleDeleteBroadcast = async (id: string) => {
    soundEngine.vibrate(15);
    await removeLiveBroadcast(id, devPin);
    showToast(id === 'all' ? 'Todos los avisos temporales eliminados.' : 'Aviso retirado al instante.');
  };

  const handleSaveRuntimeConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingConfig(true);
    soundEngine.unlock();
    try {
      const res = await updateLiveRuntimeConfig(
        {
          weatherMultiplier: weatherMult,
          minBaseFareUsd: minFare,
          dispatchMode,
          statusNote
        },
        devPin
      );
      soundEngine.playAdvanceChime();
      showToast(
        res.syncedToCloud
          ? 'Tarifa y estado operativo actualizados en Firebase.'
          : 'Configuración operativa aplicada en vivo.'
      );
    } finally {
      setSavingConfig(false);
    }
  };

  const loadUsers = useCallback(async () => {
    const current = auth.currentUser;
    const isAdmin =
      Boolean(current) &&
      current?.email?.toLowerCase() === ADMIN_EMAIL &&
      current?.emailVerified === true;
    setIsAdminAuthed(isAdmin);
    if (!isAdmin || !current) return;

    setUsersLoading(true);
    setUsersError('');
    try {
      const firestoreUsers = await fetchAllRegisteredUsers();
      const map = new Map<string, RegisteredUserRecord>();
      firestoreUsers.forEach((u) => map.set(u.uid, u));
      try {
        const idToken = await current.getIdToken();
        const resp = await fetch('/api/users', {
          headers: { Authorization: `Bearer ${idToken}` }
        });
        if (resp.ok) {
          const data = await resp.json();
          if (Array.isArray(data.users)) {
            data.users.forEach((bu: any) => {
              if (!map.has(bu.id)) {
                map.set(bu.id, {
                  uid: bu.id,
                  name: bu.name,
                  email: bu.email,
                  phone: bu.phone,
                  authProvider: bu.authProvider || 'email_sms',
                  role: 'driver',
                  status: bu.status || 'active'
                });
              }
            });
          }
        }
      } catch {
        // non-blocking
      }
      setUsers(Array.from(map.values()));
    } catch (err) {
      setUsersError(err instanceof Error ? err.message : 'Error cargando usuarios.');
    } finally {
      setUsersLoading(false);
    }
  }, []);

  useEffect(() => {
    if (activeTab === 'users') {
      void loadUsers();
    }
  }, [activeTab, loadUsers]);

  const handleGoogleAdminAuth = async () => {
    soundEngine.unlock();
    setUsersError('');
    try {
      const user = await signInWithGooglePopup();
      const ok = user.email?.toLowerCase() === ADMIN_EMAIL && user.emailVerified;
      setIsAdminAuthed(ok);
      if (!ok) {
        setUsersError(`Usa la cuenta administradora (${ADMIN_EMAIL}) para sincronizar en la nube.`);
        return;
      }
      showToast('Sesión Google Admin conectada a Firebase.');
      await loadUsers();
    } catch (err) {
      setUsersError(err instanceof Error ? err.message : 'Error al iniciar sesión.');
    }
  };

  const handleToggleBlock = async (u: RegisteredUserRecord) => {
    soundEngine.unlock();
    const nextBlocked = u.status !== 'blocked';
    await setUserBlockedStatus(u, nextBlocked);
    showToast(nextBlocked ? `Bloqueado: ${u.email}` : `Reactivado: ${u.email}`);
    await loadUsers();
  };

  const handleDeleteUser = async (u: RegisteredUserRecord) => {
    soundEngine.unlock();
    await deleteUserAndRevokeAccess(u);
    setConfirmDeleteUid(null);
    showToast(`Usuario ${u.email} eliminado y acceso revocado.`);
    await loadUsers();
  };

  const handleDispatchOrder = (e: React.FormEvent) => {
    e.preventDefault();
    const payoutUsd = Math.max(1.5, Number(testPayout) || 4.5);
    const id = `DEV-${Math.floor(1000 + Math.random() * 9000)}`;
    const order: DriverOrder = {
      id,
      createdAt: 'Justo ahora (Dev)',
      status: 'available',
      distanceKm: 3.8,
      estimatedMinutes: 14,
      payoutUsd,
      payoutVes: Math.round(payoutUsd * exchangeRate),
      packageType: 'Bolsa térmica sellada',
      clientName: 'Cliente de Prueba',
      clientPhone: '+58 412-5556677',
      paymentType: 'Pago Móvil',
      pickup: {
        title: testStore.trim() || 'Comercio Prueba Guayana',
        address: 'Av. Guayana, Alta Vista, Puerto Ordaz',
        contactName: 'Despacho Rápido',
        contactPhone: '+58 414-0001122',
        coords: { lat: 8.2975, lng: -62.734 }
      },
      dropoff: {
        title: 'Cliente Destino',
        address: testDropoff.trim() || 'Urb. Los Olivos, Puerto Ordaz',
        contactName: 'Cliente de Prueba',
        contactPhone: '+58 412-5556677',
        coords: { lat: 8.284, lng: -62.721 }
      },
      notesForDriver: 'Pedido despachado desde Modo Desarrollador',
      securityPin: String(Math.floor(1000 + Math.random() * 9000)),
      isPriority: true
    };
    soundEngine.playNewOrderAlert();
    onDispatchTestOrder(order);
    showToast(`Pedido #${id} enviado a Modo Entregador.`);
  };

  const testEndpoint = async (key: string, url: string, init?: RequestInit) => {
    const start = performance.now();
    try {
      const resp = await fetch(url, init);
      const ms = Math.round(performance.now() - start);
      setApiResults((prev) => ({
        ...prev,
        [key]: `HTTP ${resp.status} · ${ms} ms`
      }));
    } catch {
      setApiResults((prev) => ({ ...prev, [key]: 'Error de red' }));
    }
  };

  const copyText = (key: string, value: string) => {
    navigator.clipboard?.writeText(value);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2000);
  };

  const baseUrl = typeof window !== 'undefined' ? window.location.origin : '';
  const driverAppUrl = `${baseUrl}/?mode=driver`;
  const devAppUrl = `${baseUrl}/?mode=dev`;

  const filteredUsers = users.filter((u) => {
    const q = userSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      u.name.toLowerCase().includes(q) ||
      u.email.toLowerCase().includes(q) ||
      u.phone.toLowerCase().includes(q)
    );
  });

  return (
    <div className="min-h-[100dvh] w-full bg-[#06080e] text-slate-100 flex flex-col">
      {/* Top Developer Console Bar */}
      <header className="sticky top-0 z-30 bg-[#0b0f19]/95 backdrop-blur-md border-b border-white/10 px-3.5 sm:px-6 py-3">
        <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <img
              src="/icon-dev.svg"
              alt="Go Delivery Desarrollador"
              className="w-9 h-9 rounded-xl shrink-0 border border-[#FFD600]/60"
            />
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="text-sm sm:text-base font-black tracking-tight truncate">
                  Go Delivery · Modo Desarrollador
                </h1>
                <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 shrink-0">
                  PIN 22812
                </span>
              </div>
              <p className="text-[11px] text-slate-400 truncate">
                Mapa flota en vivo, mensajes temporales, tarifas y recursos API
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={downloadingZip}
              onClick={() => void handleDownloadFullUpdate()}
              title="Descargar toda la actualización completa (.ZIP) para GitHub, Vercel y APK"
              className="h-9 px-3.5 rounded-xl bg-[#FFD600] hover:bg-amber-300 text-slate-950 text-xs font-black inline-flex items-center gap-1.5 shadow-md shadow-amber-500/20 cursor-pointer active:scale-95 transition disabled:opacity-60"
            >
              <Download className={`w-3.5 h-3.5 ${downloadingZip ? 'animate-bounce' : ''}`} />
              <span className="hidden sm:inline">
                {downloadingZip ? 'Empaquetando...' : 'Descargar toda la actualización'}
              </span>
              <span className="sm:hidden">
                {downloadingZip ? 'Bajando...' : 'Descargar Actualización'}
              </span>
            </button>

            {onOpenVoicePicker && (
              <button
                type="button"
                onClick={onOpenVoicePicker}
                className="h-9 px-3 rounded-xl bg-orange-500/20 hover:bg-orange-500/30 border border-orange-500/40 text-orange-300 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Volume2 className="w-3.5 h-3.5" />
                <span>Voces</span>
              </button>
            )}

            <PWAInstallButton mode="dev" compact className="hidden sm:inline-flex" />

            {!isAdminAuthed ? (
              <button
                type="button"
                onClick={() => void handleGoogleAdminAuth()}
                className="h-9 px-3 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <GoogleLogoSvg className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Sincronizar Nube</span>
                <span className="sm:hidden">Nube</span>
              </button>
            ) : (
              <span className="h-9 px-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-[11px] font-bold inline-flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Nube Conectada</span>
              </span>
            )}

            <button
              type="button"
              onClick={onExitDeveloperMode}
              className="h-9 px-3.5 rounded-xl bg-gradient-to-r from-[#FF3700] to-[#FF6A00] text-white text-xs font-black inline-flex items-center gap-1.5 cursor-pointer active:scale-95 transition"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Modo Entregador</span>
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="max-w-6xl mx-auto mt-3 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          {[
            { id: 'fleet_map' as DevTab, label: 'Mapa Flota en Vivo', icon: MapPin },
            { id: 'broadcasts' as DevTab, label: 'Alertas y Promos', icon: Megaphone },
            { id: 'operations' as DevTab, label: 'Tarifas y Clima', icon: Sliders },
            { id: 'users' as DevTab, label: 'Usuarios DB', icon: Users },
            { id: 'api_apk' as DevTab, label: 'API, Pedidos y App', icon: Code2 }
          ].map((t) => {
            const Icon = t.icon;
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  soundEngine.vibrate(10);
                  setActiveTab(t.id);
                }}
                className={`h-9 px-3.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 shrink-0 transition cursor-pointer ${
                  active
                    ? 'bg-white text-slate-950'
                    : 'bg-white/[0.05] text-slate-300 hover:bg-white/10'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{t.label}</span>
                {t.id === 'fleet_map' && fleetDrivers.length > 0 && (
                  <span className="px-1.5 py-0.2 rounded bg-cyan-500 text-slate-950 text-[10px] font-mono font-black">
                    {fleetDrivers.length}
                  </span>
                )}
                {t.id === 'broadcasts' && broadcasts.length > 0 && (
                  <span className="px-1.5 py-0.2 rounded bg-emerald-500 text-slate-950 text-[10px] font-mono font-black">
                    {broadcasts.length}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </header>

      <main
        style={{ paddingBottom: 'calc(3.5rem + var(--sab-cta, 44px))' }}
        className="flex-1 max-w-6xl w-full mx-auto px-3.5 sm:px-6 py-5 space-y-5"
      >
        {toastMsg && (
          <div className="p-3 rounded-2xl bg-emerald-500/15 border border-emerald-500/35 text-emerald-300 text-xs font-bold flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{toastMsg}</span>
          </div>
        )}

        {/* TAB 0: REAL-TIME FLEET MAP */}
        {activeTab === 'fleet_map' && <DeveloperFleetMap drivers={fleetDrivers} />}

        {/* TAB 1: EPHEMERAL BROADCASTS & PROMOS */}
        {activeTab === 'broadcasts' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            <form
              onSubmit={handleSendBroadcast}
              className="lg:col-span-7 p-4 sm:p-5 rounded-3xl bg-[#0e1320] border border-white/10 space-y-4"
            >
              <div className="space-y-1">
                <h2 className="text-sm sm:text-base font-black">
                  Enviar Mensaje o Promo Momentánea al Entregador
                </h2>
                <p className="text-xs text-slate-400">
                  Aparece al instante en la app de los repartidores y se elimina solo al cumplirse el tiempo (no queda fijo).
                </p>
              </div>

              {/* Quick Scenario Presets */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {PRESETS.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => handleApplyPreset(p)}
                    className={`p-2.5 rounded-2xl border text-left transition cursor-pointer ${
                      bcType === p.type
                        ? 'bg-[#FF6A00]/15 border-[#FF6A00]/50 text-white'
                        : 'bg-white/[0.03] border-white/10 text-slate-300 hover:bg-white/[0.06]'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 text-xs font-bold">
                      {p.type === 'weather_rain' && <CloudRain className="w-3.5 h-3.5 text-sky-400" />}
                      {p.type === 'promo_bonus' && <Zap className="w-3.5 h-3.5 text-emerald-400" />}
                      {p.type === 'zone_alert' && <AlertTriangle className="w-3.5 h-3.5 text-amber-400" />}
                      {p.type === 'urgency_notice' && <Megaphone className="w-3.5 h-3.5 text-orange-400" />}
                      <span className="truncate">{p.label}</span>
                    </div>
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-slate-400">Etiqueta corta</label>
                  <input
                    type="text"
                    maxLength={32}
                    value={bcBadge}
                    onChange={(e) => setBcBadge(e.target.value)}
                    className="w-full h-10 rounded-xl bg-black/40 border border-white/15 px-3 text-xs text-white focus:border-[#FF6A00] focus:outline-none"
                    placeholder="Ej. Alerta Lluvia"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-slate-400">Zona afectada</label>
                  <input
                    type="text"
                    maxLength={80}
                    value={bcZone}
                    onChange={(e) => setBcZone(e.target.value)}
                    className="w-full h-10 rounded-xl bg-black/40 border border-white/15 px-3 text-xs text-white focus:border-[#FF6A00] focus:outline-none"
                    placeholder="Toda Ciudad Guayana"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-400">Título del aviso</label>
                <input
                  type="text"
                  maxLength={100}
                  value={bcTitle}
                  onChange={(e) => setBcTitle(e.target.value)}
                  className="w-full h-10 rounded-xl bg-black/40 border border-white/15 px-3 text-xs text-white focus:border-[#FF6A00] focus:outline-none"
                  placeholder="Ej. Lluvia fuerte - Bono activo"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-400">
                  Mensaje instantáneo para entregadores
                </label>
                <textarea
                  rows={3}
                  maxLength={320}
                  value={bcMessage}
                  onChange={(e) => setBcMessage(e.target.value)}
                  className="w-full rounded-xl bg-black/40 border border-white/15 p-3 text-xs text-white focus:border-[#FF6A00] focus:outline-none resize-none"
                  placeholder="Escribe el aviso momentáneo o promoción..."
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-slate-400">
                    Bono temporal por carrera ($ USD)
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="50"
                    step="0.25"
                    value={bcBonus}
                    onChange={(e) => setBcBonus(e.target.value)}
                    className="w-full h-10 rounded-xl bg-black/40 border border-white/15 px-3 text-xs font-mono text-white focus:border-[#FF6A00] focus:outline-none"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-slate-400">
                    Duración temporal (auto-expira)
                  </label>
                  <select
                    value={bcDuration}
                    onChange={(e) => setBcDuration(Number(e.target.value))}
                    className="w-full h-10 rounded-xl bg-black/40 border border-white/15 px-3 text-xs text-white focus:border-[#FF6A00] focus:outline-none"
                  >
                    <option value={15}>15 minutos</option>
                    <option value={30}>30 minutos</option>
                    <option value={60}>1 hora</option>
                    <option value={120}>2 horas</option>
                    <option value={240}>4 horas</option>
                  </select>
                </div>
              </div>

              <label className="flex items-center gap-2.5 text-xs text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={bcSpeak}
                  onChange={(e) => setBcSpeak(e.target.checked)}
                  className="w-4 h-4 accent-[#FF6A00] rounded"
                />
                <Volume2 className="w-4 h-4 text-[#FF6A00] shrink-0" />
                <span>Leer automáticamente con la voz femenina al llegar al entregador</span>
              </label>

              <button
                type="submit"
                disabled={sendingBc}
                className="w-full h-11 rounded-2xl bg-gradient-to-r from-[#FF3700] to-[#FFAE00] text-white text-xs sm:text-sm font-black flex items-center justify-center gap-2 shadow-lg cursor-pointer active:scale-[0.98] transition disabled:opacity-60"
              >
                <Send className="w-4 h-4" />
                <span>{sendingBc ? 'Enviando...' : 'Enviar al Instante a Modo Entregador'}</span>
              </button>
            </form>

            {/* Right: Currently Live Ephemeral Broadcasts */}
            <div className="lg:col-span-5 p-4 sm:p-5 rounded-3xl bg-[#0e1320] border border-white/10 space-y-3.5">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-black">Activos Ahora ({broadcasts.length})</h3>
                  <p className="text-[11px] text-slate-400">
                    Visibles en este momento en Modo Entregador
                  </p>
                </div>
                {broadcasts.length > 0 && (
                  <button
                    type="button"
                    onClick={() => void handleDeleteBroadcast('all')}
                    className="h-8 px-2.5 rounded-xl bg-rose-500/15 border border-rose-500/35 text-rose-400 text-[11px] font-bold cursor-pointer"
                  >
                    Quitar Todos
                  </button>
                )}
              </div>

              {broadcasts.length === 0 ? (
                <div className="py-10 px-4 rounded-2xl border border-dashed border-white/10 text-center space-y-1.5">
                  <Megaphone className="w-7 h-7 text-slate-500 mx-auto" />
                  <p className="text-xs font-bold text-slate-400">
                    No hay mensajes momentáneos activos
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Envía uno desde el formulario y aparecerá de inmediato.
                  </p>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {broadcasts.map((item) => {
                    const minsLeft = Math.max(
                      1,
                      Math.ceil((item.expiresAtMs - Date.now()) / 60_000)
                    );
                    return (
                      <div
                        key={item.id}
                        className="p-3.5 rounded-2xl bg-black/35 border border-white/10 space-y-2"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center flex-wrap gap-1.5">
                            <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded bg-white/10 text-orange-300">
                              {item.badgeText}
                            </span>
                            {item.bonusUsd > 0 && (
                              <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-400">
                                +${item.bonusUsd.toFixed(2)}
                              </span>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() => void handleDeleteBroadcast(item.id)}
                            className="p-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 text-rose-400 cursor-pointer shrink-0"
                            title="Quitar ahora"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <p className="text-xs font-bold text-white">{item.title}</p>
                        <p className="text-[11px] text-slate-300 leading-relaxed">{item.message}</p>

                        <div className="flex items-center justify-between text-[10px] text-slate-400 font-mono">
                          <span>{item.zone}</span>
                          <span className="inline-flex items-center gap-1">
                            <Clock className="w-3 h-3" /> {minsLeft}m restantes
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 2: LIVE OPERATIONS & SURGE CONFIG */}
        {activeTab === 'operations' && (
          <form
            onSubmit={handleSaveRuntimeConfig}
            className="max-w-2xl p-5 rounded-3xl bg-[#0e1320] border border-white/10 space-y-4"
          >
            <div className="space-y-1">
              <h2 className="text-base font-black">Control Operativo y Multiplicador por Clima</h2>
              <p className="text-xs text-slate-400">
                Ajusta en caliente tarifas base, multiplicador por lluvia/demanda y estado de despacho.
              </p>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs font-bold">
                <span>Multiplicador de Tarifa (Lluvia / Demanda)</span>
                <span className="font-mono text-emerald-400">{weatherMult.toFixed(2)}x</span>
              </div>
              <div className="grid grid-cols-4 gap-2">
                {[1.0, 1.25, 1.5, 2.0].map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setWeatherMult(m)}
                    className={`h-10 rounded-xl font-mono text-xs font-black border cursor-pointer transition ${
                      weatherMult === m
                        ? 'bg-emerald-500 text-slate-950 border-emerald-400'
                        : 'bg-black/40 border-white/15 text-slate-300'
                    }`}
                  >
                    {m.toFixed(2)}x
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-400">
                  Tarifa Mínima Base ($ USD)
                </label>
                <input
                  type="number"
                  min="1"
                  max="20"
                  step="0.25"
                  value={minFare}
                  onChange={(e) => setMinFare(Number(e.target.value) || 2.5)}
                  className="w-full h-10 rounded-xl bg-black/40 border border-white/15 px-3 text-xs font-mono text-white focus:border-[#FF6A00] focus:outline-none"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-400">Modo de Despacho</label>
                <select
                  value={dispatchMode}
                  onChange={(e) =>
                    setDispatchMode(e.target.value as LiveRuntimeConfig['dispatchMode'])
                  }
                  className="w-full h-10 rounded-xl bg-black/40 border border-white/15 px-3 text-xs text-white focus:border-[#FF6A00] focus:outline-none"
                >
                  <option value="normal">Operación Normal</option>
                  <option value="weather_caution">Precaución por Lluvia</option>
                  <option value="short_routes_only">Solo Rutas Cortas</option>
                </select>
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-bold text-slate-400">
                Nota operativa rápida (opcional)
              </label>
              <input
                type="text"
                maxLength={160}
                value={statusNote}
                onChange={(e) => setStatusNote(e.target.value)}
                placeholder="Ej. Activada tarifa especial por lluvias hasta las 8 PM"
                className="w-full h-10 rounded-xl bg-black/40 border border-white/15 px-3 text-xs text-white focus:border-[#FF6A00] focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={savingConfig}
              className="w-full h-11 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs sm:text-sm cursor-pointer transition"
            >
              {savingConfig ? 'Aplicando...' : 'Aplicar Configuración en Vivo'}
            </button>
          </form>
        )}

        {/* TAB 3: DATABASE USERS & ACCESS CONTROL */}
        {activeTab === 'users' && (
          <div className="p-4 sm:p-5 rounded-3xl bg-[#0e1320] border border-white/10 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-sm sm:text-base font-black">
                  Base de Datos de Usuarios (Firebase Firestore)
                </h2>
                <p className="text-xs text-slate-400">
                  Gestiona correos, teléfonos, bloqueos y revocación de acceso en tiempo real.
                </p>
              </div>
              <a
                href={FIREBASE_CONSOLE_DATA_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="h-9 px-3.5 rounded-xl bg-white text-slate-950 text-xs font-bold inline-flex items-center gap-1.5 shrink-0"
              >
                <span>Abrir Firebase Console</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>

            {!isAdminAuthed ? (
              <div className="py-8 px-4 rounded-2xl bg-black/30 border border-white/10 text-center space-y-3">
                <ShieldAlert className="w-8 h-8 text-[#FF6A00] mx-auto" />
                <p className="text-xs text-slate-300 max-w-md mx-auto">
                  Conecta tu cuenta administradora ({ADMIN_EMAIL}) para listar y administrar los registros reales en la nube.
                </p>
                {usersError && <p className="text-xs text-rose-400">{usersError}</p>}
                <button
                  type="button"
                  onClick={() => void handleGoogleAdminAuth()}
                  className="h-10 px-4 rounded-xl bg-white/10 hover:bg-white/15 border border-white/20 text-xs font-bold inline-flex items-center gap-2 cursor-pointer"
                >
                  <GoogleLogoSvg className="w-4 h-4" />
                  <span>Conectar Google Admin</span>
                </button>
              </div>
            ) : (
              <>
                <div className="flex items-center gap-2">
                  <div className="relative flex-1">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      placeholder="Buscar por nombre, correo o teléfono..."
                      value={userSearch}
                      onChange={(e) => setUserSearch(e.target.value)}
                      className="w-full h-10 rounded-xl bg-black/40 border border-white/15 pl-9 pr-3 text-xs text-white focus:border-[#FF6A00] focus:outline-none"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => void loadUsers()}
                    disabled={usersLoading}
                    className="h-10 px-3 rounded-xl bg-white/10 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${usersLoading ? 'animate-spin' : ''}`} />
                    <span>Refrescar</span>
                  </button>
                </div>

                {usersError && <p className="text-xs text-rose-400">{usersError}</p>}

                <div className="space-y-2">
                  {filteredUsers.map((u) => {
                    const isSelfAdmin = u.email.toLowerCase() === ADMIN_EMAIL;
                    return (
                      <div
                        key={u.uid}
                        className="p-3.5 rounded-2xl bg-black/35 border border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-bold truncate">{u.name}</span>
                            <span
                              className={`text-[10px] font-bold px-2 py-0.5 rounded ${
                                u.status === 'blocked'
                                  ? 'bg-rose-500/20 text-rose-400'
                                  : 'bg-emerald-500/20 text-emerald-400'
                              }`}
                            >
                              {u.status === 'blocked' ? 'Bloqueado' : 'Activo'}
                            </span>
                          </div>
                          <p className="text-xs text-slate-400 truncate">
                            {u.email} · {u.phone}
                          </p>
                        </div>

                        {!isSelfAdmin && (
                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => void handleToggleBlock(u)}
                              className="h-8 px-3 rounded-xl border border-amber-500/40 bg-amber-500/10 text-amber-300 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Ban className="w-3.5 h-3.5" />
                              <span>{u.status === 'blocked' ? 'Reactivar' : 'Bloquear'}</span>
                            </button>

                            {confirmDeleteUid === u.uid ? (
                              <button
                                type="button"
                                onClick={() => void handleDeleteUser(u)}
                                className="h-8 px-3 rounded-xl bg-rose-600 text-white text-xs font-bold cursor-pointer"
                              >
                                Confirmar
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteUid(u.uid)}
                                className="h-8 px-3 rounded-xl border border-rose-500/40 bg-rose-500/10 text-rose-400 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                <span>Eliminar</span>
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                  {!usersLoading && filteredUsers.length === 0 && (
                    <p className="text-center text-xs text-slate-500 py-8">
                      No hay usuarios registrados que coincidan.
                    </p>
                  )}
                </div>
              </>
            )}
          </div>
        )}

        {/* TAB 4: API TESTER, DUAL APPS, TEST ORDER DISPATCH & APK/ZIP */}
        {activeTab === 'api_apk' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
            {/* Dual App Links */}
            <div className="p-4 sm:p-5 rounded-3xl bg-[#0e1320] border border-white/10 space-y-3.5">
              <div className="flex items-center gap-2">
                <Smartphone className="w-4 h-4 text-[#FF6A00]" />
                <h3 className="text-sm font-black">Apps Separadas (Entregador vs Desarrollador)</h3>
              </div>
              <p className="text-xs text-slate-400 leading-relaxed">
                Puedes instalar o abrir cada módulo como una aplicación independiente usando su enlace directo en tu navegador o teléfono:
              </p>

              <div className="space-y-2.5">
                <div className="p-3 rounded-2xl bg-black/35 border border-white/25 flex items-center gap-3">
                  <img
                    src="/icon-driver.svg"
                    alt="GO Entregador"
                    className="w-12 h-12 rounded-xl shrink-0 border border-white/30"
                  />
                  <div className="min-w-0 flex-1 space-y-1">
                    <span className="text-[10px] font-bold uppercase text-white block">
                      App Modo Entregador · Fondo Blanco · GO Negro
                    </span>
                    <div className="flex items-center justify-between gap-2">
                      <code className="text-[11px] font-mono text-slate-300 truncate">{driverAppUrl}</code>
                      <button
                        type="button"
                        onClick={() => copyText('driver', driverAppUrl)}
                        className="h-7 px-2.5 rounded-lg bg-white/10 text-[11px] font-bold inline-flex items-center gap-1 shrink-0 cursor-pointer"
                      >
                        {copiedKey === 'driver' ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                        <span>Copiar</span>
                      </button>
                    </div>
                  </div>
                </div>

                <div className="p-3 rounded-2xl bg-black/35 border border-[#FFD600]/45 flex items-center gap-3">
                  <img
                    src="/icon-dev.svg"
                    alt="GO Desarrollador"
                    className="w-12 h-12 rounded-xl shrink-0 border border-[#FFD600]/50"
                  />
                  <div className="min-w-0 flex-1 space-y-1">
                    <span className="text-[10px] font-bold uppercase text-[#FFD600] block">
                      App Modo Desarrollador · Fondo Amarillo · GO Negro (PIN 22812)
                    </span>
                    <div className="flex items-center justify-between gap-2">
                      <code className="text-[11px] font-mono text-slate-300 truncate">{devAppUrl}</code>
                      <button
                        type="button"
                        onClick={() => copyText('dev', devAppUrl)}
                        className="h-7 px-2.5 rounded-lg bg-white/10 text-[11px] font-bold inline-flex items-center gap-1 shrink-0 cursor-pointer"
                      >
                        {copiedKey === 'dev' ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                        <span>Copiar</span>
                      </button>
                    </div>
                  </div>
                </div>

                <PWAInstallButton mode="dev" />
              </div>

              {/* Exclusive Developer Source ZIP Download & Export Hub */}
              <div className="p-3.5 rounded-2xl bg-gradient-to-r from-[#FF3700]/15 via-[#FF6A00]/10 to-amber-500/10 border border-[#FF6A00]/35 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-black text-white">
                    Descargar Código Fuente (.ZIP) · Exclusivo Desarrollador
                  </span>
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 font-bold shrink-0">
                    PIN 22812
                  </span>
                </div>
                <p className="text-[11px] text-slate-300 leading-relaxed">
                  Paquete completo de Go Delivery listo para Vercel, GitHub o Capacitor. Ya no aparece en la app de los entregadores.
                </p>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={downloadingZip}
                    onClick={() => void handleDownloadFullUpdate()}
                    className="h-9 px-3.5 rounded-xl bg-[#FFD600] hover:bg-amber-300 text-slate-950 text-xs font-black inline-flex items-center gap-1.5 cursor-pointer active:scale-95 transition disabled:opacity-60"
                  >
                    <Download className={`w-3.5 h-3.5 ${downloadingZip ? 'animate-bounce' : ''}`} />
                    <span>
                      {downloadingZip ? 'Empaquetando...' : 'Descargar toda la actualización (.ZIP)'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setIsExportModalOpen(true)}
                    className="h-9 px-3.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <ExternalLink className="w-3.5 h-3.5 text-amber-400" />
                    <span>Exportar GitHub / Vercel / APK</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setIsApkModalOpen(true)}
                    className="h-9 px-3.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Smartphone className="w-3.5 h-3.5 text-sky-400" />
                    <span>Generador APK / Capacitor</span>
                  </button>

                  <button
                    type="button"
                    onClick={async () => {
                      setOtaMessage('Verificando OTA...');
                      const ok = await checkForOtaUpdates();
                      setOtaMessage(ok ? `Sincronizado (${APP_VERSION})` : `Al día (${APP_VERSION})`);
                    }}
                    className="h-9 px-3.5 rounded-xl bg-white/10 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5 text-emerald-400" />
                    <span>Sync OTA ({APP_VERSION})</span>
                  </button>
                </div>

                {zipFeedback && (
                  <p className="text-[11px] text-amber-300 font-semibold">{zipFeedback}</p>
                )}
                {otaMessage && (
                  <p className="text-[11px] text-emerald-400 font-semibold">{otaMessage}</p>
                )}
              </div>
            </div>

            {/* Dispatch Live Test Order & Endpoint Health */}
            <div className="space-y-5">
              <form
                onSubmit={handleDispatchOrder}
                className="p-4 sm:p-5 rounded-3xl bg-[#0e1320] border border-white/10 space-y-3"
              >
                <div className="flex items-center gap-2">
                  <PlusCircle className="w-4 h-4 text-emerald-400" />
                  <h3 className="text-sm font-black">Despachar Pedido de Prueba al Entregador</h3>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <input
                    type="text"
                    value={testStore}
                    onChange={(e) => setTestStore(e.target.value)}
                    placeholder="Establecimiento"
                    className="h-9 rounded-xl bg-black/40 border border-white/15 px-3 text-xs text-white"
                  />
                  <input
                    type="number"
                    min="1.5"
                    step="0.25"
                    value={testPayout}
                    onChange={(e) => setTestPayout(e.target.value)}
                    placeholder="Pago ($ USD)"
                    className="h-9 rounded-xl bg-black/40 border border-white/15 px-3 text-xs font-mono text-white"
                  />
                </div>
                <input
                  type="text"
                  value={testDropoff}
                  onChange={(e) => setTestDropoff(e.target.value)}
                  placeholder="Dirección del cliente"
                  className="w-full h-9 rounded-xl bg-black/40 border border-white/15 px-3 text-xs text-white"
                />
                <button
                  type="submit"
                  className="w-full h-10 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-black cursor-pointer transition"
                >
                  Enviar Pedido de Prueba en Vivo
                </button>
              </form>

              <div className="p-4 sm:p-5 rounded-3xl bg-[#0e1320] border border-white/10 space-y-2.5">
                <div className="flex items-center gap-2">
                  <Activity className="w-4 h-4 text-sky-400" />
                  <h3 className="text-sm font-black">Diagnóstico de Endpoints Backend</h3>
                </div>

                {[
                  { key: 'broadcasts', label: 'GET /api/broadcasts', url: '/api/broadcasts', headers: undefined },
                  {
                    key: 'presence',
                    label: 'GET /api/drivers/presence',
                    url: '/api/drivers/presence',
                    headers: { 'X-Dev-Pin': devPin }
                  },
                  { key: 'orders', label: 'GET /api/orders/receive', url: '/api/orders/receive', headers: undefined },
                  {
                    key: 'status',
                    label: 'GET /api/users?action=status',
                    url: '/api/users?action=status&email=test@godelivery.ve',
                    headers: undefined
                  }
                ].map((ep) => (
                  <div
                    key={ep.key}
                    className="p-2.5 rounded-xl bg-black/35 border border-white/10 flex items-center justify-between gap-2 text-xs"
                  >
                    <code className="font-mono text-[11px] text-slate-300 truncate">{ep.label}</code>
                    <div className="flex items-center gap-2 shrink-0">
                      {apiResults[ep.key] && (
                        <span className="text-[10px] font-mono text-emerald-400">
                          {apiResults[ep.key]}
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => void testEndpoint(ep.key, ep.url, ep.headers ? { headers: ep.headers } : undefined)}
                        className="h-7 px-2.5 rounded-lg bg-white/10 hover:bg-white/15 text-[11px] font-bold cursor-pointer"
                      >
                        Probar
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </main>

      <VercelExportModal
        isOpen={isExportModalOpen}
        onClose={() => setIsExportModalOpen(false)}
      />

      <ApkDownloadModal
        isOpen={isApkModalOpen}
        onClose={() => setIsApkModalOpen(false)}
      />
    </div>
  );
};
