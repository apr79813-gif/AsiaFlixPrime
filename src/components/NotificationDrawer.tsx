import React, { useState, useEffect } from 'react';
import { ReleaseNotification } from '../types/drama';
import { X, Bell, CheckCheck, Sparkles, Film, ArrowRight, Send, CheckCircle2, AlertTriangle } from 'lucide-react';
import { getWebPushPermission, requestWebPushPermission } from '../services/notificationService';

interface NotificationDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  notifications: ReleaseNotification[];
  onMarkAllAsRead: () => void;
  onClearAll?: () => void;
  onDeleteNotification?: (id: string) => void;
  onSelectNotification: (notif: ReleaseNotification) => void;
  botUsername?: string;
}

export const NotificationDrawer: React.FC<NotificationDrawerProps> = ({
  isOpen,
  onClose,
  notifications,
  onMarkAllAsRead,
  onClearAll,
  onDeleteNotification,
  onSelectNotification,
  botUsername = 'asiaflix_request_bot',
}) => {
  const [pushStatus, setPushStatus] = useState<NotificationPermission | 'unsupported'>('default');

  useEffect(() => {
    if (isOpen) {
      setPushStatus(getWebPushPermission());
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const unreadCount = notifications.filter((n) => !n.isRead).length;

  const handleEnablePush = async () => {
    const granted = await requestWebPushPermission();
    setPushStatus(granted ? 'granted' : 'denied');
  };

  return (
    <div className="afp-app-modal-frame fixed inset-0 z-50 flex justify-end bg-black/80 backdrop-blur-sm animate-fade-in">
      <div 
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md bg-[#111218] border-l border-white/10 h-full flex flex-col shadow-2xl animate-slide-left"
      >
        {/* Header */}
        <div className="p-4 sm:p-5 border-b border-white/10 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-red-500/20 text-[#ff2b54]">
              <Bell className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base font-black text-white">Release Alerts</h3>
                {unreadCount > 0 && (
                  <span className="bg-[#e50914] text-white text-[10px] font-black px-1.5 py-0.2 rounded-full">
                    {unreadCount} New
                  </span>
                )}
              </div>
              <p className="text-xs text-zinc-400">Live updates on drops, issues & fixes</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {unreadCount > 0 && (
              <button
                onClick={onMarkAllAsRead}
                className="text-[11px] font-bold text-zinc-400 hover:text-white flex items-center gap-1 p-1"
                title="Mark all as read"
              >
                <CheckCheck className="w-3.5 h-3.5" />
                <span>Mark Read</span>
              </button>
            )}
            {notifications.length > 0 && onClearAll && (
              <button
                onClick={onClearAll}
                className="text-[11px] font-bold text-red-400 hover:text-red-300 flex items-center gap-1 p-1 hover:bg-red-500/10 rounded transition-colors"
                title="Clear all alerts"
              >
                <span>Clear All</span>
              </button>
            )}
            <button
              onClick={onClose}
              className="p-2 rounded-lg text-zinc-400 hover:text-white hover:bg-white/10 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Audience Notification Channels (Telegram Bot & Native Push) */}
        <div className="p-3.5 bg-gradient-to-r from-red-950/20 via-black/40 to-blue-950/20 border-b border-white/5 space-y-2.5">
          <div className="flex items-center justify-between text-xs">
            <span className="text-zinc-400 font-semibold">Native Device Alerts:</span>
            {pushStatus === 'granted' ? (
              <span className="flex items-center gap-1 text-emerald-400 font-bold text-[11px]">
                <CheckCircle2 className="w-3.5 h-3.5" /> Active on Phone/PC
              </span>
            ) : (
              <button
                onClick={handleEnablePush}
                className="px-2.5 py-1 rounded-lg bg-[#e50914] hover:bg-red-600 text-white text-[11px] font-black transition-all flex items-center gap-1"
              >
                <Bell className="w-3 h-3" />
                <span>Enable Alerts</span>
              </button>
            )}
          </div>

          <a
            href={`https://t.me/${botUsername}?start=notification_hub`}
            target="_blank"
            rel="noopener noreferrer"
            className="w-full py-2 px-3 rounded-xl bg-[#0088cc]/15 hover:bg-[#0088cc]/25 border border-[#0088cc]/30 text-sky-300 text-xs font-bold transition-all flex items-center justify-between group"
          >
            <div className="flex items-center gap-2">
              <Send className="w-3.5 h-3.5 text-sky-400 group-hover:scale-110 transition-transform" />
              <span>Subscribe on Telegram Bot</span>
            </div>
            <span className="text-[10px] bg-sky-500/20 text-sky-200 px-1.5 py-0.5 rounded font-black">
              @{botUsername}
            </span>
          </a>
        </div>

        {/* Notifications list */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {notifications.length === 0 ? (
            <div className="py-16 text-center text-zinc-400">
              <Bell className="w-12 h-12 mx-auto mb-3 text-zinc-600 opacity-60" />
              <p className="text-sm font-bold text-zinc-300">No notifications yet</p>
              <p className="text-xs text-zinc-500 mt-1">
                You will be notified whenever new Hindi dubbed episodes or movies drop!
              </p>
            </div>
          ) : (
            notifications.map((notif) => {
              const isFix = notif.type === 'fix';
              const isIssue = notif.type === 'issue';
              const unreadStyle = isFix
                ? 'bg-gradient-to-r from-[#0e1b18] to-[#11151d] hover:from-[#12241f] hover:to-[#151a24] border-emerald-500/35'
                : isIssue
                ? 'bg-gradient-to-r from-[#1c160e] to-[#14131b] hover:from-[#241c11] hover:to-[#1a1822] border-amber-500/35'
                : 'bg-gradient-to-r from-[#191114] to-[#12131b] hover:from-[#211419] hover:to-[#171824] border-red-500/30';

              return (
                <div
                  key={notif.id}
                  onClick={() => {
                    onSelectNotification(notif);
                    onClose();
                  }}
                  className={`p-3.5 rounded-xl border transition-all cursor-pointer relative overflow-hidden group ${
                    notif.isRead
                      ? 'bg-white/[0.02] hover:bg-white/[0.05] border-white/[0.05]'
                      : unreadStyle
                  }`}
                >
                  {!notif.isRead && (
                    <div
                      className={`absolute top-3 right-3 w-2 h-2 rounded-full animate-pulse ${
                        isFix ? 'bg-emerald-400' : isIssue ? 'bg-amber-400' : 'bg-[#e50914]'
                      }`}
                    />
                  )}

                  <div className="flex items-start gap-3">
                    <div
                      className={`p-2 rounded-lg bg-white/[0.05] shrink-0 mt-0.5 ${
                        isFix ? 'text-emerald-400' : isIssue ? 'text-amber-400' : 'text-red-400'
                      }`}
                    >
                      {isFix ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                      ) : isIssue ? (
                        <AlertTriangle className="w-4 h-4 text-amber-400" />
                      ) : notif.type === 'fhd_remaster' ? (
                        <Sparkles className="w-4 h-4 text-amber-400" />
                      ) : (
                        <Film className="w-4 h-4" />
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap pr-4">
                        <h4 className="text-xs font-black text-white group-hover:text-red-400 transition-colors truncate">
                          {notif.title}
                        </h4>
                        {notif.badge ? (
                          <span
                            className={`text-[9px] font-black uppercase tracking-wider px-1.5 py-0.2 rounded shrink-0 border ${
                              isFix
                                ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/35'
                                : isIssue
                                ? 'bg-amber-500/20 text-amber-300 border-amber-500/35'
                                : 'bg-red-500/20 text-red-300 border-red-500/35'
                            }`}
                          >
                            {notif.badge}
                          </span>
                        ) : (
                          notif.audioType && (
                            <span className="text-[9px] font-black uppercase tracking-wider bg-red-500/20 text-red-300 px-1.5 py-0.2 rounded shrink-0">
                              {notif.audioType}
                            </span>
                          )
                        )}
                      </div>

                      <p className="text-xs text-zinc-300 mt-1 leading-relaxed">
                        {notif.message}
                      </p>

                      <div className="flex items-center justify-between mt-2 pt-2 border-t border-white/5 text-[10px] text-zinc-500">
                        <span>{notif.timestamp}</span>
                        <div className="flex items-center gap-2">
                          {onDeleteNotification && (
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                onDeleteNotification(notif.id);
                              }}
                              className="text-zinc-500 hover:text-red-400 p-0.5 rounded hover:bg-white/10 transition-colors"
                              title="Delete notification"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          )}
                          <span className="text-zinc-400 flex items-center gap-0.5 group-hover:text-white transition-colors font-bold">
                            View Drama <ArrowRight className="w-2.5 h-2.5" />
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
