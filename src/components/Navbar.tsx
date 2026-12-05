import React from 'react';
import {
  Bike,
  ArrowRightLeft,
  LogOut
} from 'lucide-react';
import { AppTab, UserRole, ThemeMode } from '../types';
import { PWAInstallButton } from './PWAInstallButton';
import { BrandLogo } from './BrandLogo';
import { soundEngine } from '../utils/soundEffects';

interface NavbarProps {
  currentTab: AppTab;
  onSelectTab: (tab: AppTab) => void;
  userRole: UserRole;
  onToggleRole: () => void;
  activeOrdersCount: number;
  onOpenLogoModal: () => void;
  onSignOut?: () => void;
  theme?: ThemeMode;
  onToggleTheme?: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  onSelectTab,
  userRole,
  onToggleRole,
  onSignOut
}) => {
  return (
    <header className="sticky top-0 z-40 w-full backdrop-blur-xl bg-white/90 dark:bg-[#090d18]/90 border-b border-slate-200/80 dark:border-white/10 transition-all select-none">
      <div className="max-w-6xl mx-auto px-3 sm:px-6">
        <div className="flex items-center justify-between h-14 sm:h-16 gap-2 min-w-0">
          {/* Brand & Sign Out */}
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <div
              onClick={() => onSelectTab('discover')}
              className="flex items-center gap-2 cursor-pointer group shrink-0"
              title="Go Delivery - Inicio"
            >
              <BrandLogo variant="emblem" size="md" showSubtitle={false} />
            </div>

            {onSignOut && (
              <button
                type="button"
                onClick={() => {
                  soundEngine.vibrate(12);
                  onSignOut();
                }}
                className="h-9 px-2.5 rounded-xl flex items-center gap-1.5 text-[11px] font-bold whitespace-nowrap bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/35 text-rose-600 dark:text-rose-400 cursor-pointer transition active:scale-95 shrink-0"
                title="Cerrar sesión (Salir)"
              >
                <LogOut className="w-3.5 h-3.5 shrink-0" />
                <span>Salir</span>
              </button>
            )}
          </div>

          {/* Right Action Controls */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                soundEngine.vibrate(20);
                soundEngine.playAdvanceChime();
                onToggleRole();
              }}
              title="Cambiar entre vista de Cliente y Repartidor"
              className={`h-9 px-3 rounded-xl flex items-center gap-1.5 border text-xs font-bold whitespace-nowrap transition active:scale-95 cursor-pointer ${
                userRole === 'driver'
                  ? 'bg-gradient-to-r from-orange-500 to-amber-500 text-white border-transparent shadow-sm'
                  : 'bg-slate-100 dark:bg-white/[0.06] border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-200 hover:bg-slate-200/80 dark:hover:bg-white/10'
              }`}
            >
              {userRole === 'driver' ? (
                <>
                  <Bike className="w-3.5 h-3.5 shrink-0" />
                  <span>Conductor</span>
                </>
              ) : (
                <>
                  <ArrowRightLeft className="w-3.5 h-3.5 shrink-0 text-orange-500" />
                  <span>Conductor</span>
                </>
              )}
            </button>

            <PWAInstallButton compact />
          </div>
        </div>
      </div>
    </header>
  );
};
