import React, { useState } from 'react';
import { X, Volume2, Play, Check, Sparkles, Radio } from 'lucide-react';
import { VOICE_CATALOG, VoicePreset } from '../constants/voices';
import { soundEngine } from '../utils/soundEffects';

interface VoicePickerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onVoiceSelected?: (preset: VoicePreset) => void;
}

const QUICK_TEST_PHRASES = [
  '¡Hola corazón! Vamos directo para el establecimiento por el pedido.',
  'En sus marcas, ¿listos?, ¡GO! Buen viaje para la casa del cliente.',
  '¡Excelente entrega! Ganancia acreditada para tu billetera.'
];

export const VoicePickerModal: React.FC<VoicePickerModalProps> = ({
  isOpen,
  onClose,
  onVoiceSelected
}) => {
  const [selectedId, setSelectedId] = useState<string>(() => soundEngine.getSelectedVoiceId());
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const [customPhrase, setCustomPhrase] = useState<string>('');

  if (!isOpen) return null;

  const playPreset = (preset: VoicePreset, phraseOverride?: string) => {
    soundEngine.unlock();
    setPlayingId(preset.id);

    const textToSpeak = phraseOverride?.trim() || preset.samplePhrase;
    if (phraseOverride?.trim()) {
      const cd = soundEngine.getRemainingCooldownSeconds();
      setStatusNote(
        cd > 0
          ? `Probando "${preset.name}" con voz local (cuota neuronal en espera ${cd}s).`
          : `Generando muestra de "${preset.name}"...`
      );
      soundEngine.speakVenezuelanSweetVoice(
        textToSpeak,
        () => {
          setPlayingId((prev) => (prev === preset.id ? null : prev));
        },
        { presetOverride: preset }
      );
    } else {
      const info = soundEngine.previewVoicePreset(preset.id, (done) => {
        setPlayingId((prev) => (prev === preset.id ? null : prev));
        if (done.cooldownSec > 0 && done.engineUsed === 'local') {
          setStatusNote(
            `Vista previa local instantánea activa (límite de 3 voces/minuto de la API en espera ${done.cooldownSec}s).`
          );
        }
      });
      if (info.cooldownSec > 0 && info.engineUsed === 'local') {
        setStatusNote(
          `Reproduciendo vista previa local (límite temporal de API: ${info.cooldownSec}s).`
        );
      } else if (info.engineUsed === 'gemini') {
        setStatusNote(`Escuchando "${preset.name}" (${preset.engineLabel})...`);
      } else {
        setStatusNote(`Escuchando "${preset.name}" desde el dispositivo.`);
      }
    }

    setTimeout(() => {
      setPlayingId((prev) => (prev === preset.id ? null : prev));
    }, 9500);
  };

  const selectPreset = (preset: VoicePreset) => {
    const saved = soundEngine.setSelectedVoiceId(preset.id);
    setSelectedId(saved.id);
    if (onVoiceSelected) onVoiceSelected(saved);
    playPreset(saved);
  };

  const activePreset = VOICE_CATALOG.find((v) => v.id === selectedId) || VOICE_CATALOG[0];

  return (
    <div
      className="fixed inset-0 z-[75] flex items-center justify-center bg-black/70 backdrop-blur-xs p-3 sm:p-4 overflow-y-auto"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg rounded-3xl bg-white dark:bg-[#0c101b] border border-slate-200 dark:border-white/15 shadow-2xl p-5 sm:p-6 text-slate-900 dark:text-white my-4 space-y-4"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-200/80 dark:border-white/10">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-[#FF3700] to-[#FFAE00] text-white flex items-center justify-center shrink-0 shadow-md">
              <Volume2 className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-black tracking-tight truncate">
                Escuchar y Escoger Voz
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                Voz activa: <strong className="text-orange-600 dark:text-orange-400">{activePreset.name}</strong>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar selector de voces"
            className="p-2 rounded-full text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/10 transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Status feedback */}
        {statusNote && (
          <div className="px-3 py-2 rounded-xl bg-orange-500/10 border border-orange-500/25 text-[11px] font-semibold text-orange-700 dark:text-orange-300 flex items-center gap-2">
            <Radio className="w-3.5 h-3.5 shrink-0 animate-pulse" />
            <span>{statusNote}</span>
          </div>
        )}

        {/* Voice List */}
        <div className="space-y-2 max-h-[46vh] overflow-y-auto pr-1 no-scrollbar">
          {VOICE_CATALOG.map((voice) => {
            const isSelected = selectedId === voice.id;
            const isPlaying = playingId === voice.id;
            return (
              <div
                key={voice.id}
                onClick={() => selectPreset(voice)}
                className={`p-3 rounded-2xl border transition cursor-pointer flex items-center justify-between gap-2.5 ${
                  isSelected
                    ? 'bg-orange-500/12 border-orange-500 ring-1 ring-orange-500/30'
                    : 'bg-slate-50 dark:bg-white/[0.04] border-slate-200 dark:border-white/10 hover:border-orange-500/40'
                }`}
              >
                <div className="min-w-0 flex-1 space-y-0.5">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-xs sm:text-sm font-black truncate">{voice.name}</span>
                    <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-slate-200/80 dark:bg-white/10 text-slate-700 dark:text-slate-300">
                      {voice.genderLabel}
                    </span>
                    {voice.isDefault && (
                      <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-amber-500/20 text-amber-700 dark:text-amber-300 inline-flex items-center gap-0.5">
                        <Sparkles className="w-2.5 h-2.5" /> Original
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                    {voice.description}
                  </p>
                  <span className="text-[10px] font-mono text-orange-600 dark:text-orange-400 block">
                    {voice.engineLabel}
                  </span>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      playPreset(voice, customPhrase);
                    }}
                    className={`h-9 px-3 rounded-xl text-xs font-black inline-flex items-center gap-1.5 transition active:scale-95 cursor-pointer ${
                      isPlaying
                        ? 'bg-orange-500 text-white shadow-md'
                        : 'bg-white dark:bg-white/10 text-slate-800 dark:text-white border border-slate-200 dark:border-white/15 hover:bg-orange-500/15'
                    }`}
                  >
                    {isPlaying ? (
                      <Volume2 className="w-3.5 h-3.5 animate-pulse" />
                    ) : (
                      <Play className="w-3.5 h-3.5" />
                    )}
                    <span>{isPlaying ? 'Sonando...' : 'Escuchar'}</span>
                  </button>

                  {isSelected && (
                    <span
                      title="Voz seleccionada"
                      className="w-8 h-9 rounded-xl bg-emerald-500 text-slate-950 flex items-center justify-center shrink-0"
                    >
                      <Check className="w-4 h-4 stroke-[2.6]" />
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Custom Phrase Tester */}
        <div className="p-3 rounded-2xl bg-slate-100/80 dark:bg-white/[0.04] border border-slate-200/80 dark:border-white/10 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
              Probar frase personalizada con la voz seleccionada:
            </span>
          </div>
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={customPhrase}
              maxLength={140}
              onChange={(e) => setCustomPhrase(e.target.value)}
              placeholder="Ej. Vamos para la casa del cliente..."
              className="flex-1 h-9 rounded-xl bg-white dark:bg-black/40 border border-slate-200 dark:border-white/15 px-3 text-xs text-slate-900 dark:text-white focus:border-orange-500 focus:outline-none"
            />
            <button
              type="button"
              onClick={() => playPreset(activePreset, customPhrase)}
              className="h-9 px-3 rounded-xl bg-gradient-to-r from-[#FF3700] to-[#FFAE00] text-white text-xs font-black shrink-0 cursor-pointer active:scale-95 transition"
            >
              Hablar
            </button>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {QUICK_TEST_PHRASES.map((phrase, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => {
                  setCustomPhrase(phrase);
                  playPreset(activePreset, phrase);
                }}
                className="text-[10px] font-semibold px-2 py-1 rounded-lg bg-white dark:bg-white/10 border border-slate-200 dark:border-white/10 hover:border-orange-500/40 text-slate-600 dark:text-slate-300 truncate max-w-full cursor-pointer"
              >
                {idx === 0 ? 'Probar: Ir al local' : idx === 1 ? 'Probar: Semáforo GO' : 'Probar: Entrega lista'}
              </button>
            ))}
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-2 pt-1">
          <span className="text-[11px] text-slate-500 dark:text-slate-400">
            Toca <strong>Escuchar</strong> para comparar o selecciona una tarjeta para guardarla.
          </span>
          <button
            type="button"
            onClick={onClose}
            className="h-9 px-4 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-950 text-xs font-black shrink-0 cursor-pointer"
          >
            Listo
          </button>
        </div>
      </div>
    </div>
  );
};
