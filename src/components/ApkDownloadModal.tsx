import React, { useState } from 'react';
import {
  Smartphone,
  Download,
  Copy,
  Check,
  ExternalLink,
  ShieldCheck,
  Terminal,
  Layers,
  Sparkles,
  X
} from 'lucide-react';
import { BrandLogo } from './BrandLogo';
import { PWAInstallButton } from './PWAInstallButton';

interface ApkDownloadModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const ApkDownloadModal: React.FC<ApkDownloadModalProps> = ({ isOpen, onClose }) => {
  const [copied, setCopied] = useState(false);
  const [copiedManifest, setCopiedManifest] = useState(false);
  const [downloadMode, setDownloadMode] = useState<'driver' | 'dev'>('driver');
  const originUrl =
    typeof window !== 'undefined' ? window.location.origin : 'https://ais-dev-...run.app';
  const currentUrl =
    downloadMode === 'dev' ? `${originUrl}/?mode=dev` : `${originUrl}/?mode=driver`;

  const manifestJsonText = JSON.stringify(
    downloadMode === 'dev'
      ? {
          id: '/?mode=dev',
          name: 'Go Delivery · Desarrollador',
          short_name: 'Go Dev',
          description:
            'Consola de Desarrollador Go Delivery: mapa en vivo de flota, alertas temporales y Firebase DB',
          dir: 'ltr',
          lang: 'es',
          start_url: '/?mode=dev',
          scope: '/',
          display: 'standalone',
          orientation: 'any',
          background_color: '#FFD600',
          theme_color: '#FFD600',
          categories: ['developer', 'business', 'utilities'],
          icons: [
            {
              src: `${originUrl}/pwa-dev-192x192.png`,
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any'
            },
            {
              src: `${originUrl}/pwa-dev-maskable-192x192.png`,
              sizes: '192x192',
              type: 'image/png',
              purpose: 'maskable'
            },
            {
              src: `${originUrl}/pwa-dev-512x512.png`,
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any'
            },
            {
              src: `${originUrl}/pwa-dev-maskable-512x512.png`,
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable'
            },
            {
              src: `${originUrl}/icon-dev.svg`,
              sizes: 'any',
              type: 'image/svg+xml',
              purpose: 'any'
            },
            {
              src: `${originUrl}/apple-touch-icon-dev.png`,
              sizes: '180x180',
              type: 'image/png',
              purpose: 'any'
            }
          ]
        }
      : {
          id: '/?mode=driver',
          name: 'Go Delivery · Entregador',
          short_name: 'Go Delivery',
          description: 'App exclusiva para entregadores de Go Delivery en Ciudad Guayana',
          dir: 'ltr',
          lang: 'es',
          start_url: '/?mode=driver',
          scope: '/',
          display: 'standalone',
          orientation: 'any',
          background_color: '#ffffff',
          theme_color: '#ffffff',
          categories: ['travel', 'food', 'shopping', 'business'],
          icons: [
            {
              src: `${originUrl}/pwa-192x192.png`,
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any'
            },
            {
              src: `${originUrl}/pwa-maskable-192x192.png`,
              sizes: '192x192',
              type: 'image/png',
              purpose: 'maskable'
            },
            {
              src: `${originUrl}/pwa-512x512.png`,
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any'
            },
            {
              src: `${originUrl}/pwa-maskable-512x512.png`,
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable'
            },
            {
              src: `${originUrl}/icon-driver.svg`,
              sizes: 'any',
              type: 'image/svg+xml',
              purpose: 'any'
            },
            {
              src: `${originUrl}/icon-maskable.svg`,
              sizes: 'any',
              type: 'image/svg+xml',
              purpose: 'maskable'
            },
            {
              src: `${originUrl}/apple-touch-icon.png`,
              sizes: '180x180',
              type: 'image/png',
              purpose: 'any'
            }
          ]
        },
    null,
    2
  );

  if (!isOpen) return null;

