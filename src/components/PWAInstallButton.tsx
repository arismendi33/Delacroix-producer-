import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  Download,
  Share2,
  Copy,
  Check,
  Share,
  PlusSquare,
  Smartphone,
  X,
  MoreVertical
} from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { soundEngine } from '../utils/soundEffects';

interface PWAInstallButtonProps {
  mode?: 'driver' | 'dev';
  compact?: boolean;
  className?: string;
  inviterName?: string;
}

function resolveFirstName(explicitName?: string): string {
  const clean = (raw?: string) => {
    const trimmed = String(raw || '').trim();
    if (!trimmed) return '';
    const first = trimmed.split(/\s+/)[0] || '';
    if (!first || /^(socio|conductor|repartidor|usuario|invitado)$/i.test(first)) {
      return '';
    }
    return first;
  };

  const fromProp = clean(explicitName);
  if (fromProp) return fromProp;

  try {
    const rawProfile = localStorage.getItem('gd_driver_profile_v1');
    if (rawProfile) {
      const parsed = JSON.parse(rawProfile) as { name?: string };
      const fromStorage = clean(parsed?.name);
      if (fromStorage) return fromStorage;
    }
  } catch {
    // Ignore storage read failure
  }

  return 'Juan';
}

async function copyTextSafely(text: string): Promise<boolean> {
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall through to execCommand copy fallback
  }

  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.top = '-9999px';
    textarea.style.left = '-9999px';
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    textarea.setSelectionRange(0, text.length);
    const copied = document.execCommand('copy');
    document.body.removeChild(textarea);
    return copied;
  } catch {
    return false;
  }
}

