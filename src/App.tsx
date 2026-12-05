import React, { useState, useEffect, useCallback, useRef, Suspense, lazy } from 'react';
import { AnimatePresence, motion, MotionConfig } from 'motion/react';
import {
  DriverAppTab,
  DriverOrder,
  DriverProfile,
  DriverEarningRecord,
  ThemeMode,
  AppTab,
  UserRole,
  CartItem,
  MenuItem,
  DeliveryOrder,
  WalletTransaction
} from './types';
import {
  INITIAL_DRIVER_PROFILE,
  INITIAL_ACTIVE_ORDER,
  AVAILABLE_ORDERS_POOL,
  INITIAL_EARNINGS
} from './data/driverData';
import {
  INITIAL_ORDER,
  INITIAL_TRANSACTIONS,
  FEATURED_FOOD_ITEMS
} from './data/mockData';
import { DriverNavbar } from './components/DriverNavbar';
import { ActiveDeliveryView } from './components/ActiveDeliveryView';
import { OfflineIndicator } from './components/OfflineIndicator';
import { SplashAndAuthModal } from './components/SplashAndAuthModal';
import { DriverSidebarDrawer } from './components/DriverSidebarDrawer';
import { isAiStudioDevMode } from './utils/isDevMode';
import { IntroSplashScreen } from './components/IntroSplashScreen';
import { IncomingOrderBanner } from './components/IncomingOrderBanner';
import { initInterAppOrderBridge } from './services/orderBridge';
import { useExchangeRate } from './hooks/useExchangeRate';
import { generateDynamicOrder } from './utils/orderGenerator';
import { useSwipeTabs } from './hooks/useSwipeTabs';
import { useBatteryStatus } from './hooks/useBatteryStatus';
import { Lock, BatteryWarning, X } from 'lucide-react';
import { onAuthStateChanged } from 'firebase/auth';

import { soundEngine } from './utils/soundEffects';
import { ErrorBoundary } from './components/ErrorBoundary';
import {
  auth,
  ADMIN_EMAIL,
  signOutFirebase,
  subscribeUserAccessStatus
} from './services/firebaseClient';
import {
  DEFAULT_RUNTIME_CONFIG,
  LiveBroadcastItem,
  LiveRuntimeConfig,
  subscribeLiveBroadcastSync
} from './services/broadcastSync';
import {
  DriverPresenceStatus,
  DriverVehicleType,
  getOrCreatePresenceSessionId,
  publishDriverPresence
} from './services/driverPresenceSync';
import { LiveBroadcastBanner } from './components/LiveBroadcastBanner';

// Lazy-loaded secondary tabs & modals so initial bundle stays ultra-lightweight
const Navbar = lazy(() => import('./components/Navbar').then((m) => ({ default: m.Navbar })));
const DiscoverView = lazy(() => import('./components/DiscoverView').then((m) => ({ default: m.DiscoverView })));
const ExploreMenuView = lazy(() => import('./components/ExploreMenuView').then((m) => ({ default: m.ExploreMenuView })));
const ExploreMenuModal = lazy(() => import('./components/ExploreMenuModal').then((m) => ({ default: m.ExploreMenuModal })));
const TrackingView = lazy(() => import('./components/TrackingView').then((m) => ({ default: m.TrackingView })));
const FloatingCartHub = lazy(() => import('./components/FloatingCartHub').then((m) => ({ default: m.FloatingCartHub })));
const FloatingDock = lazy(() => import('./components/FloatingDock').then((m) => ({ default: m.FloatingDock })));
const LogoInspectorModal = lazy(() => import('./components/LogoInspectorModal').then((m) => ({ default: m.LogoInspectorModal })));
const AvailableOrdersView = lazy(() => import('./components/AvailableOrdersView').then((m) => ({ default: m.AvailableOrdersView })));
const EarningsView = lazy(() => import('./components/EarningsView').then((m) => ({ default: m.EarningsView })));
const SettingsView = lazy(() => import('./components/SettingsView').then((m) => ({ default: m.SettingsView })));
const HowItWorksModal = lazy(() => import('./components/HowItWorksModal').then((m) => ({ default: m.HowItWorksModal })));
const SupportAndEmergencyModal = lazy(() => import('./components/SupportAndEmergencyModal').then((m) => ({ default: m.SupportAndEmergencyModal })));
const DriverSecurityRegistrationModal = lazy(() => import('./components/DriverSecurityRegistrationModal').then((m) => ({ default: m.DriverSecurityRegistrationModal })));
const OrderConfirmationModal = lazy(() => import('./components/OrderConfirmationModal').then((m) => ({ default: m.OrderConfirmationModal })));
const OrderAcceptedSuccessModal = lazy(() => import('./components/OrderAcceptedSuccessModal').then((m) => ({ default: m.OrderAcceptedSuccessModal })));
const OrdersSearchDrawer = lazy(() => import('./components/OrdersSearchDrawer').then((m) => ({ default: m.OrdersSearchDrawer })));
const TrafficLightGoModal = lazy(() => import('./components/TrafficLightGoModal').then((m) => ({ default: m.TrafficLightGoModal })));
const AccountHealthLockedModal = lazy(() => import('./components/AccountHealthLockedModal').then((m) => ({ default: m.AccountHealthLockedModal })));
const GoComerciosModal = lazy(() => import('./components/GoComerciosModal').then((m) => ({ default: m.GoComerciosModal })));
const BatterySecurityModal = lazy(() => import('./components/BatterySecurityModal').then((m) => ({ default: m.BatterySecurityModal })));
const AppIntegrationModal = lazy(() => import('./components/AppIntegrationModal').then((m) => ({ default: m.AppIntegrationModal })));
const AdminUsersModal = lazy(() => import('./components/AdminUsersModal').then((m) => ({ default: m.AdminUsersModal })));
const DevPinModal = lazy(() => import('./components/DevPinModal').then((m) => ({ default: m.DevPinModal })));
const DeveloperConsoleView = lazy(() => import('./components/DeveloperConsoleView').then((m) => ({ default: m.DeveloperConsoleView })));
const VoicePickerModal = lazy(() => import('./components/VoicePickerModal').then((m) => ({ default: m.VoicePickerModal })));

