import React, { useState, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X, Terminal, Delete, ShieldCheck, Lock } from 'lucide-react';
import { soundEngine } from '../utils/soundEffects';
import { verifyDeveloperPin } from '../services/broadcastSync';

interface DevPinModalProps {
  isOpen: boolean;
  onClose: () => void;
  onUnlocked: (verifiedPin: string) => void;
}

const DEV_PIN_LENGTH = 5;

export const DevPinModal: React.FC<DevPinModalProps> = ({ isOpen, onClose, onUnlocked }) => {
  const [pin, setPin] = useState('');
  const [error, setError] = useState(false);
  const [verifying, setVerifying] = useState(false);

  const attemptVerify = useCallback(
    async (candidate: string) => {
      if (candidate.length !== DEV_PIN_LENGTH || verifying) return;
      setVerifying(true);
      const valid = await verifyDeveloperPin(candidate);
      setVerifying(false);

      if (valid) {
        soundEngine.unlock();
        soundEngine.playAdvanceChime();
        setPin('');
        setError(false);
        onUnlocked(candidate);
      } else {
        soundEngine.vibrate([60, 40, 60]);
        setError(true);
        setTimeout(() => {
          setPin('');
          setError(false);
        }, 550);
      }
    },
    [onUnlocked, verifying]
  );

  const handleDigit = useCallback(
    (d: string) => {
      if (verifying || pin.length >= DEV_PIN_LENGTH) return;
      soundEngine.vibrate(12);
      const next = pin + d;
      setPin(next);
      setError(false);
      if (next.length === DEV_PIN_LENGTH) {
        void attemptVerify(next);
      }
    },
    [attemptVerify, pin, verifying]
  );

  const handleBackspace = useCallback(() => {
    if (verifying || pin.length === 0) return;
    soundEngine.vibrate(8);
    setPin((prev) => prev.slice(0, -1));
    setError(false);
  }, [pin.length, verifying]);

  useEffect(() => {
    if (!isOpen) {
      setPin('');
      setError(false);
      return;
    }

    const onKeyDown = (e: KeyboardEvent) => {
      if (/^[0-9]$/.test(e.key)) {
        handleDigit(e.key);
      } else if (e.key === 'Backspace') {
        handleBackspace();
      } else if (e.key === 'Escape') {
        onClose();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, handleDigit, handleBackspace, onClose]);

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/75 backdrop-blur-md"
          />

          <motion.div
            initial={{ scale: 0.94, opacity: 0, y: 12 }}
            animate={
              error
                ? { scale: 1, opacity: 1, x: [-8, 8, -6, 6, 0], y: 0 }
                : { scale: 1, opacity: 1, x: 0, y: 0 }
            }
            exit={{ scale: 0.95, opacity: 0, y: 10 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className="relative z-10 w-full max-w-xs bg-[#0b0f19] text-white rounded-3xl border border-white/10 shadow-2xl overflow-hidden"
          >
            <div className="px-5 pt-5 pb-4 border-b border-white/10 flex items-center justify-between">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#FF3700] to-[#FFAE00] flex items-center justify-center shrink-0">
                  <Terminal className="w-4 h-4 text-white" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm font-black tracking-tight truncate">
                    Modo Desarrollador
                  </h3>
                  <p className="text-[11px] text-slate-400 truncate">
                    Ingresa clave de 5 dígitos
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={onClose}
                className="w-8 h-8 rounded-xl bg-white/10 hover:bg-white/15 flex items-center justify-center text-slate-300 cursor-pointer shrink-0"
                aria-label="Cerrar acceso desarrollador"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-5">
              {/* 5-dot PIN display */}
              <div className="flex flex-col items-center gap-2">
                <div className="flex items-center gap-2.5">
                  {[0, 1, 2, 3, 4].map((idx) => {
                    const filled = idx < pin.length;
                    return (
                      <div
                        key={idx}
                        className={`w-10 h-11 rounded-2xl border flex items-center justify-center text-lg font-mono font-black transition-all ${
                          error
                            ? 'border-rose-500 bg-rose-500/15 text-rose-400'
                            : filled
                            ? 'border-[#FF6A00] bg-[#FF6A00]/20 text-white scale-105'
                            : 'border-white/15 bg-white/[0.04] text-slate-500'
                        }`}
                      >
                        {filled ? '•' : ''}
                      </div>
                    );
                  })}
                </div>
                <div className="h-4 flex items-center justify-center text-[11px] font-semibold">
                  {error ? (
                    <span className="text-rose-400 flex items-center gap-1">
                      <Lock className="w-3 h-3" /> Clave incorrecta
                    </span>
                  ) : verifying ? (
                    <span className="text-emerald-400">Verificando...</span>
                  ) : (
                    <span className="text-slate-400 flex items-center gap-1">
                      <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                      Acceso exclusivo desarrollador
                    </span>
                  )}
                </div>
              </div>

              {/* Numeric Keypad */}
              <div className="grid grid-cols-3 gap-2.5">
                {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((digit) => (
                  <button
                    key={digit}
                    type="button"
                    onClick={() => handleDigit(digit)}
                    className="h-12 rounded-2xl bg-white/[0.06] hover:bg-white/12 active:scale-95 border border-white/10 text-base font-black font-mono transition cursor-pointer"
                  >
                    {digit}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={onClose}
                  className="h-12 rounded-2xl bg-white/[0.03] hover:bg-white/10 text-[11px] font-bold text-slate-400 transition cursor-pointer"
                >
                  Salir
                </button>
                <button
                  type="button"
                  onClick={() => handleDigit('0')}
                  className="h-12 rounded-2xl bg-white/[0.06] hover:bg-white/12 active:scale-95 border border-white/10 text-base font-black font-mono transition cursor-pointer"
                >
                  0
                </button>
                <button
                  type="button"
                  onClick={handleBackspace}
                  aria-label="Borrar dígito"
                  className="h-12 rounded-2xl bg-white/[0.06] hover:bg-white/12 active:scale-95 border border-white/10 flex items-center justify-center text-slate-300 transition cursor-pointer"
                >
                  <Delete className="w-4 h-4" />
                </button>
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
