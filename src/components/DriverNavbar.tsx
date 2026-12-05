import React from 'react';
import { Menu } from 'lucide-react';
import { DriverProfile } from '../types';
import { GoStatusButton } from './GoStatusButton';

interface DriverNavbarProps {
  profile: DriverProfile;
  onToggleOnline: () => void;
  onOpenSettings: () => void;
  onOpenHowItWorks?: () => void;
  onOpenSupport?: () => void;
  onOpenSecurityRegistration?: () => void;
  onOpenSlideBar?: () => void;
  onSignOut?: () => void;
  isFloating?: boolean;
  batteryLevel?: number;
  isCharging?: boolean;
  onOpenBatteryModal?: () => void;
}

export const DriverNavbar: React.FC<DriverNavbarProps> = ({
  profile,
  onToggleOnline,
  onOpenSlideBar
}) => {
  return (
    <header
      style={{ top: 'calc(0.625rem + env(safe-area-inset-top, 0px))' }}
      className="fixed left-2.5 sm:left-4 right-2.5 sm:right-4 z-40 max-w-5xl mx-auto transition-all duration-300"
    >
      <div className="relative rounded-2xl backdrop-blur-md bg-white/94 dark:bg-[#0c101b]/94 border border-slate-200/80 dark:border-white/10 shadow-lg shadow-slate-900/5 dark:shadow-black/50 overflow-hidden">
        {/* Hairline Top Brand Accent */}
        <div className="h-[2px] w-full bg-gradient-to-r from-[#FF3700] via-[#FF6E00] to-[#FFBF00]" />

        <div className="px-3 sm:px-4 h-14 flex items-center justify-between gap-3 min-w-0">
          {/* Menu Trigger */}
          {onOpenSlideBar ? (
            <button
              type="button"
              onClick={onOpenSlideBar}
              title="Abrir menú principal"
              className="h-11 px-3 rounded-xl bg-slate-100/90 hover:bg-slate-200/80 dark:bg-white/[0.06] dark:hover:bg-white/[0.12] text-slate-800 dark:text-slate-100 border border-slate-200/80 dark:border-white/10 transition active-spring flex items-center gap-2 shrink-0 cursor-pointer"
              aria-label="Abrir menú lateral"
            >
              <Menu className="w-4 h-4 text-orange-600 dark:text-orange-400 stroke-[2.2]" />
              <span className="text-xs font-bold whitespace-nowrap">Menú</span>
            </button>
          ) : (
            <div />
          )}

          {/* On / Off Driver Status */}
          <GoStatusButton
            isOnline={profile.isOnline}
            onToggle={onToggleOnline}
            size="md"
          />
        </div>
      </div>
    </header>
  );
};
