import React, { useState, useEffect } from 'react';
import { Bell, Send, CheckCircle2, X } from 'lucide-react';
import { getWebPushPermission, requestWebPushPermission } from '../services/notificationService';

interface AudienceNotificationBannerProps {
  botUsername?: string;
  onOpenNotificationsDrawer: () => void;
  isWebPortal?: boolean;
}

export const AudienceNotificationBanner: React.FC<AudienceNotificationBannerProps> = ({
  botUsername = 'asiaflix_request_bot',
  onOpenNotificationsDrawer,
  isWebPortal = false,
}) => {
  const [permission, setPermission] = useState<NotificationPermission | 'unsupported'>('default');
  const [isDismissed, setIsDismissed] = useState(false);
  const [justEnabled, setJustEnabled] = useState(false);

  useEffect(() => {
    const current = getWebPushPermission();
    setPermission(current);

    try {
      const savedDismissed = localStorage.getItem('asiaflix_notif_banner_dismissed');
      if (savedDismissed === 'true') {
        setIsDismissed(true);
      }
    } catch {
      // ignore storage restrictions
    }
  }, []);

  const handleEnablePush = async () => {
    if (permission === 'unsupported') {
      onOpenNotificationsDrawer();
      return;
    }
    const granted = await requestWebPushPermission();
    if (granted) {
      setPermission('granted');
      setJustEnabled(true);
      setTimeout(() => {
        setIsDismissed(true);
      }, 3000);
    } else {
      const nextPerm = getWebPushPermission();
      setPermission(nextPerm);
      if (nextPerm === 'unsupported' || nextPerm === 'denied') {
        onOpenNotificationsDrawer();
      }
    }
  };

  const handleDismiss = () => {
    setIsDismissed(true);
    try {
      localStorage.setItem('asiaflix_notif_banner_dismissed', 'true');
    } catch {
      // ignore storage restrictions
    }
  };

  // If already granted and not just clicked, or dismissed, hide banner
  if (isDismissed || (permission === 'granted' && !justEnabled)) {
    return null;
  }

  return (
    <div className="bg-[#09090d] border-b border-[#e50914]/30 px-3 sm:px-4 py-2.5 relative z-30 shadow-md w-full overflow-hidden">
      <div
        className={`max-w-[1600px] mx-auto w-full ${
          isWebPortal
            ? 'flex flex-col md:flex-row md:items-center justify-between gap-2.5'
            : 'flex items-center justify-between gap-2'
        }`}
      >
        {justEnabled ? (
          <div className="flex items-center gap-2.5 text-emerald-400 font-bold text-xs sm:text-[14px]">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 animate-bounce shrink-0" />
            <span>VIP Push Alerts Activated! You will receive instant notifications on this device.</span>
          </div>
        ) : (
          <div className="flex items-start md:items-center gap-2 min-w-0 w-full md:w-auto">
            <span className="p-1.5 rounded-lg bg-[#e50914]/20 text-[#ff2b54] shrink-0">
              <Bell className="w-4 h-4 animate-pulse" />
            </span>
            <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap min-w-0 flex-1">
              <span
                className={`font-black text-white leading-snug ${
                  isWebPortal
                    ? 'text-xs sm:text-[14px] whitespace-normal md:whitespace-nowrap'
                    : 'text-[14px] whitespace-nowrap'
                }`}
              >
                Never Miss a Hindi Dubbed Episode Drop!
              </span>
              <span className="text-[10px] sm:text-[11px] font-black uppercase tracking-wider bg-red-600/30 text-red-300 px-2 py-0.5 rounded-md border border-red-500/30 whitespace-nowrap">
                Instant VIP Alerts
              </span>
              <span className="text-[13px] font-bold text-zinc-300 hidden md:inline whitespace-nowrap">
                • Push alerts &amp; Telegram bot updates
              </span>
            </div>
          </div>
        )}

        {!justEnabled && (
          <div
            className={`flex items-center gap-2 shrink-0 ${
              isWebPortal ? 'w-full md:w-auto justify-between sm:justify-end flex-wrap sm:flex-nowrap md:ml-auto' : 'ml-auto'
            }`}
          >
            <div className="flex items-center gap-2 flex-wrap">
              {/* Notifications / Native Web Push Button */}
              <button
                type="button"
                onClick={handleEnablePush}
                className="px-3 py-1.5 sm:px-3.5 rounded-xl bg-[#e50914] hover:bg-[#ff1e56] text-white text-xs sm:text-[13px] font-black shadow-sm transition-all flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Bell className="w-3.5 h-3.5" />
                <span>{permission === 'unsupported' ? 'Notifications' : 'Allow Phone Alerts'}</span>
              </button>

              {/* Telegram Bot Link */}
              <a
                href={`https://t.me/${botUsername}?start=site_alerts`}
                target="_blank"
                rel="noopener noreferrer"
                className="px-3 py-1.5 sm:px-3.5 rounded-xl bg-[#0088cc]/20 hover:bg-[#0088cc]/30 border border-[#0088cc]/50 text-sky-300 text-xs sm:text-[13px] font-black transition-all flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Telegram Bot Alerts</span>
              </a>
            </div>

            {/* Dismiss */}
            <button
              onClick={handleDismiss}
              className="p-1.5 text-zinc-400 hover:text-white rounded-lg hover:bg-white/10 transition-colors cursor-pointer shrink-0 ml-auto md:ml-0"
              title="Dismiss"
              aria-label="Dismiss banner"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
