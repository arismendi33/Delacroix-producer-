import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { CloudRain, Zap, AlertTriangle, Megaphone, X, Clock, MapPin } from 'lucide-react';
import { LiveBroadcastItem } from '../services/broadcastSync';

interface LiveBroadcastBannerProps {
  broadcasts: LiveBroadcastItem[];
  weatherMultiplier?: number;
  hasTopNoticeAbove?: boolean;
}

export const LiveBroadcastBanner: React.FC<LiveBroadcastBannerProps> = ({
  broadcasts,
  weatherMultiplier = 1.0,
  hasTopNoticeAbove = false
}) => {
  const [dismissedIds, setDismissedIds] = useState<string[]>([]);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 15000);
    return () => clearInterval(timer);
  }, []);

  const activeItems = broadcasts.filter(
    (b) => b.active && b.expiresAtMs > nowMs && !dismissedIds.includes(b.id)
  );
  const topItem = activeItems[0];

  if (!topItem && weatherMultiplier <= 1.0) return null;

  const renderIcon = (type: LiveBroadcastItem['type']) => {
    if (type === 'weather_rain') return <CloudRain className="w-4 h-4 shrink-0" />;
    if (type === 'promo_bonus') return <Zap className="w-4 h-4 shrink-0" />;
    if (type === 'zone_alert') return <AlertTriangle className="w-4 h-4 shrink-0" />;
    return <Megaphone className="w-4 h-4 shrink-0" />;
  };

  const getThemeClasses = (type: LiveBroadcastItem['type']) => {
    if (type === 'weather_rain') {
      return 'bg-sky-950/92 text-sky-50 border-sky-400/50';
    }
    if (type === 'promo_bonus') {
      return 'bg-emerald-950/92 text-emerald-50 border-emerald-400/50';
    }
    if (type === 'zone_alert') {
      return 'bg-amber-950/92 text-amber-50 border-amber-400/50';
    }
    return 'bg-[#121625]/92 text-white border-[#FF6A00]/55';
  };

  const remainingMin = topItem
    ? Math.max(1, Math.ceil((topItem.expiresAtMs - nowMs) / 60_000))
    : 0;

  return (
    <AnimatePresence>
      {topItem && (
        <motion.div
          key={topItem.id}
          initial={{ opacity: 0, y: -14, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -14, scale: 0.98 }}
          transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
          style={{
            top: hasTopNoticeAbove
              ? 'calc(8.2rem + env(safe-area-inset-top, 0px))'
              : 'calc(4.75rem + env(safe-area-inset-top, 0px))'
          }}
          className="fixed left-2.5 sm:left-4 right-2.5 sm:right-4 max-w-5xl mx-auto z-[34] pointer-events-auto"
        >
          <div
            className={`rounded-2xl px-3.5 py-2.5 border backdrop-blur-md shadow-xl flex items-start justify-between gap-3 ${getThemeClasses(
              topItem.type
            )}`}
          >
            <div className="flex items-start gap-2.5 min-w-0 flex-1">
              <div className="w-8 h-8 rounded-xl bg-white/10 flex items-center justify-center shrink-0 mt-0.5">
                {renderIcon(topItem.type)}
              </div>

              <div className="min-w-0 flex-1 space-y-0.5">
                <div className="flex items-center flex-wrap gap-1.5">
                  <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-md bg-white/15">
                    {topItem.badgeText}
                  </span>
                  {topItem.bonusUsd > 0 && (
                    <span className="text-[10px] font-black font-mono px-2 py-0.5 rounded-md bg-emerald-500 text-slate-950">
                      +${topItem.bonusUsd.toFixed(2)} temporal
                    </span>
                  )}
                  {weatherMultiplier > 1 && (
                    <span className="text-[10px] font-black font-mono px-2 py-0.5 rounded-md bg-amber-400 text-slate-950">
                      Tarifa {weatherMultiplier.toFixed(2)}x
                    </span>
                  )}
                </div>

                <p className="text-xs sm:text-sm font-black leading-snug">
                  {topItem.title}
                </p>
                <p className="text-[11px] opacity-90 leading-relaxed">
                  {topItem.message}
                </p>

                <div className="flex items-center flex-wrap gap-x-3 gap-y-1 text-[10px] opacity-75 pt-0.5">
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="w-3 h-3" /> {topItem.zone}
                  </span>
                  <span className="inline-flex items-center gap-1 font-mono">
                    <Clock className="w-3 h-3" /> Temporal · {remainingMin} min restantes
                  </span>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setDismissedIds((prev) => [...prev, topItem.id])}
              aria-label="Cerrar aviso temporal"
              className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 transition shrink-0 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
