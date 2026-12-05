import React from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  X,
  Battery,
  BatteryCharging,
  BatteryLow,
  BatteryMedium,
  BatteryWarning,
  ShieldAlert,
  Zap,
  RotateCcw,
  CheckCircle2,
  AlertTriangle,
  Lock,
  Smartphone
} from 'lucide-react';
import { BatteryStatus } from '../hooks/useBatteryStatus';

interface BatterySecurityModalProps {
  isOpen: boolean;
  onClose: () => void;
  batteryStatus: BatteryStatus;
}

export const BatterySecurityModal: React.FC<BatterySecurityModalProps> = ({
  isOpen,
  onClose,
  batteryStatus
}) => {
  const {
    level,
    isCharging,
    isSupported,
    isSimulated,
    isBelow10Percent,
    setSimulatedLevel,
    resetToRealBattery
  } = batteryStatus;

  const getBatteryIcon = () => {
    if (isCharging) return <BatteryCharging className="w-8 h-8 text-amber-500 animate-pulse" />;
    if (level < 10) return <BatteryWarning className="w-8 h-8 text-red-500 animate-bounce" />;
    if (level <= 20) return <BatteryLow className="w-8 h-8 text-amber-500" />;
    if (level <= 60) return <BatteryMedium className="w-8 h-8 text-blue-500" />;
    return <Battery className="w-8 h-8 text-emerald-500" />;
  };

  const getStatusColor = () => {
    if (level < 10) return 'text-red-600 dark:text-red-400 bg-red-500/10 border-red-500/30';
    if (level <= 20) return 'text-amber-600 dark:text-amber-400 bg-amber-500/10 border-amber-500/30';
    return 'text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 border-emerald-500/30';
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/60 backdrop-blur-sm"
          />

          <motion.div
            initial={{ scale: 0.94, opacity: 0, y: 12 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            exit={{ scale: 0.96, opacity: 0, y: 8 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            className="relative z-10 w-full max-w-md bg-white dark:bg-[#0c101b] rounded-3xl border border-slate-200 dark:border-white/10 shadow-2xl overflow-hidden"
          >
            {/* Top gradient accent */}
            <div className={`h-1.5 w-full ${level < 10 ? 'bg-gradient-to-r from-red-600 to-amber-500' : 'bg-gradient-to-r from-orange-500 via-amber-500 to-emerald-500'}`} />

            {/* Header */}
            <div className="p-5 flex items-center justify-between border-b border-slate-100 dark:border-white/5">
              <div className="flex items-center gap-2.5">
                <div className={`p-2.5 rounded-2xl border ${getStatusColor()}`}>
                  {getBatteryIcon()}
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                    Estado de Batería
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Regla operativa: Pausa de pedidos si &lt; 10%
                  </p>
                </div>
              </div>

              <button
                onClick={onClose}
                className="p-2 rounded-xl bg-slate-100 dark:bg-white/10 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-white/15 transition active-spring cursor-pointer"
                aria-label="Cerrar modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 max-h-[75vh] overflow-y-auto">
              {/* Battery Level Card */}
              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-white/5 border border-slate-200/80 dark:border-white/10 flex items-center justify-between">
                <div className="space-y-1">
                  <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                    Carga Detectada
                  </span>
                  <div className="flex items-baseline gap-2">
                    <span className="text-3xl font-black font-mono text-slate-900 dark:text-white">
                      {level}%
                    </span>
                    <span className={`text-xs font-bold px-2 py-0.5 rounded-full border ${getStatusColor()}`}>
                      {isBelow10Percent ? 'Batería Baja (< 10%)' : level <= 20 ? 'Precaución' : 'Nivel Óptimo'}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {isSimulated ? 'Modo Simulación / Prueba' : isSupported ? 'Sensor Real del Dispositivo' : 'Sensor Estándar Web'}
                    {isCharging ? ' • Conectado al cargador' : ''}
                  </p>
                </div>

                {/* Visual Battery Bar */}
                <div className="w-10 h-16 rounded-xl border-2 border-slate-300 dark:border-white/20 p-1 flex flex-col justify-end relative">
                  <div className="absolute -top-1.5 left-1/2 -translate-x-1/2 w-4 h-1 rounded-t-sm bg-slate-300 dark:bg-white/20" />
                  <div
                    className={`w-full rounded-md transition-all duration-300 ${
                      level < 10
                        ? 'bg-red-500'
                        : level <= 20
                        ? 'bg-amber-500'
                        : 'bg-emerald-500'
                    }`}
                    style={{ height: `${Math.max(8, level)}%` }}
                  />
                </div>
              </div>

              {/* Status explanation */}
              <div className={`p-4 rounded-2xl border ${isBelow10Percent ? 'bg-amber-500/10 border-amber-500/35 text-amber-950 dark:text-amber-200' : 'bg-blue-500/10 border-blue-500/30 text-blue-900 dark:text-blue-200'}`}>
                <div className="flex items-start gap-2.5">
                  {isBelow10Percent ? (
                    <AlertTriangle className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                  ) : (
                    <CheckCircle2 className="w-5 h-5 text-blue-600 dark:text-blue-400 shrink-0 mt-0.5" />
                  )}
                  <div className="text-xs space-y-1">
                    <p className="font-bold">
                      {isBelow10Percent
                        ? 'Carga por encima de 10% para recibir pedidos'
                        : 'Recepción de pedidos habilitada'}
                    </p>
                    <p className="opacity-90 leading-relaxed">
                      {isBelow10Percent
                        ? 'Tu teléfono está por debajo de 10% de batería. No recibirás nuevas corridas hasta cargar por encima de 10%, pero puedes seguir usando toda la aplicación y completar tu entrega actual sin bloqueos.'
                        : 'El nivel de batería es igual o superior al 10%. Puedes conectarte y recibir pedidos normalmente.'}
                    </p>
                  </div>
                </div>
              </div>

              {/* Simulation Controls for Testing */}
              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-white/5 border border-slate-200/80 dark:border-white/10 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-800 dark:text-white uppercase tracking-wider flex items-center gap-1.5">
                    <Zap className="w-3.5 h-3.5 text-amber-500" />
                    Simular para pruebas
                  </span>
                  {isSimulated && (
                    <button
                      onClick={resetToRealBattery}
                      className="text-[11px] text-orange-600 dark:text-orange-400 hover:underline flex items-center gap-1 font-semibold cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" />
                      Restablecer sensor real
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setSimulatedLevel(8)}
                    className="p-3 rounded-xl bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/30 text-left transition active-spring cursor-pointer"
                  >
                    <div className="flex items-center gap-1.5 text-amber-700 dark:text-amber-400 font-bold text-xs">
                      <BatteryWarning className="w-3.5 h-3.5" />
                      Simular 8% (&lt; 10%)
                    </div>
                    <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">
                      Pausa recepción de corridas
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => setSimulatedLevel(100)}
                    className="p-3 rounded-xl bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/30 text-left transition active-spring cursor-pointer"
                  >
                    <div className="flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400 font-bold text-xs">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Simular 100%
                    </div>
                    <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">
                      Habilita recibir pedidos
                    </p>
                  </button>
                </div>

                {/* Slider */}
                <div className="pt-2 space-y-1.5">
                  <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-300">
                    <span>Ajustar porcentaje manual:</span>
                    <span className="font-mono font-bold">{level}%</span>
                  </div>
                  <input
                    type="range"
                    min="1"
                    max="100"
                    value={level}
                    onChange={(e) => setSimulatedLevel(Number(e.target.value))}
                    className="w-full accent-orange-500 cursor-pointer"
                  />
                  <div className="flex justify-between text-[10px] text-slate-400 font-mono">
                    <span className="text-red-500 font-bold">1% (Sin pedidos)</span>
                    <span className="text-amber-500 font-bold">10% (Mínimo)</span>
                    <span className="text-emerald-500 font-bold">100%</span>
                  </div>
                </div>
              </div>

              {/* Useful Tip Box */}
              <div className="p-3.5 rounded-2xl bg-slate-100/80 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-300 text-xs flex items-start gap-2">
                <BatteryCharging className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                <p className="text-[11px] leading-relaxed">
                  Al cargar el dispositivo por encima del <strong>10%</strong>, podrás conectarte y recibir nuevos pedidos automáticamente.
                </p>
              </div>
            </div>

            {/* Footer */}
            <div className="p-4 bg-slate-50 dark:bg-white/5 border-t border-slate-100 dark:border-white/5 flex justify-end">
              <button
                type="button"
                onClick={onClose}
                className="px-5 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-700 text-white font-bold text-xs shadow-md transition active-spring cursor-pointer"
              >
                Entendido
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
