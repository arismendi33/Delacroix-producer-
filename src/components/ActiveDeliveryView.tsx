import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence, useMotionValue, animate } from 'motion/react';
import { Navigation2 } from 'lucide-react';
import { DriverOrder } from '../types';
import { InteractiveMap } from './InteractiveMap';
import { Phase1PickupScreen } from './Phase1PickupScreen';
import { Phase2PackageScreen } from './Phase2PackageScreen';
import { Phase3OnRouteScreen } from './Phase3OnRouteScreen';
import { Phase4PinScreen } from './Phase4PinScreen';
import { soundEngine } from '../utils/soundEffects';

interface ActiveDeliveryViewProps {
  order: DriverOrder | null;
  driver?: {
    name?: string;
    phone?: string;
    avatar?: string;
    vehicleModel?: string;
    vehiclePlate?: string;
    theme?: 'dark' | 'light';
    isOnline?: boolean;
    vehicleType?: string;
  };
  onAdvanceStatus?: (orderId: string) => void;
  onCompleteDelivery: (orderId: string, enteredPin: string, photoUrl?: string) => boolean;
  onViewAvailable: () => void;
  onOpenSupport?: () => void;
  onResetDemoOrder?: () => void;
  onDeliveryPhaseChange?: (phase: 1 | 2 | 3 | 4) => void;
}

const SHEET_EASE: [number, number, number, number] = [0.16, 1, 0.3, 1];