function getAutoGithubApkUrl(): string {
  const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env;
  return (env?.VITE_GITHUB_APK_URL || env?.VITE_APK_DOWNLOAD_URL || '').trim();
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  mode = 'driver',
  compact = false,
  className = '',
  inviterName
}) => {
  const { canPromptInstall, isInstalled, isIOS, promptInstall } = usePWAInstall();
  const [showInstructions, setShowInstructions] = useState(false);
  const [showDriverShareModal, setShowDriverShareModal] = useState(false);
  const [sharingAndroid, setSharingAndroid] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [shareFeedback, setShareFeedback] = useState<string | null>(null);
  const [apkUrlOnServer, setApkUrlOnServer] = useState<string | null>(null);

  // Preloaded assets so navigator.share runs inside the immediate user-gesture window
  const preloadedApkFileRef = useRef<File | null>(null);
  const preloadedImageFileRef = useRef<File | null>(null);

  const isDev = mode === 'dev';

  // Preload GO PNG image + probe local Godelivery.apk / app-debug.apk when modal opens
  useEffect(() => {
    if (!showDriverShareModal || isDev || typeof window === 'undefined') return;
    let cancelled = false;

    const preloadShareAssets = async () => {
      // 1. Preload large GO PNG image (~15 KB) for instant Web Share preview
      try {
        const imgResp = await fetch('./pwa-512x512.png', { cache: 'force-cache' });
        if (imgResp.ok) {
          const ct = (imgResp.headers.get('content-type') || '').toLowerCase();
          if (ct.includes('image/')) {
            const imgBlob = await imgResp.blob();
            if (!cancelled && imgBlob.size > 200) {
              preloadedImageFileRef.current = new File([imgBlob], 'GOdelivery.png', {
                type: 'image/png'
              });
            }
          }
        }
      } catch {
        // Ignore image preload errors
      }

      // 2. Check if Godelivery.apk or app-debug.apk binary exists on this host
      const candidates = ['./Godelivery.apk', './app-debug.apk'];
      for (const candidate of candidates) {
        try {
          const probeRes = await fetch(candidate, {
            method: 'GET',
            headers: { Range: 'bytes=0-3' },
            cache: 'no-store'
          });
          if (!probeRes.ok) continue;
          const ct = (probeRes.headers.get('content-type') || '').toLowerCase();
          if (ct.includes('text/html')) continue;
          const headBuf = await probeRes.arrayBuffer();
          const bytes = new Uint8Array(headBuf);
          // APK is a ZIP archive starting with 'P' (0x50) 'K' (0x4B)
          if (bytes.length >= 2 && bytes[0] === 0x50 && bytes[1] === 0x4b) {
            const resolvedUrl = `${window.location.origin}/Godelivery.apk`;
            if (!cancelled) {
              setApkUrlOnServer(resolvedUrl);
            }
            // Preload APK Blob into memory if <= 25 MB so share click never expires user gesture
            try {
              const fullRes = await fetch(candidate, { cache: 'no-store' });
              if (fullRes.ok) {
                const apkBlob = await fullRes.blob();
                if (!cancelled && apkBlob.size > 1024 && apkBlob.size <= 25 * 1024 * 1024) {
                  preloadedApkFileRef.current = new File([apkBlob], 'Godelivery.apk', {
                    type: 'application/vnd.android.package-archive'
                  });
                }
              }
            } catch {
              // Ignore full APK preload error; URL share remains valid
            }
            return;
          }
        } catch {
          // Try next candidate
        }
      }
      if (!cancelled) {
        setApkUrlOnServer(null);
      }
    };

    void preloadShareAssets();
    return () => {
      cancelled = true;
    };
  }, [showDriverShareModal, isDev]);

  // Keep dev install button hidden if already installed in standalone dev mode
  if (isDev && isInstalled) return null;

  const iconSrc = isDev ? '/icon-dev.svg' : '/icon-driver.svg';
  const label = isDev ? 'Instalar Go Dev' : 'Instalar Go Delivery';
  const subLabel = isDev ? 'Ícono GO amarillo · Apple & Android' : 'Compartir app y enlace de descarga';

  const firstName = resolveFirstName(inviterName);
  const inviteMessage = `${firstName} te invita a descargar GOdelivery`;
  const originUrl = typeof window !== 'undefined' ? window.location.origin : '';
  const githubApkUrl = getAutoGithubApkUrl();
  const shareTargetUrl = apkUrlOnServer || githubApkUrl || `${originUrl}/?mode=driver`;

  const handleClick = async () => {
    soundEngine.vibrate(12);
    if (!isDev) {
      setShareFeedback(null);
      setCopiedLink(false);
      setShowDriverShareModal(true);
      return;
    }

    if (canPromptInstall) {
      const accepted = await promptInstall();
      if (!accepted) {
        setShowInstructions(true);
      }
      return;
    }
    setShowInstructions(true);
  };

  const handleCopyLink = async () => {
    soundEngine.vibrate(12);
    const fullCopy = `${inviteMessage}\n${shareTargetUrl}`;
    const ok = await copyTextSafely(fullCopy);
    if (ok) {
      setCopiedLink(true);
      setShareFeedback('Link e invitación copiados al portapapeles.');
      setTimeout(() => {
        setCopiedLink(false);
        setShareFeedback(null);
      }, 3000);
    } else {
      setShareFeedback('Mantén presionado para copiar el enlace manualmente.');
    }
  };

  const handleShareAndroid = async () => {
    soundEngine.vibrate(15);
    setSharingAndroid(true);
    setShareFeedback(null);

    const hasNativeShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';

    try {
      if (hasNativeShare) {
        // Priority 1: Preloaded Godelivery.apk file directly (within immediate user gesture)
        const apkFile = preloadedApkFileRef.current;
        if (apkFile && navigator.canShare?.({ files: [apkFile] })) {
          try {
            await navigator.share({
              title: 'GOdelivery',
              text: inviteMessage,
              files: [apkFile]
            });
            setSharingAndroid(false);
            return;
          } catch (err) {
            if ((err as Error)?.name === 'AbortError') {
              setSharingAndroid(false);
              return;
            }
          }
        }

        // Priority 2: Preloaded large GO image + message + link (never blocked by APK MIME filter)
        const imgFile = preloadedImageFileRef.current;
        if (imgFile && navigator.canShare?.({ files: [imgFile] })) {
          try {
            await navigator.share({
              title: 'GOdelivery',
              text: `${inviteMessage}\n${shareTargetUrl}`,
              files: [imgFile]
            });
            setSharingAndroid(false);
            return;
          } catch (err) {
            if ((err as Error)?.name === 'AbortError') {
              setSharingAndroid(false);
              return;
            }
          }
        }

        // Priority 3: Standard Android Web Share sheet with message + download URL
        try {
          await navigator.share({
            title: 'GOdelivery',
            text: inviteMessage,
            url: shareTargetUrl
          });
          setSharingAndroid(false);
          return;
        } catch (err) {
          if ((err as Error)?.name === 'AbortError') {
            setSharingAndroid(false);
            return;
          }
        }
      }

      // Clean fallback (desktop browser or WebView where navigator.share isn't exposed)
      const copied = await copyTextSafely(`${inviteMessage}\n${shareTargetUrl}`);
      if (copied) {
        setCopiedLink(true);
        setShareFeedback('Invitación y enlace copiados para pegar en cualquier red social.');
        setTimeout(() => setCopiedLink(false), 3000);
      } else {
        setShareFeedback('Usa "Copiar link" para pegarlo en WhatsApp o cualquier red social.');
      }
    } finally {
      setSharingAndroid(false);
    }
  };

  const driverShareModalNode =
    showDriverShareModal && !isDev ? (
      <div
        className="fixed inset-0 z-[120] flex items-center justify-center bg-black/75 backdrop-blur-xs p-4 pb-[max(1rem,var(--sab-cta,44px))]"
        onClick={() => setShowDriverShareModal(false)}
      >
        <div
          onClick={(e) => e.stopPropagation()}
          className="w-full max-w-sm rounded-3xl bg-white dark:bg-[#0e1320] border border-zinc-200 dark:border-white/15 p-5 shadow-2xl text-zinc-900 dark:text-white space-y-4"
        >
          <div className="flex items-center justify-between gap-2">
            <h4 className="text-base font-black truncate">Instalar Go Delivery</h4>
            <button
              type="button"
              onClick={() => setShowDriverShareModal(false)}
              className="p-1.5 rounded-full text-zinc-400 hover:text-zinc-800 dark:hover:text-white cursor-pointer"
              aria-label="Cerrar"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Large GO SVG Showcase */}
          <div className="w-full py-6 px-4 rounded-2xl bg-white border border-zinc-200 shadow-inner flex flex-col items-center justify-center gap-3">
            <img
              src="/icon-driver.svg"
              alt="GO Delivery"
              className="w-40 h-40 sm:w-44 sm:h-44 object-contain"
            />
            <span className="text-xs font-mono font-bold text-zinc-700 bg-zinc-100 border border-zinc-200 px-3 py-1 rounded-lg">
              Godelivery.apk
            </span>
          </div>

          {/* Exact Invitation Message Preview */}
          <div className="p-3.5 rounded-2xl bg-zinc-50 dark:bg-white/[0.04] border border-zinc-200 dark:border-white/10 text-center">
            <p className="text-sm font-extrabold text-zinc-900 dark:text-white">
              {inviteMessage}
            </p>
          </div>

          {/* ONLY TWO ACTIONS: Compartir por Android OR Copiar link */}
          <div className="grid grid-cols-1 gap-2.5">
            <button
              type="button"
              disabled={sharingAndroid}
              onClick={() => void handleShareAndroid()}
              className="w-full h-12 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-sm flex items-center justify-center gap-2 shadow-lg transition active:scale-[0.98] cursor-pointer disabled:opacity-60"
            >
              <Share2 className="w-4 h-4 shrink-0" />
              <span>
                {sharingAndroid ? 'Compartiendo...' : 'Compartir por Android'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => void handleCopyLink()}
              className="w-full h-11 rounded-2xl bg-zinc-900 dark:bg-white text-white dark:text-black font-black text-sm flex items-center justify-center gap-2 transition active:scale-[0.98] cursor-pointer"
            >
              {copiedLink ? (
                <Check className="w-4 h-4 text-emerald-400 dark:text-emerald-600 shrink-0" />
              ) : (
                <Copy className="w-4 h-4 shrink-0" />
              )}
              <span>{copiedLink ? '¡Link copiado!' : 'Copiar link'}</span>
            </button>
          </div>

          {shareFeedback && (
            <p className="text-[11px] text-center font-semibold text-emerald-600 dark:text-emerald-400">
              {shareFeedback}
            </p>
          )}
        </div>
      </div>
    ) : null;

  const devInstructionsModalNode =
    showInstructions && isDev ? (
      <div
        className="fixed inset-0 z-[120] flex items-center justify-center bg-black/65 backdrop-blur-xs p-4"
        onClick={() => setShowInstructions(false)}
      >
        <div
          onClick={(e) => e.stopPropagation()}
          className="w-full max-w-sm rounded-3xl bg-white dark:bg-[#0e1320] border border-zinc-200 dark:border-white/15 p-5 shadow-2xl text-zinc-900 dark:text-white space-y-4"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-3 min-w-0">
              <img
                src={iconSrc}
                alt={label}
                className="w-12 h-12 rounded-2xl border border-black/15 shadow-md shrink-0"
              />
              <div className="min-w-0">
                <h4 className="text-sm font-black truncate">{label}</h4>
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                  Fondo amarillo · Letra GO negra
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setShowInstructions(false)}
              className="p-1.5 rounded-full text-zinc-400 hover:text-zinc-800 dark:hover:text-white cursor-pointer"
              aria-label="Cerrar instrucciones"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {isIOS ? (
            <div className="p-3.5 rounded-2xl bg-zinc-50 dark:bg-white/5 border border-zinc-200 dark:border-white/10 space-y-2.5 text-xs">
              <p className="font-black text-zinc-900 dark:text-white flex items-center gap-1.5">
                <Smartphone className="w-4 h-4" />
                <span>Apple iPhone / iPad (Safari):</span>
              </p>
              <ol className="space-y-1.5 text-zinc-600 dark:text-zinc-300 list-decimal list-inside">
                <li>
                  Toca el botón <strong className="inline-flex items-center gap-1"><Share className="w-3.5 h-3.5 inline" /> Compartir</strong> en la barra inferior de Safari.
                </li>
                <li>
                  Desliza y selecciona <strong className="inline-flex items-center gap-1"><PlusSquare className="w-3.5 h-3.5 inline" /> Añadir a pantalla de inicio</strong>.
                </li>
                <li>Confirma para fijar el ícono GO en tu pantalla de inicio.</li>
              </ol>
            </div>
          ) : (
            <div className="p-3.5 rounded-2xl bg-zinc-50 dark:bg-white/5 border border-zinc-200 dark:border-white/10 space-y-2.5 text-xs">
              <p className="font-black text-zinc-900 dark:text-white flex items-center gap-1.5">
                <Smartphone className="w-4 h-4" />
                <span>Android (Chrome) y Apple (Safari):</span>
              </p>
              <ul className="space-y-1.5 text-zinc-600 dark:text-zinc-300">
                <li>
                  <strong>Android:</strong> Toca <MoreVertical className="w-3.5 h-3.5 inline" /> arriba a la derecha y elige <strong>"Instalar aplicación"</strong> o <strong>"Añadir a pantalla de inicio"</strong>.
                </li>
                <li>
                  <strong>Apple iOS:</strong> En Safari toca <Share className="w-3.5 h-3.5 inline" /> <strong>Compartir</strong> ➔ <strong>"Añadir a pantalla de inicio"</strong>.
                </li>
              </ul>
            </div>
          )}

          <button
            type="button"
            onClick={() => setShowInstructions(false)}
            className="w-full h-10 rounded-xl bg-zinc-900 dark:bg-white text-white dark:text-black text-xs font-black cursor-pointer"
          >
            Entendido
          </button>
        </div>
      </div>
    ) : null;

  return (
    <>
      <button
        type="button"
        onClick={() => void handleClick()}
        className={
          compact
            ? `inline-flex items-center gap-2 px-3 py-1.5 rounded-xl font-bold text-xs transition active:scale-95 cursor-pointer ${
                isDev
                  ? 'bg-[#FFD600] text-black hover:brightness-95 border border-black/15 shadow-xs'
                  : 'bg-white text-black hover:bg-slate-100 border border-slate-300 shadow-xs'
              } ${className}`
            : `w-full p-3 rounded-2xl border flex items-center justify-between gap-3 transition active:scale-[0.99] cursor-pointer ${
                isDev
                  ? 'bg-[#FFD600]/15 hover:bg-[#FFD600]/25 border-[#FFD600]/50 text-zinc-900 dark:text-white'
                  : 'bg-zinc-900 hover:bg-zinc-800 dark:bg-white dark:hover:bg-zinc-100 text-white dark:text-black border-zinc-800 dark:border-white'
              } ${className}`
        }
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <img
            src={iconSrc}
            alt={label}
            className={
              compact
                ? 'w-5 h-5 rounded-md border border-black/15 shrink-0'
                : 'w-9 h-9 rounded-xl border border-black/15 shadow-xs shrink-0'
            }
          />
          <div className="text-left min-w-0">
            <span className="block font-black truncate">{label}</span>
            {!compact && (
              <span className="block text-[10px] opacity-75 truncate">{subLabel}</span>
            )}
          </div>
        </div>
        {isDev ? <Download className="w-4 h-4 shrink-0" /> : <Share2 className="w-4 h-4 shrink-0" />}
      </button>

      {typeof document !== 'undefined' && driverShareModalNode
        ? createPortal(driverShareModalNode, document.body)
        : driverShareModalNode}

      {typeof document !== 'undefined' && devInstructionsModalNode
        ? createPortal(devInstructionsModalNode, document.body)
        : devInstructionsModalNode}
    </>
  );
};