export default function App() {
  // Splash Screen con animación del logo de GO expandiéndose al iniciar
  const [showIntroSplash, setShowIntroSplash] = useState<boolean>(true);

  // Application Mode: 'driver' (Consola Repartidor y Mapa Principal) vs 'client' (Go Delivery Experiencia Usuario)
  const [appMode, setAppMode] = useState<UserRole>(() => {
    const saved = localStorage.getItem('gd_app_mode');
    return (saved as UserRole) || 'driver';
  });

  // Client Tab System
  const [clientTab, setClientTab] = useState<AppTab>(() => {
    const saved = localStorage.getItem('gd_client_tab');
    if (saved && ['discover', 'explore', 'tracking', 'profile'].includes(saved)) {
      return saved as AppTab;
    }
    return 'discover';
  });

  // Client Shopping Cart
  const [cart, setCart] = useState<CartItem[]>(() => {
    const saved = localStorage.getItem('gd_client_cart');
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch (e) {
        console.error(e);
      }
    }
    // Initial sample item for preview
    return [
      { item: FEATURED_FOOD_ITEMS[0], quantity: 1 }
    ];
  });

  // Client Selected Product for Shared Element Modal
  const [selectedProduct, setSelectedProduct] = useState<MenuItem | null>(null);

  // Client Real-Time Tracking Delivery Order
  const [trackingOrder, setTrackingOrder] = useState<DeliveryOrder | null>(() => {
    const saved = localStorage.getItem('gd_tracking_order');
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch (e) {
        console.error(e);
      }
    }
    return INITIAL_ORDER;
  });

  // Client Wallet Balance & Transactions
  const [walletBalance, setWalletBalance] = useState<number>(45.50);
  const [walletTransactions, setWalletTransactions] = useState<WalletTransaction[]>(INITIAL_TRANSACTIONS);
  const [isLogoModalOpen, setIsLogoModalOpen] = useState(false);

  // Persistence for Driver Profile (Default Dark Mode if unset, respect user choice afterwards)
  const [profile, setProfile] = useState<DriverProfile>(() => {
    const saved = localStorage.getItem('gd_driver_profile');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (!parsed.theme) {
          parsed.theme = 'dark';
        }
        // Upgrade legacy mock profile without breaking user theme choice
        if (parsed.name === 'Carlos Mendoza' || !parsed.role || parsed.avatar?.includes('unsplash')) {
          const upgraded = {
            ...parsed,
            id: INITIAL_DRIVER_PROFILE.id,
            name: INITIAL_DRIVER_PROFILE.name,
            avatar: INITIAL_DRIVER_PROFILE.avatar,
            role: INITIAL_DRIVER_PROFILE.role,
            googleEmail: INITIAL_DRIVER_PROFILE.googleEmail,
            theme: (parsed.theme || 'dark') as ThemeMode
          };
          localStorage.setItem('gd_driver_profile', JSON.stringify(upgraded));
          return upgraded;
        }
        return parsed;
      } catch (e) {
        console.error(e);
      }
    }
    return { ...INITIAL_DRIVER_PROFILE, theme: 'dark' };
  });

  // Current Active Delivery Order (Starts empty for clean home screen)
  const [activeOrder, setActiveOrder] = useState<DriverOrder | null>(() => {
    return null;
  });

  // Available Orders Pool
  const [availableOrders, setAvailableOrders] = useState<DriverOrder[]>(() => {
    const saved = localStorage.getItem('gd_driver_available_orders');
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch (e) {
        console.error(e);
      }
    }
    return AVAILABLE_ORDERS_POOL;
  });

  // Earnings History
  const [earnings, setEarnings] = useState<DriverEarningRecord[]>(() => {
    const saved = localStorage.getItem('gd_driver_earnings');
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch (e) {
        console.error(e);
      }
    }
    return INITIAL_EARNINGS;
  });

  // Active Tab with Horizontal Swipe Support for Driver Mode
  const [activeTab, setActiveTab] = useState<DriverAppTab>('active_delivery');
  const {
    currentTab,
    direction,
    goToTab,
    goToNextTab,
    goToPrevTab,
    swipeHandlers
  } = useSwipeTabs({
    currentTab: activeTab,
    onTabChange: setActiveTab,
    threshold: 45
  });
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [isHowItWorksOpen, setIsHowItWorksOpen] = useState(false);
  const [isSupportModalOpen, setIsSupportModalOpen] = useState(false);
  const [isSecurityModalOpen, setIsSecurityModalOpen] = useState(false);
  const [orderToConfirm, setOrderToConfirm] = useState<DriverOrder | null>(null);
  const [acceptedOrderModal, setAcceptedOrderModal] = useState<DriverOrder | null>(null);
  const [isUserRegistered, setIsUserRegistered] = useState<boolean>(() => {
    return localStorage.getItem('gd_user_registered_v2') === 'true';
  });
  const [showSplashAuth, setShowSplashAuth] = useState<boolean>(false);
  const [isOrdersDrawerOpen, setIsOrdersDrawerOpen] = useState(false);
  const [isTrafficLightOpen, setIsTrafficLightOpen] = useState(false);
  const [selectedOrderForTraffic, setSelectedOrderForTraffic] = useState<DriverOrder | null>(null);
  const [isAccountLockedModalOpen, setIsAccountLockedModalOpen] = useState(false);
  const [isGoComerciosOpen, setIsGoComerciosOpen] = useState(false);
  const batteryStatus = useBatteryStatus();
  const [isBatteryModalOpen, setIsBatteryModalOpen] = useState(false);
  const [isLowBatteryBannerDismissed, setIsLowBatteryBannerDismissed] = useState(false);
  const isBatteryBlockedRef = useRef<boolean>(batteryStatus.isBelow10Percent);
  const [isIntegrationModalOpen, setIsIntegrationModalOpen] = useState(false);
  const [isAdminUsersOpen, setIsAdminUsersOpen] = useState(false);
  const [revokedNotice, setRevokedNotice] = useState('');
  const [incomingAlertOrder, setIncomingAlertOrder] = useState<DriverOrder | null>(null);
  const { rate: currentExchangeRate } = useExchangeRate();

  // Developer Mode (PIN 22812) + Real-time Ephemeral Broadcasts + Live Fleet Presence
  const [isDevPinModalOpen, setIsDevPinModalOpen] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return new URLSearchParams(window.location.search).get('mode') === 'dev';
  });
  const [verifiedDevPin, setVerifiedDevPin] = useState<string>('');
  const [isDeveloperAppOpen, setIsDeveloperAppOpen] = useState<boolean>(false);
  const [isVoicePickerOpen, setIsVoicePickerOpen] = useState<boolean>(false);
  const [liveBroadcasts, setLiveBroadcasts] = useState<LiveBroadcastItem[]>([]);
  const [liveRuntimeConfig, setLiveRuntimeConfig] = useState<LiveRuntimeConfig>(
    DEFAULT_RUNTIME_CONFIG
  );
  const seenBroadcastIdsRef = useRef<Set<string>>(new Set());
  const initialBroadcastHydratedRef = useRef(false);
  const [activeDeliveryPhase, setActiveDeliveryPhase] = useState<1 | 2 | 3 | 4>(1);
  const [driverCoords, setDriverCoords] = useState<{ lat: number; lng: number }>({
    lat: 8.2965,
    lng: -62.7315
  });
  const hasRealGpsRef = useRef<boolean>(false);

  // Dynamically switch PWA Manifest + Android/Apple GO-ICON assets between Modo Entregador and Modo Desarrollador
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const isDevModeUrl =
      typeof window !== 'undefined' &&
      new URLSearchParams(window.location.search).get('mode') === 'dev';
    const useDevBrand = isDeveloperAppOpen || isDevPinModalOpen || isDevModeUrl;

    const manifestLink = document.querySelector('link[rel="manifest"]') as HTMLLinkElement | null;
    if (manifestLink) {
      manifestLink.href = useDevBrand ? '/manifest-dev.json' : '/manifest.json';
    }
    const svgIconLink =
      (document.getElementById('pwa-svg-icon') as HTMLLinkElement | null) ||
      (document.querySelector('link[rel="icon"][type="image/svg+xml"]') as HTMLLinkElement | null);
    if (svgIconLink) {
      svgIconLink.href = useDevBrand ? '/icon-dev.svg' : '/icon-driver.svg';
    }
    const appleIconLink =
      (document.getElementById('pwa-apple-icon') as HTMLLinkElement | null) ||
      (document.querySelector('link[rel="apple-touch-icon"]') as HTMLLinkElement | null);
    if (appleIconLink) {
      appleIconLink.href = useDevBrand ? '/apple-touch-icon-dev.png' : '/apple-touch-icon.png';
    }
    const icon192 =
      (document.getElementById('pwa-icon-192') as HTMLLinkElement | null) ||
      (document.querySelector('link[rel="icon"][sizes="192x192"]') as HTMLLinkElement | null);
    if (icon192) {
      icon192.href = useDevBrand ? '/pwa-dev-192x192.png' : '/pwa-192x192.png';
    }
    const icon512 =
      (document.getElementById('pwa-icon-512') as HTMLLinkElement | null) ||
      (document.querySelector('link[rel="icon"][sizes="512x512"]') as HTMLLinkElement | null);
    if (icon512) {
      icon512.href = useDevBrand ? '/pwa-dev-512x512.png' : '/pwa-512x512.png';
    }
    const appleTitleMeta = document.querySelector(
      'meta[name="apple-mobile-web-app-title"]'
    ) as HTMLMetaElement | null;
    if (appleTitleMeta) {
      appleTitleMeta.content = useDevBrand ? 'Go Dev' : 'Go Delivery';
    }
    const appNameMeta = document.querySelector(
      'meta[name="application-name"]'
    ) as HTMLMetaElement | null;
    if (appNameMeta) {
      appNameMeta.content = useDevBrand ? 'Go Dev' : 'Go Delivery';
    }
    const themeMeta = document.querySelector('meta[name="theme-color"]') as HTMLMetaElement | null;
    if (themeMeta) {
      themeMeta.content = useDevBrand ? '#FFD600' : '#ffffff';
    }
    document.title = useDevBrand
      ? 'Go Delivery · Desarrollador'
      : 'Go Delivery · Entregador Guayana';
  }, [isDeveloperAppOpen, isDevPinModalOpen]);

  // Track real GPS device coordinates when available
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('geolocation' in navigator)) return;
    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        if (Number.isFinite(lat) && Number.isFinite(lng)) {
          hasRealGpsRef.current = true;
          setDriverCoords({ lat, lng });
        }
      },
      () => {
        // Fallback coordinates in Ciudad Guayana remain active
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 6000 }
    );
    return () => {
      try {
        navigator.geolocation.clearWatch(watchId);
      } catch {
        // ignore
      }
    };
  }, []);

  // Gentle telemetry coordinate progression during an active delivery when device GPS is unavailable (desktop preview)
  useEffect(() => {
    if (!activeOrder) return;
    if (!hasRealGpsRef.current) {
      if (activeDeliveryPhase === 1) {
        setDriverCoords({
          lat: activeOrder.pickup.coords.lat + 0.0022,
          lng: activeOrder.pickup.coords.lng - 0.0018
        });
      } else if (activeDeliveryPhase === 2) {
        setDriverCoords({ ...activeOrder.pickup.coords });
      } else if (activeDeliveryPhase === 3) {
        setDriverCoords({
          lat: (activeOrder.pickup.coords.lat + activeOrder.dropoff.coords.lat) / 2,
          lng: (activeOrder.pickup.coords.lng + activeOrder.dropoff.coords.lng) / 2
        });
      } else if (activeDeliveryPhase === 4) {
        setDriverCoords({ ...activeOrder.dropoff.coords });
      }
    }
  }, [activeOrder, activeDeliveryPhase]);

  // Publish driver live telemetry & status so Developer Mode Fleet Map sees connected drivers in real time
  useEffect(() => {
    if (appMode !== 'driver') return;

    const pushPresence = (force = false) => {
      const hasOrder = Boolean(activeOrder && activeOrder.status !== 'delivered');
      const status: DriverPresenceStatus = hasOrder
        ? 'in_delivery'
        : profile.isOnline
        ? 'online_available'
        : 'offline_paused';

      const vehicleType: DriverVehicleType =
        profile.vehicleType === 'bici' ||
        profile.vehicleType === 'caminando' ||
        profile.vehicleType === 'auto' ||
        profile.vehicleType === 'furgon'
          ? profile.vehicleType
          : 'moto';

      void publishDriverPresence(
        {
          uid: auth.currentUser?.uid || profile.id || getOrCreatePresenceSessionId(),
          name: profile.name || 'Socio Go',
          phone: profile.phone || '',
          vehicleType,
          vehicleModel: profile.vehicleModel || 'Moto',
          vehiclePlate: profile.vehiclePlate || '',
          cityArea: profile.cityArea || 'Ciudad Guayana',
          status,
          isOnline: Boolean(profile.isOnline),
          lat: driverCoords.lat,
          lng: driverCoords.lng,
          batteryLevel: batteryStatus.level,
          hasActiveOrder: hasOrder,
          activeOrderId: activeOrder?.id || '',
          activeOrderPickup: activeOrder?.pickup.title || '',
          activeOrderDropoff: activeOrder?.dropoff.title || '',
          activeOrderPhase: hasOrder ? activeDeliveryPhase : 0,
          activeOrderPayoutUsd: activeOrder?.payoutUsd || 0,
          clientSessionId: getOrCreatePresenceSessionId(),
          updatedAtMs: Date.now()
        },
        { force }
      );
    };

    pushPresence(true);
    const heartbeat = setInterval(() => pushPresence(false), 6000);
    return () => clearInterval(heartbeat);
  }, [
    appMode,
    profile.id,
    profile.name,
    profile.phone,
    profile.vehicleType,
    profile.vehicleModel,
    profile.vehiclePlate,
    profile.cityArea,
    profile.isOnline,
    activeOrder,
    activeDeliveryPhase,
    batteryStatus.level,
    driverCoords.lat,
    driverCoords.lng
  ]);

  useEffect(() => {
    const unsub = subscribeLiveBroadcastSync(({ broadcasts, config }) => {
      setLiveBroadcasts(broadcasts);
      setLiveRuntimeConfig(config);

      if (!initialBroadcastHydratedRef.current) {
        broadcasts.forEach((b) => seenBroadcastIdsRef.current.add(b.id));
        initialBroadcastHydratedRef.current = true;
        return;
      }

      const newest = broadcasts.find((b) => !seenBroadcastIdsRef.current.has(b.id));
      broadcasts.forEach((b) => seenBroadcastIdsRef.current.add(b.id));
      if (newest) {
        soundEngine.playNotification();
        if (newest.speakOnArrival) {
          soundEngine.speakVenezuelanSweetVoice(`${newest.title}. ${newest.message}`);
        }
      }
    });
    return unsub;
  }, []);

  // Keep ref synced & pause online order intake automatically when battery < 10% (never freeze app UI)
  useEffect(() => {
    isBatteryBlockedRef.current = batteryStatus.isBelow10Percent;
    if (batteryStatus.isBelow10Percent) {
      setIsLowBatteryBannerDismissed(false);
      setIncomingAlertOrder(null);
      setProfile((prev) => (prev.isOnline ? { ...prev, isOnline: false } : prev));
    } else {
      setIsLowBatteryBannerDismissed(false);
    }
  }, [batteryStatus.isBelow10Percent]);

  // Handler: Sign Out (Salir) & Revocation Reset
  const handleSignOut = useCallback((reason?: string) => {
    soundEngine.vibrate([20, 30]);
    void signOutFirebase();
    localStorage.removeItem('gd_user_registered');
    localStorage.removeItem('gd_user_registered_v2');
    localStorage.removeItem('gd_driver_active_order');
    setActiveOrder(null);
    setIsUserRegistered(false);
    setIsSidebarOpen(false);
    setIsAdminUsersOpen(false);
    setRevokedNotice(reason || '');
    setShowSplashAuth(true);
  }, []);

  // Real-time Firestore & Backend Revocation Listener
  useEffect(() => {
    let unsubFirestore: (() => void) | null = null;

    const unsubAuth = onAuthStateChanged(auth, (fbUser) => {
      if (unsubFirestore) {
        unsubFirestore();
        unsubFirestore = null;
      }
      if (fbUser) {
        unsubFirestore = subscribeUserAccessStatus(fbUser.uid, (reason) => {
          handleSignOut(reason);
        });
      }
    });

    // Also verify non-Google email/phone status against backend
    if (isUserRegistered && (profile.googleEmail || profile.phone)) {
      fetch(
        `/api/users?action=status&email=${encodeURIComponent(profile.googleEmail || '')}&phone=${encodeURIComponent(profile.phone || '')}`
      )
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (data?.revoked) {
            handleSignOut('Tu cuenta fue eliminada o suspendida por el administrador.');
          }
        })
        .catch(() => {});
    }

    return () => {
      unsubAuth();
      if (unsubFirestore) unsubFirestore();
    };
  }, [handleSignOut, isUserRegistered, profile.googleEmail, profile.phone]);

  // Handler: Penalizar pedido no entregado o cancelado (-25 pts salud)
  const handlePenaltyUnfulfilledOrder = useCallback((reason = 'Pedido no entregado o cancelado') => {
    soundEngine.vibrate([60, 40, 60]);
    setProfile((prev) => {
      const currentScore = prev.healthScore ?? 100;
      const currentUnfulfilled = prev.unfulfilledOrdersCount ?? 0;
      const nextScore = Math.max(0, currentScore - 25);
      const nextUnfulfilled = currentUnfulfilled + 1;
      const isNowLocked = nextScore <= 0;

      if (isNowLocked) {
        soundEngine.vibrate([100, 50, 100, 50, 100]);
        setTimeout(() => setIsAccountLockedModalOpen(true), 350);
      }

      return {
        ...prev,
        healthScore: nextScore,
        unfulfilledOrdersCount: nextUnfulfilled,
        isLocked: isNowLocked,
        isOnline: isNowLocked ? false : prev.isOnline,
        lockReason: isNowLocked ? `Bloqueo automático: ${reason}` : prev.lockReason
      };
    });
  }, []);

  // Handler: Restablecer salud de cuenta a 100 pts y desbloquear
  const handleRestoreAccountHealth = useCallback(() => {
    soundEngine.vibrate(25);
    setProfile((prev) => ({
      ...prev,
      healthScore: 100,
      unfulfilledOrdersCount: 0,
      isLocked: false,
      lockReason: undefined
    }));
  }, []);

  const handleStartTrafficLightAccept = (order: DriverOrder) => {
    // Si la batería es < 10%, no bloquear la app; solo impedir aceptar pedidos y mostrar aviso
    if (batteryStatus.isBelow10Percent) {
      soundEngine.vibrate([80, 40, 80]);
      soundEngine.speakLowBatteryWarning();
      setIsLowBatteryBannerDismissed(false);
      setIsBatteryModalOpen(true);
      return;
    }
    if (profile.isLocked || (profile.healthScore ?? 100) <= 0) {
      soundEngine.vibrate([100, 50, 100]);
      setIsAccountLockedModalOpen(true);
      return;
    }
    soundEngine.unlock();
    setSelectedOrderForTraffic(order);
    setIsOrdersDrawerOpen(false);
    setIsTrafficLightOpen(true);
  };

  const handleTrafficLightComplete = () => {
    if (selectedOrderForTraffic) {
      soundEngine.playAdvanceChime();
      setActiveOrder({ ...selectedOrderForTraffic, status: 'accepted' });
      setAvailableOrders((prev) => prev.filter((o) => o.id !== selectedOrderForTraffic.id));
      setSelectedOrderForTraffic(null);
    }
    setIsTrafficLightOpen(false);
    goToTab('active_delivery');
  };

  const handleDispatchFromComercios = useCallback((newOrder: DriverOrder) => {
    try {
      if (isBatteryBlockedRef.current) {
        soundEngine.vibrate([60, 40, 60]);
        setIsLowBatteryBannerDismissed(false);
        setIsBatteryModalOpen(true);
        return;
      }
      soundEngine.unlock();
      soundEngine.playNewOrderAlert();
      setAvailableOrders((prev) => [newOrder, ...prev.filter((o) => o.id !== newOrder.id)].slice(0, 10));
      setIsOrdersDrawerOpen(true);
    } catch (err) {
      console.warn('Dispatch order handled:', err);
    }
  }, []);

  const handleRefreshAvailableOrders = useCallback(() => {
    try {
      if (isBatteryBlockedRef.current) return;
      const freshOrder = generateDynamicOrder();
      setAvailableOrders((prev) => {
        const filtered = prev.filter((o) => o.id !== freshOrder.id);
        return [freshOrder, ...filtered].slice(0, 10);
      });
    } catch (err) {
      console.warn('Generate order fallback:', err);
    }
  }, []);

  // Simulación continua de pedidos entrantes cada 30 segundos si el conductor está conectado y batería >= 10%
  useEffect(() => {
    if (!profile.isOnline || batteryStatus.isBelow10Percent) return;

    const interval = setInterval(() => {
      handleRefreshAvailableOrders();
      soundEngine.vibrate([20, 30, 20]);
    }, 30000);

    return () => clearInterval(interval);
  }, [profile.isOnline, batteryStatus.isBelow10Percent, handleRefreshAvailableOrders]);

  // Escucha activa de pedidos entrantes desde otra app (BroadcastChannel, PostMessage, LocalStorage, URL)
  useEffect(() => {
    const unsubscribe = initInterAppOrderBridge((order) => {
      try {
        // No recibir alertas de pedidos entrantes si batería < 10%
        if (isBatteryBlockedRef.current) return;

        soundEngine.unlock();
        soundEngine.vibrate([100, 60, 100, 60, 100]);
        soundEngine.playNewOrderAlert();

        // Incorporar a la lista de pedidos disponibles en primera posición
        setAvailableOrders((prev) => [order, ...prev.filter((o) => o.id !== order.id)].slice(0, 15));

        // Mostrar notificación flotante interactiva
        setIncomingAlertOrder(order);

        // Auto-desvanecer la notificación tras 14 segundos si no se interactúa
        setTimeout(() => {
          setIncomingAlertOrder((cur) => (cur?.id === order.id ? null : cur));
        }, 14000);
      } catch (err) {
        console.warn('Error procesando pedido inter-app entrante:', err);
      }
    }, () => currentExchangeRate);

    return unsubscribe;
  }, [currentExchangeRate]);

  // Sync state to LocalStorage
  useEffect(() => {
    localStorage.setItem('gd_driver_profile', JSON.stringify(profile));
  }, [profile]);

  useEffect(() => {
    localStorage.setItem('gd_driver_active_order', JSON.stringify(activeOrder));
  }, [activeOrder]);

  useEffect(() => {
    localStorage.setItem('gd_driver_available_orders', JSON.stringify(availableOrders));
  }, [availableOrders]);

  useEffect(() => {
    localStorage.setItem('gd_driver_earnings', JSON.stringify(earnings));
  }, [earnings]);

  // Apply Theme Mode (Default: Light Mode per user request)
  useEffect(() => {
    const root = document.documentElement;
    if (profile.theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [profile.theme]);

  // Handler: Toggle Shift Online/Offline
  const handleToggleOnline = () => {
    if (profile.isLocked || (profile.healthScore ?? 100) <= 0) {
      soundEngine.vibrate([100, 50, 100]);
      setIsAccountLockedModalOpen(true);
      return;
    }
    if (!profile.isOnline && batteryStatus.isBelow10Percent) {
      soundEngine.vibrate([80, 40, 80]);
      soundEngine.speakLowBatteryWarning();
      setIsLowBatteryBannerDismissed(false);
      setIsBatteryModalOpen(true);
      return;
    }
    const nextOnline = !profile.isOnline;
    soundEngine.playAdvanceChime();
    soundEngine.speakOnlineStatus(nextOnline);
    setProfile((prev) => ({ ...prev, isOnline: nextOnline }));
  };

  // Handler: Toggle Theme (Light / Dark)
  const handleToggleTheme = () => {
    const nextTheme: ThemeMode = profile.theme === 'dark' ? 'light' : 'dark';
    setProfile((prev) => ({ ...prev, theme: nextTheme }));
  };

  // Handler: Update Profile Settings
  const handleUpdateProfile = (updated: Partial<DriverProfile>) => {
    setProfile((prev) => ({ ...prev, ...updated }));
  };

  // Handler: Advance Order Progress
  const handleAdvanceOrderStatus = (orderId: string) => {
    if (!activeOrder || activeOrder.id !== orderId) return;

    let nextStatus = activeOrder.status;
    if (activeOrder.status === 'accepted') {
      nextStatus = 'arrived_at_pickup';
    } else if (activeOrder.status === 'arrived_at_pickup') {
      nextStatus = 'package_collected';
    } else if (activeOrder.status === 'package_collected') {
      nextStatus = 'arrived_at_dropoff';
    }

    soundEngine.playAdvanceChime();
    setActiveOrder({ ...activeOrder, status: nextStatus });
  };

  // Handler: Validate PIN and Complete Delivery
  const handleCompleteDelivery = (orderId: string, enteredPin: string, photoUrl?: string): boolean => {
    if (!activeOrder || activeOrder.id !== orderId) return false;

    if (enteredPin === activeOrder.securityPin) {
      soundEngine.playCompleteDelivery();

      // Create earning record
      const newEarning: DriverEarningRecord = {
        id: `earn-${Date.now().toString().slice(-6)}`,
        orderId: activeOrder.id,
        timestamp: 'Hoy, ' + new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        amountUsd: activeOrder.payoutUsd,
        amountVes: activeOrder.payoutVes,
        routeSummary: `${activeOrder.pickup.title.split('/')[0]} ➔ ${activeOrder.dropoff.title.split('/')[0]}`,
        status: 'credited'
      };

      setEarnings((prev) => [newEarning, ...prev]);
      setProfile((prev) => ({ ...prev, totalTrips: prev.totalTrips + 1 }));

      // Complete order and return to clean home screen with "pedidos" button
      setTimeout(() => {
        setActiveOrder(null);
        localStorage.removeItem('gd_driver_active_order');
        goToTab('active_delivery');
      }, 500);

      return true;
    }

    return false;
  };

  // Handler: Request Accept Order (Opens Confirmation Modal)
  const handleRequestAcceptOrder = (order: DriverOrder) => {
    if (batteryStatus.isBelow10Percent) {
      soundEngine.vibrate([80, 40, 80]);
      setIsLowBatteryBannerDismissed(false);
      setIsBatteryModalOpen(true);
      return;
    }
    if (profile.isLocked || (profile.healthScore ?? 100) <= 0) {
      soundEngine.vibrate([100, 50, 100]);
      setIsAccountLockedModalOpen(true);
      return;
    }
    soundEngine.unlock();
    soundEngine.playNewOrderAlert();
    setOrderToConfirm(order);
  };

  // Handler: Reset or restart a demo ride
  const handleResetDemoOrder = () => {
    soundEngine.playAdvanceChime();
    setActiveOrder(INITIAL_ACTIVE_ORDER);
    localStorage.setItem('gd_driver_active_order', JSON.stringify(INITIAL_ACTIVE_ORDER));
    goToTab('active_delivery');
  };

  // Handler: Simulate an incoming real-time order alert with timer & chime
  const handleSimulateIncomingOrder = () => {
    if (batteryStatus.isBelow10Percent) {
      soundEngine.vibrate([80, 40, 80]);
      setIsLowBatteryBannerDismissed(false);
      setIsBatteryModalOpen(true);
      return;
    }
    soundEngine.unlock();
    soundEngine.playNewOrderAlert();
    const sample = availableOrders.length > 0 ? availableOrders[0] : INITIAL_ACTIVE_ORDER;
    setOrderToConfirm({
      ...sample,
      id: `DEMO-${Math.floor(1000 + Math.random() * 9000)}`,
      timeAgo: '¡Oferta en vivo!'
    });
  };

  // Handler: Final Confirm Order after reviewing details
  const handleConfirmOrder = (order: DriverOrder) => {
    if (batteryStatus.isBelow10Percent) {
      soundEngine.vibrate([80, 40, 80]);
      setOrderToConfirm(null);
      setIsLowBatteryBannerDismissed(false);
      setIsBatteryModalOpen(true);
      return;
    }
    soundEngine.playAdvanceChime();
    setActiveOrder({ ...order, status: 'accepted' });
    setAvailableOrders((prev) => prev.filter((o) => o.id !== order.id));
    setOrderToConfirm(null);
    // Open the direction & Google Maps information screen
    setAcceptedOrderModal(order);
    goToTab('active_delivery');
  };

  // Handler: Decline Order in Confirmation Modal
  const handleDeclineOrder = () => {
    setOrderToConfirm(null);
  };

  // Handler: Withdraw Earnings
  const handleWithdrawEarnings = (amount: number) => {
    // Clear out or mark as processed
    setEarnings((prev) =>
      prev.map((e) => ({ ...e, status: 'processing' as const }))
    );
  };

  // Client Mode Handlers
  const handleSelectClientTab = (tab: AppTab) => {
    if (tab === 'driver_mode') {
      soundEngine.vibrate(20);
      soundEngine.playAdvanceChime();
      setAppMode('driver');
      localStorage.setItem('gd_app_mode', 'driver');
      return;
    }
    soundEngine.vibrate(12);
    setClientTab(tab);
    localStorage.setItem('gd_client_tab', tab);
  };

  const handleAddToCart = (item: MenuItem) => {
    soundEngine.vibrate(25);
    soundEngine.playAdvanceChime();
    setCart((prev) => {
      const existing = prev.find((c) => c.item.id === item.id);
      let updated: CartItem[];
      if (existing) {
        updated = prev.map((c) =>
          c.item.id === item.id ? { ...c, quantity: c.quantity + 1 } : c
        );
      } else {
        updated = [...prev, { item, quantity: 1 }];
      }
      localStorage.setItem('gd_client_cart', JSON.stringify(updated));
      return updated;
    });
  };

  const handleUpdateCartQuantity = (id: string, delta: number) => {
    soundEngine.vibrate(10);
    setCart((prev) => {
      const updated = prev
        .map((c) => (c.item.id === id ? { ...c, quantity: c.quantity + delta } : c))
        .filter((c) => c.quantity > 0);
      localStorage.setItem('gd_client_cart', JSON.stringify(updated));
      return updated;
    });
  };

  const handleClearCart = () => {
    soundEngine.vibrate(15);
    setCart([]);
    localStorage.removeItem('gd_client_cart');
  };

  const handleClientCheckout = () => {
    if (cart.length === 0) return;
    soundEngine.unlock();
    soundEngine.playNewOrderAlert();
    soundEngine.vibrate([40, 60, 40]);

    const orderId = `GD-${Math.floor(1000 + Math.random() * 9000)}`;
    const itemsDescription = cart.map((c) => `${c.quantity}x ${c.item.name}`).join(', ');
    const totalSpent = cart.reduce((acc, curr) => acc + curr.item.price * curr.quantity, 0) + 2.50;

    const newDeliveryOrder: DeliveryOrder = {
      id: orderId,
      createdAt: 'Justo ahora',
      status: 'driver_assigned',
      pickup: {
        title: cart[0]?.item.restaurant || 'Restaurante Aliado Guayana',
        address: 'Av. Paseo Caroní, Alta Vista Sur, Puerto Ordaz',
        contactName: 'Encargado Despacho',
        contactPhone: '+58 414-9988220',
        coords: { lat: 8.2985, lng: -62.7350 }
      },
      dropoff: {
        title: 'Tu Dirección en Guayana',
        address: 'Urb. Los Olivos, Manzana 14, Puerto Ordaz',
        contactName: 'Cliente',
        contactPhone: '+58 412-5544332',
        coords: { lat: 8.2835, lng: -62.7225 }
      },
      packageCategory: 'small',
      vehicleType: 'moto',
      packageDescription: itemsDescription,
      isUrgent: true,
      insuranceRequired: true,
      distanceKm: 4.2,
      estimatedMinutes: 18,
      priceBreakdown: {
        baseFare: 3.00,
        distanceFare: 4.20,
        urgencyFare: 1.50,
        insuranceFare: 0.80,
        total: totalSpent
      },
      paymentMethod: 'wallet',
      paymentStatus: 'paid',
      securityPin: String(Math.floor(1000 + Math.random() * 9000)),
      driver: {
        id: 'drv-guayana-ceo',
        name: 'Yeferson Rodríguez',
        avatar: '/ceo-avatar.jpg',
        rating: 4.98,
        tripsCount: 1850,
        phone: '+58 414-885-3320',
        vehicleModel: 'Bera Socialista 150cc (Naranja)',
        vehiclePlate: 'AB-829K',
        vehicleType: 'moto',
        currentCoords: { lat: 8.2985, lng: -62.7350 }
      },
      chat: [
        {
          id: 'c1',
          sender: 'system',
          text: `Orden #${orderId} recibida. Repartidor asignado en camino al local.`,
          time: 'Ahora'
        },
        {
          id: 'c2',
          sender: 'driver',
          text: 'Buenas tardes compa, ya voy llegando al restaurante por tu pedido.',
          time: 'Ahora'
        }
      ]
    };

    setTrackingOrder(newDeliveryOrder);
    localStorage.setItem('gd_tracking_order', JSON.stringify(newDeliveryOrder));

    setWalletBalance((prev) => Math.max(0, prev - totalSpent));
    setWalletTransactions((prev) => [
      {
        id: `tx-${Date.now()}`,
        type: 'order_payment',
        title: `Pedido ${orderId}`,
        subtitle: itemsDescription,
        amount: -totalSpent,
        date: 'Justo ahora',
        orderId,
        status: 'completed'
      },
      ...prev
    ]);

    setCart([]);
    localStorage.removeItem('gd_client_cart');
    setClientTab('tracking');
    localStorage.setItem('gd_client_tab', 'tracking');
  };

  const handleAdvanceTrackingStatus = (orderId: string) => {
    if (!trackingOrder || trackingOrder.id !== orderId) return;
    soundEngine.playAdvanceChime();
    soundEngine.vibrate(20);

    const statusFlow: DeliveryOrder['status'][] = [
      'searching_driver',
      'driver_assigned',
      'heading_to_pickup',
      'package_collected',
      'in_transit_delivery',
      'delivered'
    ];
    const currentIndex = statusFlow.indexOf(trackingOrder.status);
    const nextStatus = statusFlow[Math.min(statusFlow.length - 1, currentIndex + 1)];

    const updated = {
      ...trackingOrder,
      status: nextStatus,
      deliveredAt: nextStatus === 'delivered' ? 'Justo ahora' : undefined
    };
    setTrackingOrder(updated);
    localStorage.setItem('gd_tracking_order', JSON.stringify(updated));
  };

  const handleSendTrackingMessage = (orderId: string, text: string) => {
    if (!trackingOrder || trackingOrder.id !== orderId) return;
    soundEngine.playNotification();

    const clientMsg = {
      id: `msg-${Date.now()}`,
      sender: 'client' as const,
      text,
      time: 'Ahora'
    };

    const updatedOrder = {
      ...trackingOrder,
      chat: [...trackingOrder.chat, clientMsg]
    };
    setTrackingOrder(updatedOrder);

    setTimeout(() => {
      soundEngine.playAdvanceChime();
      soundEngine.vibrate([30, 40]);
      const driverReplies = [
        '¡Copiado compa! Voy en camino en mi moto.',
        'Entendido pana, ya salgo para allá con el paquete térmico.',
        'Perfecto, voy cruzando la avenida. Ten listo el PIN.',
        '¡Listo mi pana! Ya estoy casi en la entrada.'
      ];
      const randomReply = driverReplies[Math.floor(Math.random() * driverReplies.length)];
      setTrackingOrder((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          chat: [
            ...prev.chat,
            {
              id: `msg-${Date.now() + 1}`,
              sender: 'driver',
              text: randomReply,
              time: 'Ahora'
            }
          ]
        };
      });
    }, 1400);
  };

  const pageVariants = {
    enter: (dir: number) => ({
      x: dir > 0 ? 24 : -24,
      opacity: 0
    }),
    center: {
      x: 0,
      opacity: 1
    },
    exit: (dir: number) => ({
      x: dir > 0 ? -24 : 24,
      opacity: 0
    })
  };

  return (
    <ErrorBoundary>
    <MotionConfig reducedMotion="user">
    <div className="min-h-[100dvh] w-full max-w-full overflow-x-hidden bg-slate-50 dark:bg-[#06070a] text-slate-900 dark:text-zinc-100 flex flex-col font-sans selection:bg-orange-500 selection:text-white transition-colors duration-150">
      {/* Intro Splash Screen con Logo GO y Moto Repartidor antes de iniciar la app */}
      {showIntroSplash && (
        <IntroSplashScreen
          onComplete={() => {
            setShowIntroSplash(false);
            const isDevEntry =
              typeof window !== 'undefined' &&
              new URLSearchParams(window.location.search).get('mode') === 'dev';
            if (!isDevEntry && localStorage.getItem('gd_user_registered_v2') !== 'true') {
              setShowSplashAuth(true);
            }
          }}
        />
      )}
      {isDeveloperAppOpen ? (
        <Suspense fallback={null}>
          <DeveloperConsoleView
            devPin={verifiedDevPin || '22812'}
            broadcasts={liveBroadcasts}
            runtimeConfig={liveRuntimeConfig}
            exchangeRate={currentExchangeRate}
            onExitDeveloperMode={() => {
              setIsDeveloperAppOpen(false);
              if (typeof window !== 'undefined' && window.location.search.includes('mode=dev')) {
                const url = new URL(window.location.href);
                url.searchParams.set('mode', 'driver');
                window.history.replaceState({}, '', url.toString());
              }
            }}
            onDispatchTestOrder={(testOrder) => {
              setAvailableOrders((prev) => [testOrder, ...prev].slice(0, 12));
              setIncomingAlertOrder(testOrder);
            }}
            onOpenVoicePicker={() => setIsVoicePickerOpen(true)}
          />
        </Suspense>
      ) : appMode === 'client' ? (
        <Suspense fallback={null}>
        <>
          {/* Top Client Navbar with Brand, Live Rate, Theme Toggle and Mode Switcher */}
          <Navbar
            currentTab={clientTab}
            onSelectTab={handleSelectClientTab}
            userRole={appMode}
            onToggleRole={() => {
              soundEngine.vibrate(20);
              soundEngine.playAdvanceChime();
              setAppMode('driver');
              localStorage.setItem('gd_app_mode', 'driver');
            }}
            activeOrdersCount={trackingOrder && trackingOrder.status !== 'delivered' ? 1 : 0}
            onOpenLogoModal={() => setIsLogoModalOpen(true)}
            onSignOut={() => handleSignOut()}
            theme={profile.theme}
            onToggleTheme={handleToggleTheme}
          />

          {/* Main Client Content Container with Spring Physics */}
          <main className="flex-1 w-full max-w-5xl mx-auto px-3.5 sm:px-6 pt-5 pb-24 overflow-x-hidden">
            <AnimatePresence mode="wait">
              {/* Página 1: Inicio / Descubrir */}
              {clientTab === 'discover' && (
                <motion.div
                  key="client-discover"
                  initial={{ opacity: 0, y: 15 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -15 }}
                  transition={{ type: 'spring', stiffness: 350, damping: 28 }}
                >
                  <DiscoverView
                    onSelectProduct={(item) => setSelectedProduct(item)}
                    onNavigateToTab={(t) => handleSelectClientTab(t)}
                    onAddToCart={handleAddToCart}
                  />
                </motion.div>
              )}

              {/* Página 2: Explorar / Menú Interactivo */}
              {clientTab === 'explore' && (
                <motion.div
                  key="client-explore"
                  initial={{ opacity: 0, y: 15 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -15 }}
                  transition={{ type: 'spring', stiffness: 350, damping: 28 }}
                >
                  <ExploreMenuView
                    onSelectProduct={(item) => setSelectedProduct(item)}
                    onAddToCart={handleAddToCart}
                  />
                </motion.div>
              )}

              {/* Página 3: Seguimiento de Pedidos en Tiempo Real */}
              {clientTab === 'tracking' && (
                <motion.div
                  key="client-tracking"
                  initial={{ opacity: 0, y: 15 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -15 }}
                  transition={{ type: 'spring', stiffness: 350, damping: 28 }}
                >
                  <TrackingView
                    order={trackingOrder}
                    onAdvanceOrderStatus={handleAdvanceTrackingStatus}
                    onSendMessage={handleSendTrackingMessage}
                    onNewOrderClick={() => handleSelectClientTab('explore')}
                  />
                </motion.div>
              )}

              {/* Página 4: Perfil / Carrito Flotante */}
              {clientTab === 'profile' && (
                <motion.div
                  key="client-profile"
                  initial={{ opacity: 0, y: 15 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -15 }}
                  transition={{ type: 'spring', stiffness: 350, damping: 28 }}
                >
                  <FloatingCartHub
                    cart={cart}
                    onUpdateQuantity={handleUpdateCartQuantity}
                    onClearCart={handleClearCart}
                    walletBalance={walletBalance}
                    transactions={walletTransactions}
                    onCheckout={handleClientCheckout}
                    onNavigateToExplore={() => handleSelectClientTab('explore')}
                  />
                </motion.div>
              )}
            </AnimatePresence>
          </main>

          {/* Floating Dock / Hub (Compact Glassmorphism Bottom Navigation with Spring Physics) */}
          <FloatingDock
            currentTab={clientTab}
            onSelectTab={handleSelectClientTab}
            activeOrdersCount={trackingOrder && trackingOrder.status !== 'delivered' ? 1 : 0}
            cartCount={cart.reduce((sum, c) => sum + c.quantity, 0)}
            showDriverMode={true}
          />

          {/* Shared Element Transition Modal for Product Details */}
          <ExploreMenuModal
            item={selectedProduct}
            onClose={() => setSelectedProduct(null)}
            onAddToCart={handleAddToCart}
          />

          {/* Logo Inspector Modal */}
          <LogoInspectorModal
            isOpen={isLogoModalOpen}
            onClose={() => setIsLogoModalOpen(false)}
          />
        </>
        </Suspense>
      ) : (
        /* =========================================================================
           CONSOLA DE CONDUCTOR PROFESIONAL (RUTAS, TRAFFIC LIGHT GO, BATERÍA <10%)
           ========================================================================= */
        <>
          {/* Top Driver Navbar (Sign Out in Top Bar, Bs/$ Rate & Theme in Menu) */}
          <DriverNavbar
            profile={profile}
            onToggleOnline={handleToggleOnline}
            onOpenSettings={() => goToTab('settings')}
            onOpenHowItWorks={() => setIsHowItWorksOpen(true)}
            onOpenSupport={() => setIsSupportModalOpen(true)}
            onOpenSecurityRegistration={() => setIsSecurityModalOpen(true)}
            onOpenSlideBar={() => setIsSidebarOpen(true)}
            onSignOut={() => handleSignOut()}
            batteryLevel={batteryStatus.level}
            isCharging={batteryStatus.isCharging}
            onOpenBatteryModal={() => setIsBatteryModalOpen(true)}
          />

          {/* Persistent Account Locked Warning Banner */}
          {(profile.isLocked || (profile.healthScore ?? 100) <= 0) && (
            <div
              onClick={() => setIsAccountLockedModalOpen(true)}
              style={{ top: 'calc(4.5rem + env(safe-area-inset-top, 0px))' }}
              className="fixed inset-x-0 z-40 bg-red-600 text-white px-4 py-2 text-xs font-black flex items-center justify-between shadow-2xl cursor-pointer hover:bg-red-700 transition select-none"
            >
              <div className="flex items-center gap-2 min-w-0">
                <Lock className="w-4 h-4 text-white animate-pulse shrink-0" />
                <span className="truncate">Cuenta Bloqueada (Salud en 0%) · No puedes recibir carreras</span>
              </div>
              <span className="underline font-bold text-[11px] shrink-0 ml-2">
                Ver / Desbloquear
              </span>
            </div>
          )}

          {/* Non-blocking Low Battery (< 10%) Notice Banner */}
          <AnimatePresence>
            {batteryStatus.isBelow10Percent && !isLowBatteryBannerDismissed && (
              <motion.div
                initial={{ opacity: 0, y: -12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -12 }}
                transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                style={{
                  top:
                    profile.isLocked || (profile.healthScore ?? 100) <= 0
                      ? 'calc(6.9rem + env(safe-area-inset-top, 0px))'
                      : 'calc(4.75rem + env(safe-area-inset-top, 0px))'
                }}
                className="fixed left-2.5 sm:left-4 right-2.5 sm:right-4 max-w-5xl mx-auto z-[35]"
              >
                <div className="rounded-2xl bg-amber-500 dark:bg-amber-500 text-slate-950 px-3.5 py-2.5 shadow-lg border border-amber-300/60 flex items-center justify-between gap-2.5">
                  <button
                    type="button"
                    onClick={() => setIsBatteryModalOpen(true)}
                    className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer"
                  >
                    <BatteryWarning className="w-4 h-4 text-slate-950 shrink-0" />
                    <span className="text-[11.5px] sm:text-xs font-extrabold leading-snug">
                      Batería en {batteryStatus.level}% · Carga por encima de 10% para poder recibir pedidos
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsLowBatteryBannerDismissed(true)}
                    aria-label="Ocultar aviso de batería"
                    className="p-1.5 rounded-lg bg-black/10 hover:bg-black/20 text-slate-950 transition shrink-0 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Real-Time Ephemeral Developer Broadcast Banner (Rain, Flash Promos, Momentary Alerts) */}
          <LiveBroadcastBanner
            broadcasts={liveBroadcasts}
            weatherMultiplier={liveRuntimeConfig.weatherMultiplier}
            hasTopNoticeAbove={
              Boolean(profile.isLocked || (profile.healthScore ?? 100) <= 0) ||
              (batteryStatus.isBelow10Percent && !isLowBatteryBannerDismissed)
            }
          />

          {/* Main Single-Focused Driver View Container with Pure Fluid Swipe Gestures */}
          <main
            {...swipeHandlers}
            className={`flex-1 w-full mx-auto ${
              currentTab === 'active_delivery'
                ? 'p-0 m-0 max-w-full h-[100dvh] overflow-hidden'
                : 'max-w-5xl px-3.5 sm:px-6 pt-[calc(5rem+env(safe-area-inset-top,0px))] pb-[calc(4.5rem+var(--sab-cta,44px))] h-[100dvh] overflow-y-auto overflow-x-hidden overscroll-y-contain'
            }`}
          >
            <AnimatePresence mode="wait" initial={false} custom={direction}>
              <motion.div
                key={currentTab}
                custom={direction}
                variants={pageVariants}
                initial="enter"
                animate="center"
                exit="exit"
                transition={{
                  duration: 0.17,
                  ease: [0.16, 1, 0.3, 1]
                }}
                className="w-full will-change-transform"
              >
                {/* Tab 1: Ruta Activa */}
                {currentTab === 'active_delivery' && (
                  <ActiveDeliveryView
                    order={activeOrder}
                    driver={profile}
                    onCompleteDelivery={handleCompleteDelivery}
                    onViewAvailable={() => {
                      soundEngine.unlock();
                      soundEngine.prepareTrafficLightSet();
                      setIsOrdersDrawerOpen(true);
                    }}
                    onOpenSupport={() => setIsSupportModalOpen(true)}
                    onResetDemoOrder={handleResetDemoOrder}
                    onDeliveryPhaseChange={setActiveDeliveryPhase}
                  />
                )}

                {/* Tab 2: Pedidos Disponibles */}
                {currentTab === 'available_orders' && (
                  <Suspense fallback={null}>
                    <AvailableOrdersView
                      orders={availableOrders}
                      onAcceptOrder={handleStartTrafficLightAccept}
                      hasActiveDelivery={Boolean(activeOrder && activeOrder.status !== 'delivered')}
                      onOpenHowItWorks={() => setIsHowItWorksOpen(true)}
                      onOpenGoComercios={() => setIsGoComerciosOpen(true)}
                      onOpenIntegrationModal={() => setIsIntegrationModalOpen(true)}
                      profile={profile}
                      batteryLevel={batteryStatus.level}
                      isBatteryBlocked={batteryStatus.isBelow10Percent}
                      onOpenBatteryModal={() => setIsBatteryModalOpen(true)}
                    />
                  </Suspense>
                )}

                {/* Tab 3: Ganancias / Billetera */}
                {currentTab === 'earnings' && (
                  <Suspense fallback={null}>
                    <EarningsView
                      earnings={earnings}
                      onWithdraw={handleWithdrawEarnings}
                    />
                  </Suspense>
                )}

                {/* Tab 4: Ajustes y Configuración */}
                {currentTab === 'settings' && (
                  <Suspense fallback={null}>
                    <SettingsView
                      profile={profile}
                      onUpdateProfile={handleUpdateProfile}
                      onOpenHowItWorks={() => setIsHowItWorksOpen(true)}
                      onOpenSplash={() => setShowSplashAuth(true)}
                      onResetDemoOrder={handleResetDemoOrder}
                      onOpenSupport={() => setIsSupportModalOpen(true)}
                      onOpenSecurityRegistration={() => setIsSecurityModalOpen(true)}
                      onSimulateIncomingOrder={handleSimulateIncomingOrder}
                      onPenaltyUnfulfilledOrder={() => handlePenaltyUnfulfilledOrder('Pedido no entregado o cancelado')}
                      onRestoreHealth={handleRestoreAccountHealth}
                      onOpenHealthModal={() => setIsAccountLockedModalOpen(true)}
                      batteryStatus={batteryStatus}
                      onOpenBatteryModal={() => setIsBatteryModalOpen(true)}
                      onOpenIntegrationModal={() => setIsIntegrationModalOpen(true)}
                      onOpenDeveloperMode={() => setIsDevPinModalOpen(true)}
                    />
                  </Suspense>
                )}
              </motion.div>
            </AnimatePresence>
          </main>

          {/* Subtle Floating Page Slide Indicator (hidden during active route sheet so CTAs stay unobstructed) */}
          {!(currentTab === 'active_delivery' && activeOrder && activeOrder.status !== 'delivered') && (
            <div
              style={{ bottom: 'calc(0.5rem + var(--sab-cta, 44px))' }}
              className="fixed left-1/2 -translate-x-1/2 z-20 pointer-events-none flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-900/60 dark:bg-black/60 backdrop-blur-md border border-white/10 shadow-lg"
            >
              {(['active_delivery', 'available_orders', 'earnings', 'settings'] as DriverAppTab[]).map((tab) => (
                <span
                  key={tab}
                  className={`transition-all duration-300 rounded-full ${
                    currentTab === tab
                      ? 'w-4 h-1.5 bg-orange-500 shadow-[0_0_8px_rgba(249,115,22,0.8)]'
                      : 'w-1.5 h-1.5 bg-white/40'
                  }`}
                />
              ))}
            </div>
          )}

          {/* Slide-Bar Drawer with Tactile Relief and Intense-to-Yellow Gradient */}
          <DriverSidebarDrawer
            isOpen={isSidebarOpen}
            onClose={() => setIsSidebarOpen(false)}
            profile={profile}
            currentTab={currentTab}
            onSelectTab={(tab) => {
              goToTab(tab);
              setIsSidebarOpen(false);
            }}
            onToggleOnline={handleToggleOnline}
            onToggleTheme={handleToggleTheme}
            onUpdateProfile={handleUpdateProfile}
            onOpenSecurityRegistration={() => {
              setIsSidebarOpen(false);
              setIsSecurityModalOpen(true);
            }}
            onOpenSupport={() => {
              setIsSidebarOpen(false);
              setIsSupportModalOpen(true);
            }}
            onOpenHowItWorks={() => {
              setIsSidebarOpen(false);
              setIsHowItWorksOpen(true);
            }}
            onOpenSplash={() => {
              setIsSidebarOpen(false);
              setShowSplashAuth(true);
            }}
            onOpenGoComercios={() => {
              setIsSidebarOpen(false);
              setIsGoComerciosOpen(true);
            }}
            onOpenIntegrationModal={() => {
              setIsSidebarOpen(false);
              setIsIntegrationModalOpen(true);
            }}
            todayEarningsUsd={earnings.reduce((sum, item) => sum + item.amountUsd, 0)}
            batteryLevel={batteryStatus.level}
            isCharging={batteryStatus.isCharging}
            onOpenBatteryModal={() => setIsBatteryModalOpen(true)}
            onOpenAdminUsers={
              profile.googleEmail?.toLowerCase() === ADMIN_EMAIL ||
              profile.role === 'CEO / Fundador' ||
              isAiStudioDevMode()
                ? () => setIsAdminUsersOpen(true)
                : undefined
            }
            onOpenDeveloperMode={() => setIsDevPinModalOpen(true)}
            onOpenVoicePicker={() => {
              setIsSidebarOpen(false);
              setIsVoicePickerOpen(true);
            }}
            onSignOut={() => handleSignOut()}
          />
        </>
      )}

      {/* Global Lazy Modals */}
      <Suspense fallback={null}>
      {/* Interactive Animated Guide: How the App Works */}
      <HowItWorksModal
        isOpen={isHowItWorksOpen}
        onClose={() => setIsHowItWorksOpen(false)}
        onOpenAvailableOrders={() => {
          setAppMode('driver');
          goToTab('available_orders');
        }}
      />

      {/* AI Support and SOS Emergency Modal */}
      <SupportAndEmergencyModal
        isOpen={isSupportModalOpen}
        onClose={() => setIsSupportModalOpen(false)}
        profile={profile}
      />

      {/* Maximum Security KYC Registration Modal */}
      <DriverSecurityRegistrationModal
        isOpen={isSecurityModalOpen}
        onClose={() => setIsSecurityModalOpen(false)}
        initialProfile={profile}
        onSuccess={(updated) => {
          setProfile(updated);
          localStorage.setItem('gd_driver_profile', JSON.stringify(updated));
          setIsSecurityModalOpen(false);
        }}
      />

      {/* Connectivity Indicator */}
      <OfflineIndicator />

      {/* Order Acceptance Confirmation Modal (Reviewing route, kilometers & payout) */}
      <OrderConfirmationModal
        order={orderToConfirm}
        isOpen={Boolean(orderToConfirm)}
        onConfirm={handleConfirmOrder}
        onDecline={handleDeclineOrder}
      />

      {/* Screen with Address details and direct Google Maps Navigation button */}
      <OrderAcceptedSuccessModal
        order={acceptedOrderModal}
        isOpen={Boolean(acceptedOrderModal)}
        onClose={() => setAcceptedOrderModal(null)}
        onNavigateToActiveDelivery={() => setAcceptedOrderModal(null)}
      />

      {/* Initial Registration Screen (Email + Gmail/Other links + Phone SMS verification) */}
      <SplashAndAuthModal
        isOpen={showSplashAuth}
        allowSkip={isUserRegistered && !revokedNotice}
        revokedNotice={revokedNotice}
        initialEmail={isUserRegistered ? (profile.googleEmail || '') : ''}
        initialPhone={isUserRegistered ? (profile.phone || '') : ''}
        initialName={isUserRegistered ? (profile.name || '') : ''}
        onClose={() => setShowSplashAuth(false)}
        onSuccess={(newProfile) => {
          const mergedProfile: DriverProfile = {
            ...profile,
            ...newProfile,
            role: newProfile.role,
            theme: profile.theme || 'dark'
          };
          setProfile(mergedProfile);
          setRevokedNotice('');
          setIsUserRegistered(true);
          localStorage.setItem('gd_user_registered', 'true');
          localStorage.setItem('gd_user_registered_v2', 'true');
          localStorage.setItem('gd_driver_profile', JSON.stringify(mergedProfile));
          setShowSplashAuth(false);
        }}
      />

      {/* Orders Search Drawer (Deslizar hacia arriba con conteo de 30s) */}
      <OrdersSearchDrawer
        isOpen={isOrdersDrawerOpen}
        onClose={() => setIsOrdersDrawerOpen(false)}
        orders={availableOrders}
        onAcceptOrderWithTrafficLight={handleStartTrafficLightAccept}
        onRefreshOrders={handleRefreshAvailableOrders}
        onOpenGoComercios={() => setIsGoComerciosOpen(true)}
        batteryLevel={batteryStatus.level}
        isBatteryBlocked={batteryStatus.isBelow10Percent}
        onOpenBatteryModal={() => {
          setIsOrdersDrawerOpen(false);
          setIsBatteryModalOpen(true);
        }}
      />

      {/* Go Comercios Dispatch & Link Modal */}
      <GoComerciosModal
        isOpen={isGoComerciosOpen}
        onClose={() => setIsGoComerciosOpen(false)}
        onDispatchFromComercios={handleDispatchFromComercios}
        exchangeRate={currentExchangeRate}
      />

      {/* Traffic Light Modal with Voice: "En sus marcas... ¿listos?... ¡GO!" */}
      <TrafficLightGoModal
        isOpen={isTrafficLightOpen}
        onComplete={handleTrafficLightComplete}
        orderDestination={selectedOrderForTraffic?.dropoff.title}
      />

      {/* Account Health & Automatic Lock Modal */}
      <AccountHealthLockedModal
        isOpen={isAccountLockedModalOpen}
        onClose={() => setIsAccountLockedModalOpen(false)}
        profile={profile}
        onRestoreHealth={handleRestoreAccountHealth}
        onOpenSupport={() => setIsSupportModalOpen(true)}
      />

      {/* Battery Security & Diagnostic Modal */}
      <BatterySecurityModal
        isOpen={isBatteryModalOpen}
        onClose={() => setIsBatteryModalOpen(false)}
        batteryStatus={batteryStatus}
      />

      {/* Floating Alert for Incoming External Orders */}
      <IncomingOrderBanner
        order={incomingAlertOrder}
        onAccept={(order) => {
          setIncomingAlertOrder(null);
          handleStartTrafficLightAccept(order);
        }}
        onViewList={() => {
          setIncomingAlertOrder(null);
          goToTab('available_orders');
          setIsOrdersDrawerOpen(true);
        }}
        onDismiss={() => setIncomingAlertOrder(null)}
        exchangeRate={currentExchangeRate}
      />

      {/* Inter-App Order Integration & API Hub Modal */}
      <AppIntegrationModal
        isOpen={isIntegrationModalOpen}
        onClose={() => setIsIntegrationModalOpen(false)}
        currentRate={currentExchangeRate}
      />

      {/* Admin User & Database Management Modal */}
      <AdminUsersModal
        isOpen={isAdminUsersOpen}
        onClose={() => setIsAdminUsersOpen(false)}
      />

      {/* Developer Mode PIN Gate (22812) */}
      <DevPinModal
        isOpen={isDevPinModalOpen}
        onClose={() => setIsDevPinModalOpen(false)}
        onUnlocked={(pin) => {
          setVerifiedDevPin(pin);
          setIsDevPinModalOpen(false);
          setIsDeveloperAppOpen(true);
        }}
      />

      {/* Interactive 7-Voice Audition & Picker Modal */}
      <VoicePickerModal
        isOpen={isVoicePickerOpen}
        onClose={() => setIsVoicePickerOpen(false)}
      />
      </Suspense>
    </div>
    </MotionConfig>
    </ErrorBoundary>
  );
}