export const ActiveDeliveryView: React.FC<ActiveDeliveryViewProps> = ({
  order,
  driver,
  onCompleteDelivery,
  onViewAvailable,
  onOpenSupport,
  onDeliveryPhaseChange
}) => {
  // Current active delivery phase: 1: Recogida | 2: Paquete | 3: En Ruta | 4: PIN
  const [deliveryPhase, setDeliveryPhase] = useState<1 | 2 | 3 | 4>(1);
  const [phaseDir, setPhaseDir] = useState<number>(1);
  const [isRoutePanelOpen, setIsRoutePanelOpen] = useState<boolean>(true);

  // Smooth interactive GPU-composited drag-down gesture
  const dragY = useMotionValue(0);
  const touchGestureRef = useRef<{
    active: boolean;
    startY: number;
    startX: number;
    startTime: number;
    canDrag: boolean;
  }>({ active: false, startY: 0, startX: 0, startTime: 0, canDrag: false });

  useEffect(() => {
    if (order?.id) {
      setDeliveryPhase(1);
      onDeliveryPhaseChange?.(1);
      setPhaseDir(1);
      dragY.set(0);
      setIsRoutePanelOpen(true);
    }
  }, [order?.id, dragY, onDeliveryPhaseChange]);

  const changePhase = (nextPhase: 1 | 2 | 3 | 4) => {
    setPhaseDir(nextPhase >= deliveryPhase ? 1 : -1);
    setDeliveryPhase(nextPhase);
    onDeliveryPhaseChange?.(nextPhase);
  };

  const dismissPanel = () => {
    soundEngine.vibrate(18);
    setIsRoutePanelOpen(false);
    dragY.set(0);
  };

  const reopenPanel = () => {
    soundEngine.unlock();
    soundEngine.vibrate(20);
    soundEngine.playAdvanceChime();
    dragY.set(0);
    setIsRoutePanelOpen(true);
  };

  // Pointer drag on top handle (works smoothly on mobile touch and desktop mouse)
  const handleGrabPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    const startY = e.clientY;
    const startTime = Date.now();
    dragY.stop();

    const onMove = (moveEvent: PointerEvent) => {
      const deltaY = Math.max(0, moveEvent.clientY - startY);
      dragY.set(deltaY);
    };

    const onUp = (upEvent: PointerEvent) => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);

      const deltaY = Math.max(0, upEvent.clientY - startY);
      const elapsed = Math.max(1, Date.now() - startTime);
      const velocity = deltaY / elapsed;

      if (deltaY > 70 || (velocity > 0.32 && deltaY > 24)) {
        dismissPanel();
      } else {
        animate(dragY, 0, { duration: 0.18, ease: SHEET_EASE });
      }
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  // Swipe-down anywhere on the route panel when scrolled to top
  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length !== 1) return;
    const target = e.target as HTMLElement | null;
    const scrollable = target?.closest('.overflow-y-auto') as HTMLElement | null;
    const isAtTop = !scrollable || scrollable.scrollTop <= 2;

    touchGestureRef.current = {
      active: false,
      startY: e.touches[0].clientY,
      startX: e.touches[0].clientX,
      startTime: Date.now(),
      canDrag: isAtTop
    };
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    const g = touchGestureRef.current;
    if (!g.canDrag || e.touches.length !== 1) return;

    const deltaY = e.touches[0].clientY - g.startY;
    const deltaX = Math.abs(e.touches[0].clientX - g.startX);

    if (!g.active) {
      if (deltaY > 10 && deltaY > deltaX * 1.2) {
        g.active = true;
        dragY.stop();
      } else if (deltaY < -8 || deltaX > 12) {
        g.canDrag = false;
        return;
      }
    }

    if (g.active) {
      dragY.set(Math.max(0, deltaY));
    }
  };

  const handleTouchEnd = () => {
    const g = touchGestureRef.current;
    if (!g.active) {
      g.canDrag = false;
      return;
    }

    const currentY = dragY.get();
    const elapsed = Math.max(1, Date.now() - g.startTime);
    const velocity = currentY / elapsed;

    g.active = false;
    g.canDrag = false;

    if (currentY > 70 || (velocity > 0.32 && currentY > 24)) {
      dismissPanel();
    } else {
      animate(dragY, 0, { duration: 0.18, ease: SHEET_EASE });
    }
  };

  // If there's NO active order, render full-screen interactive searching map
  if (!order) {
    return (
      <div className="relative w-full h-[100dvh] overflow-hidden select-none bg-slate-100 dark:bg-black">
        <div className="absolute inset-0 z-0">
          <InteractiveMap
            driver={driver}
            status="searching"
            isTracking={false}
          />
        </div>

        {/* SOLO UN BOTÓN FLOTANTE CON LA PALABRA "pedidos" */}
        <div
          className="absolute inset-x-0 z-30 flex items-center justify-center pointer-events-none px-4"
          style={{ bottom: 'calc(1.25rem + 10mm + var(--sab, 28px))' }}
        >
          <motion.button
            type="button"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            whileTap={{ scale: 0.96 }}
            transition={{ duration: 0.18, ease: SHEET_EASE }}
            onClick={() => {
              soundEngine.unlock();
              soundEngine.playNotification();
              onViewAvailable();
            }}
            className="pointer-events-auto h-12 px-10 rounded-full bg-slate-950/92 dark:bg-black/92 text-white border border-white/15 shadow-[0_12px_28px_rgba(0,0,0,0.35)] font-bold text-[13px] tracking-[0.2em] uppercase flex items-center justify-center hover:border-emerald-400/60 hover:bg-black transition-colors duration-150 cursor-pointer will-change-transform"
          >
            pedidos
          </motion.button>
        </div>
      </div>
    );
  }

  // =========================================================================
  // RUTA ACTIVA PERSISTENTE: Mapa siempre full-screen + Sheet GPU-composited
  // =========================================================================
  return (
    <div className="relative w-full h-[100dvh] overflow-hidden bg-slate-950 select-none">
      {/* FULLSCREEN PERSISTENT MAP (Nunca cambia de tamaño, 0 reflows de Leaflet) */}
      <div className="absolute inset-0 z-0">
        <InteractiveMap
          pickup={order.pickup}
          dropoff={order.dropoff}
          pickupCoords={order.pickup.coords}
          dropoffCoords={order.dropoff.coords}
          pickupTitle={order.pickup.title}
          dropoffTitle={order.dropoff.title}
          orderId={order.id}
          status="in_transit_delivery"
          deliveryPhase={deliveryPhase}
          driver={driver}
          isTracking={deliveryPhase === 3}
          distanceKm={order.distanceKm}
          estimatedMinutes={order.estimatedMinutes}
        />
      </div>

      {/* BOTÓN FLOTANTE "EN RUTA" cuando solo se ve el mapa */}
      <AnimatePresence>
        {!isRoutePanelOpen && (
          <motion.div
            key="floating-en-ruta-btn"
            initial={{ opacity: 0, y: 18, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 18, scale: 0.96 }}
            transition={{ duration: 0.18, ease: SHEET_EASE }}
            className="absolute inset-x-0 z-30 flex items-center justify-center pointer-events-none px-4 will-change-transform"
            style={{ bottom: 'calc(1.25rem + 10mm + var(--sab, 28px))' }}
          >
            <motion.button
              type="button"
              whileTap={{ scale: 0.96 }}
              onClick={reopenPanel}
              className="pointer-events-auto h-12 px-8 rounded-full bg-gradient-to-r from-[#FF3700] via-[#FF6A00] to-[#FFAE00] text-white border border-white/25 shadow-[0_12px_28px_rgba(255,90,0,0.42)] font-black text-[13px] tracking-[0.18em] uppercase flex items-center justify-center gap-2 hover:brightness-110 transition-transform duration-150 cursor-pointer"
            >
              <Navigation2 className="w-4 h-4 fill-white shrink-0" />
              <span>en ruta</span>
            </motion.button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* CONTENEDOR DE RUTA GPU-COMPOSITED (Desliza hacia abajo sin recalcular el mapa) */}
      <AnimatePresence>
        {isRoutePanelOpen && (
          <motion.div
            key="route-phases-panel"
            style={{ y: dragY }}
            initial={{ y: '100%', opacity: 0.6 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: '100%', opacity: 0 }}
            transition={{ duration: 0.22, ease: SHEET_EASE }}
            onTouchStart={handleTouchStart}
            onTouchMove={handleTouchMove}
            onTouchEnd={handleTouchEnd}
            onTouchCancel={handleTouchEnd}
            className="absolute inset-x-0 bottom-0 h-[66dvh] sm:h-[60dvh] bg-slate-900 border-t border-white/12 rounded-t-3xl shadow-[0_-12px_36px_rgba(0,0,0,0.55)] z-20 flex flex-col overflow-hidden will-change-transform"
          >
            {/* Interactive Swipe-Down Handle Bar */}
            <div
              onPointerDown={handleGrabPointerDown}
              title="Desliza hacia abajo para ver solo el mapa"
              className="shrink-0 flex items-center justify-center pt-3 pb-2 bg-slate-950 touch-none cursor-grab active:cursor-grabbing"
            >
              <span className="w-12 h-1.5 rounded-full bg-white/30" />
            </div>

            <div className="flex-1 overflow-y-auto flex flex-col min-h-0">
              <AnimatePresence mode="wait" initial={false}>
                {deliveryPhase === 1 && (
                  <motion.div
                    key="phase-1"
                    initial={{ opacity: 0, x: phaseDir * 16 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: phaseDir * -16 }}
                    transition={{ duration: 0.16, ease: SHEET_EASE }}
                    className="w-full flex-1 flex flex-col will-change-transform"
                  >
                    <Phase1PickupScreen
                      order={order}
                      hideMap
                      onAdvanceToPhase2={() => changePhase(2)}
                      onCancelOrBack={dismissPanel}
                    />
                  </motion.div>
                )}

                {deliveryPhase === 2 && (
                  <motion.div
                    key="phase-2"
                    initial={{ opacity: 0, x: phaseDir * 16 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: phaseDir * -16 }}
                    transition={{ duration: 0.16, ease: SHEET_EASE }}
                    className="w-full flex-1 flex flex-col will-change-transform"
                  >
                    <Phase2PackageScreen
                      order={order}
                      onAdvanceToPhase3={() => changePhase(3)}
                      onBackToPhase1={() => changePhase(1)}
                    />
                  </motion.div>
                )}

                {deliveryPhase === 3 && (
                  <motion.div
                    key="phase-3"
                    initial={{ opacity: 0, x: phaseDir * 16 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: phaseDir * -16 }}
                    transition={{ duration: 0.16, ease: SHEET_EASE }}
                    className="w-full flex-1 flex flex-col will-change-transform"
                  >
                    <Phase3OnRouteScreen
                      order={order}
                      hideMap
                      onAdvanceToPhase4={() => changePhase(4)}
                      onBackToPhase2={() => changePhase(2)}
                    />
                  </motion.div>
                )}

                {deliveryPhase === 4 && (
                  <motion.div
                    key="phase-4"
                    initial={{ opacity: 0, x: phaseDir * 16 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: phaseDir * -16 }}
                    transition={{ duration: 0.16, ease: SHEET_EASE }}
                    className="w-full flex-1 flex flex-col will-change-transform"
                  >
                    <Phase4PinScreen
                      order={order}
                      onFinishDelivery={(orderId, pin) => {
                        onCompleteDelivery(orderId, pin);
                        setDeliveryPhase(1);
                        setPhaseDir(1);
                        dragY.set(0);
                        setIsRoutePanelOpen(true);
                      }}
                      onBackToPhase3={() => changePhase(3)}
                      onOpenSupport={onOpenSupport}
                    />
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