  const copyUrl = () => {
    navigator.clipboard.writeText(currentUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  const copyManifest = () => {
    navigator.clipboard.writeText(manifestJsonText);
    setCopiedManifest(true);
    setTimeout(() => setCopiedManifest(false), 2500);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 overflow-y-auto animate-in fade-in">
      <div className="relative w-full max-w-xl rounded-3xl bg-white dark:bg-[#0c101b] border border-zinc-200 dark:border-white/15 shadow-2xl p-6 sm:p-8 text-zinc-900 dark:text-white my-8">
        {/* Close Button */}
        <button
          onClick={onClose}
          className="absolute top-5 right-5 p-2 rounded-full text-zinc-400 hover:text-zinc-800 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-white/10 transition"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Header with authentic brand logo */}
        <div className="flex items-center gap-3 pb-4 border-b border-zinc-100 dark:border-white/10">
          <BrandLogo variant="emblem" size="md" />
          <div>
            <h2 className="text-xl font-black text-zinc-900 dark:text-white flex items-center gap-2">
              Descargar APK / Instalar Apps GO
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Iconos GO SVG diferenciados para Entregador y Desarrollador
            </p>
          </div>
        </div>

        {/* Differentiated GO SVG Selector Cards */}
        <div className="mt-4 grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => setDownloadMode('driver')}
            className={`p-3 rounded-2xl border text-left transition flex items-center gap-3 cursor-pointer ${
              downloadMode === 'driver'
                ? 'bg-orange-500/10 border-orange-500 ring-2 ring-orange-500/30'
                : 'bg-zinc-50 dark:bg-white/5 border-zinc-200 dark:border-white/10 opacity-75 hover:opacity-100'
            }`}
          >
            <img
              src="/icon-driver.svg"
              alt="GO Entregador"
              className="w-12 h-12 rounded-xl shrink-0 shadow-sm border border-zinc-300 dark:border-white/20"
            />
            <div className="min-w-0">
              <p className="text-xs font-black truncate text-zinc-900 dark:text-white">
                Modo Entregador
              </p>
              <p className="text-[10px] text-zinc-600 dark:text-zinc-300 font-bold truncate">
                Fondo Blanco · GO Negro
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setDownloadMode('dev')}
            className={`p-3 rounded-2xl border text-left transition flex items-center gap-3 cursor-pointer ${
              downloadMode === 'dev'
                ? 'bg-[#FFD600]/20 border-[#FFD600] ring-2 ring-[#FFD600]/40'
                : 'bg-zinc-50 dark:bg-white/5 border-zinc-200 dark:border-white/10 opacity-75 hover:opacity-100'
            }`}
          >
            <img
              src="/icon-dev.svg"
              alt="GO Desarrollador"
              className="w-12 h-12 rounded-xl shrink-0 shadow-sm border border-black/15"
            />
            <div className="min-w-0">
              <p className="text-xs font-black truncate text-zinc-900 dark:text-white">
                Modo Desarrollador
              </p>
              <p className="text-[10px] text-amber-600 dark:text-[#FFD600] font-bold truncate">
                Fondo Amarillo · GO Negro
              </p>
            </div>
          </button>
        </div>

        {/* Installation Methods */}
        <div className="mt-4 space-y-4">
          {/* Method 1: Instant PWA APK-equivalent */}
          <div className="p-4 rounded-2xl bg-orange-50 dark:bg-orange-950/20 border border-orange-200 dark:border-orange-500/30">
            <div className="flex items-start gap-3">
              <img
                src={downloadMode === 'dev' ? '/icon-dev.svg' : '/icon-driver.svg'}
                alt="Icono GO seleccionado"
                className="w-11 h-11 rounded-xl shrink-0 border border-white/20 shadow"
              />
              <div>
                <span className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-orange-700 dark:text-orange-400 bg-orange-100 dark:bg-orange-500/10 px-2 py-0.5 rounded-full border border-orange-200 dark:border-orange-500/20">
                  <Sparkles className="w-3 h-3 text-orange-600 dark:text-orange-400" />{' '}
                  {downloadMode === 'dev' ? 'Instalación App Desarrollador' : 'Instalación App Entregador'}
                </span>
                <h3 className="text-sm font-bold text-zinc-900 dark:text-white mt-1.5">
                  1. Instalar {downloadMode === 'dev' ? 'Go Dev (PIN 22812)' : 'Go Delivery'} en Android y Apple
                </h3>
                <p className="text-xs text-zinc-600 dark:text-zinc-300 mt-1 leading-relaxed">
                  En <strong>Android (Chrome)</strong> selecciona <strong>"Instalar aplicación"</strong> y en <strong>Apple iPhone/iPad (Safari)</strong> toca <strong>Compartir ➔ Añadir a pantalla de inicio</strong> para fijar el ícono <strong>GO {downloadMode === 'dev' ? 'amarillo con letra negra' : 'blanco con letra negra'}</strong>.
                </p>
              </div>
            </div>

            <div className="mt-3">
              <PWAInstallButton mode={downloadMode} />
            </div>

            <div className="mt-3 flex items-center gap-2">
              <input
                type="text"
                readOnly
                value={currentUrl}
                className="w-full text-xs font-mono bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-white/15 rounded-xl px-3 py-2 text-zinc-800 dark:text-zinc-200 truncate"
              />
              <button
                onClick={copyUrl}
                className="shrink-0 flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-orange-500 hover:bg-orange-600 text-white text-xs font-black transition active:scale-95"
              >
                {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                {copied ? 'Copiado' : 'Copiar URL'}
              </button>
            </div>
          </div>

          {/* Method 2: PWABuilder */}
          <div className="p-4 rounded-2xl bg-zinc-50 dark:bg-white/5 border border-zinc-200 dark:border-white/10">
            <h3 className="text-sm font-bold text-zinc-900 dark:text-white flex items-center gap-2">
              <Download className="w-4 h-4 text-orange-600 dark:text-orange-400" />
              2. Generar archivo .APK ({downloadMode === 'dev' ? 'Go Dev' : 'Go Entregador'}) con PWABuilder
            </h3>
            <p className="text-xs text-zinc-600 dark:text-zinc-300 mt-1">
              Cada modo tiene su propio manifiesto e ícono <strong>GO SVG</strong>. Copia el JSON correspondiente y pégalo en <strong>Edit Your Manifest</strong> dentro de PWABuilder:
            </p>

            <div className="mt-3 flex flex-wrap items-center gap-2">
              <button
                onClick={copyManifest}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-black transition active:scale-95 shadow-sm"
              >
                {copiedManifest ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                {copiedManifest
                  ? '¡Manifiesto Copiado!'
                  : `Copiar JSON (${downloadMode === 'dev' ? 'Dev' : 'Entregador'})`}
              </button>

              <a
                href={`https://www.pwabuilder.com/reportcard?site=${encodeURIComponent(currentUrl)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-orange-500 hover:bg-orange-600 text-white text-xs font-black transition active:scale-95 shadow-md"
              >
                <span>Abrir PWABuilder.com</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
          </div>

          {/* OTA Automatic Updates Guarantee Banner */}
          <div className="p-4 rounded-2xl bg-gradient-to-r from-emerald-500/15 via-emerald-500/10 to-teal-500/10 border border-emerald-500/30 text-zinc-800 dark:text-zinc-200">
            <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-400 font-black text-xs uppercase tracking-wider">
              <span className="relative flex h-2.5 w-2.5">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500"></span>
              </span>
              <span>Actualizaciones Over-The-Air (OTA) en Vivo</span>
            </div>
            <p className="text-xs text-zinc-600 dark:text-zinc-300 mt-1 leading-relaxed">
              <strong>Todos los ajustes futuros se sincronizan directamente al APK:</strong> Gracias al Service Worker configurado con <code>skipWaiting</code> y recarga en caliente, cualquier cambio que realices en el código o en la app se descarga e instala automáticamente en el teléfono de tus usuarios sin tener que reinstalar el APK.
            </p>
          </div>

          {/* Method 3: Capacitor Native & Git Push APK CI */}
          <div className="p-4 rounded-2xl bg-zinc-50 dark:bg-white/5 border border-zinc-200 dark:border-white/10">
            <h3 className="text-sm font-bold text-zinc-900 dark:text-white flex items-center gap-2">
              <Terminal className="w-4 h-4 text-orange-600 dark:text-orange-400" />
              3. APK Automático al hacer git push + Capacitor Local
            </h3>
            <p className="text-xs text-zinc-600 dark:text-zinc-300 mt-1">
              El ZIP ya incluye <code>.github/workflows/build-apk.yml</code>, <code>capacitor.config.json</code> y los íconos adaptativos <strong>GO SVG</strong> (<code>resources/</code>, <code>assets/</code> y <code>android-res/</code>). Al hacer <code>git push</code>, GitHub compila el APK con el ícono <strong>GO</strong> automáticamente. En local puedes ejecutar:
            </p>
            <div className="mt-2.5 bg-zinc-900 p-3 rounded-xl border border-zinc-800 font-mono text-[11px] text-orange-400 space-y-1 overflow-x-auto">
              <div>npm run sync:apk-icons && npm run build</div>
              <div>npm install @capacitor/core @capacitor/cli @capacitor/android</div>
              <div>npx cap add android</div>
              <div>npm run apply:android-icons && npx cap sync android</div>
              <div>npx cap open android</div>
            </div>
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-2">
              En Android Studio da clic en <strong>Build ➔ Build APK(s)</strong> (o descarga el APK directo desde GitHub Actions tras tu <code>git push</code>).
            </p>
          </div>
        </div>

        {/* Footer */}
        <div className="mt-6 pt-4 border-t border-zinc-100 dark:border-white/10 flex items-center justify-between">
          <span className="flex items-center gap-1.5 text-xs text-emerald-700 font-medium">
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
            Todo el código es 100% compatible con Capacitor y PWA
          </span>
          <button
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-zinc-100 hover:bg-zinc-200 text-zinc-800 text-xs font-bold transition"
          >
            Cerrar
          </button>
        </div>
      </div>
    </div>
  );
};
