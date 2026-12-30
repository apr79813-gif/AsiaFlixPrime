import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ShieldCheck, ExternalLink, RefreshCw, Lock, CheckCircle2, AlertTriangle, Send } from 'lucide-react';

export interface TelegramChannelGateModalProps {
  isOpen: boolean;
  deviceInstallId: string;
  email?: string;
  botUsername?: string;
  channelInviteUrl?: string;
  initialStatus?: string;
  onVerified: (info?: { telegramUserId?: string; telegramUsername?: string; telegramName?: string }) => void;
}

type GateStatus = 'idle' | 'initializing' | 'waiting' | 'verified' | 'not_subscribed' | 'device_locked' | 'revoked' | 'expired' | 'error';

export const TelegramChannelGateModal: React.FC<TelegramChannelGateModalProps> = ({
  isOpen,
  deviceInstallId,
  email,
  botUsername: initialBotUsername = 'asiaflix_request_bot',
  channelInviteUrl: initialInviteUrl = 'https://t.me/asiaflixprimeofficial',
  initialStatus,
  onVerified,
}) => {
  const [status, setStatus] = useState<GateStatus>(() => {
    if (initialStatus === 'device_locked') return 'device_locked';
    if (initialStatus === 'revoked') return 'revoked';
    if (initialStatus === 'not_subscribed') return 'not_subscribed';
    return 'idle';
  });
  const [sessionCode, setSessionCode] = useState<string>('');
  const [deepLink, setDeepLink] = useState<string>('');
  const [botUsername, setBotUsername] = useState<string>(initialBotUsername.replace(/^@+/, '') || 'asiaflix_request_bot');
  const [channelInviteUrl, setChannelInviteUrl] = useState<string>(initialInviteUrl || 'https://t.me/asiaflixprimeofficial');
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [isRechecking, setIsRechecking] = useState<boolean>(false);
  const pollTimerRef = useRef<number | null>(null);

  const stopPolling = useCallback(() => {
    if (pollTimerRef.current !== null) {
      window.clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    if (initialBotUsername) setBotUsername(initialBotUsername.replace(/^@+/, '') || 'asiaflix_request_bot');
    if (initialInviteUrl) setChannelInviteUrl(initialInviteUrl);
  }, [initialBotUsername, initialInviteUrl]);

  useEffect(() => {
    if (!isOpen) {
      stopPolling();
      return;
    }
    if (initialStatus === 'revoked') setStatus('revoked');
    else if (initialStatus === 'device_locked') setStatus('device_locked');
    else if (initialStatus === 'not_subscribed') setStatus('not_subscribed');
    return () => stopPolling();
  }, [isOpen, initialStatus, stopPolling]);

  const pollSessionStatus = useCallback(
    async (code: string) => {
      if (!code) return;
      try {
        const resp = await fetch('/api/telegram/verify-member', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'status',
            sessionCode: code,
            deviceInstallId,
          }),
        });
        if (!resp.ok) return;
        const data = (await resp.json()) as {
          ok?: boolean;
          verified?: boolean;
          status?: string;
          telegramUserId?: string;
          telegramUsername?: string;
          telegramName?: string;
        };
        if (data.verified || data.status === 'verified') {
          stopPolling();
          setStatus('verified');
          window.setTimeout(() => {
            onVerified({
              telegramUserId: data.telegramUserId,
              telegramUsername: data.telegramUsername,
              telegramName: data.telegramName,
            });
          }, 450);
          return;
        }
        if (data.status === 'not_subscribed') setStatus('not_subscribed');
        else if (data.status === 'device_locked') {
          stopPolling();
          setStatus('device_locked');
        } else if (data.status === 'revoked') {
          stopPolling();
          setStatus('revoked');
        } else if (data.status === 'expired') {
          stopPolling();
          setStatus('expired');
        }
      } catch {
        // Silent retry on next poll tick
      }
    },
    [deviceInstallId, onVerified, stopPolling]
  );

  const startVerification = useCallback(async () => {
    stopPolling();
    setStatus('initializing');
    setErrorMsg('');
    try {
      const resp = await fetch('/api/telegram/verify-member', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'init',
          deviceInstallId,
          email: email || '',
        }),
      });
      const data = (await resp.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        sessionCode?: string;
        botUsername?: string;
        channelInviteUrl?: string;
        deepLink?: string;
      };
      if (!resp.ok || !data.ok || !data.sessionCode) {
        setStatus('error');
        setErrorMsg(data.error || 'Could not start verification. Please try again.');
        return;
      }
      const cleanBot = (data.botUsername || botUsername || 'asiaflix_request_bot').replace(/^@+/, '');
      const link = data.deepLink || `https://t.me/${cleanBot}?start=verify_${data.sessionCode}`;
      setBotUsername(cleanBot);
      if (data.channelInviteUrl) setChannelInviteUrl(data.channelInviteUrl);
      setSessionCode(data.sessionCode);
      setDeepLink(link);
      setStatus('waiting');

      pollTimerRef.current = window.setInterval(() => {
        void pollSessionStatus(data.sessionCode!);
      }, 3000);

      // Attempt opening Telegram directly
      const nativeBridge = (window as unknown as { AsiaFlixNative?: { openExternalApp?: (u: string) => void } }).AsiaFlixNative;
      if (nativeBridge && typeof nativeBridge.openExternalApp === 'function') {
        nativeBridge.openExternalApp(link);
      } else {
        try {
          window.open(link, '_blank', 'noopener,noreferrer');
        } catch {
          // User can tap the button below
        }
      }
    } catch {
      setStatus('error');
      setErrorMsg('Network issue while starting verification.');
    }
  }, [botUsername, deviceInstallId, email, pollSessionStatus, stopPolling]);

  const handleManualRecheck = useCallback(async () => {
    setIsRechecking(true);
    setErrorMsg('');
    try {
      if (sessionCode) {
        await pollSessionStatus(sessionCode);
      }
      const resp = await fetch('/api/telegram/verify-member', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'recheck',
          deviceInstallId,
          forceFresh: true,
        }),
      });
      const data = (await resp.json().catch(() => ({}))) as {
        verified?: boolean;
        status?: string;
        member?: { telegramUserId?: string; telegramUsername?: string; telegramName?: string };
      };
      if (data.verified) {
        stopPolling();
        setStatus('verified');
        window.setTimeout(() => {
          onVerified(data.member);
        }, 300);
      } else if (data.status === 'revoked') {
        setStatus('revoked');
      } else if (data.status === 'not_subscribed') {
        setStatus('not_subscribed');
      }
    } catch {
      setErrorMsg('Could not check status right now.');
    } finally {
      setIsRechecking(false);
    }
  }, [deviceInstallId, onVerified, pollSessionStatus, sessionCode, stopPolling]);

  const returnCheckInFlightRef = useRef<boolean>(false);

  useEffect(() => {
    if (!isOpen || status !== 'waiting' || !sessionCode) return;

    const triggerInstantReturnCheck = () => {
      if (returnCheckInFlightRef.current) return;
      returnCheckInFlightRef.current = true;
      void (async () => {
        try {
          await pollSessionStatus(sessionCode);
          const resp = await fetch('/api/telegram/verify-member', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              action: 'recheck',
              deviceInstallId,
              forceFresh: true,
            }),
          });
          if (!resp.ok) return;
          const data = (await resp.json().catch(() => ({}))) as {
            verified?: boolean;
            status?: string;
            member?: { telegramUserId?: string; telegramUsername?: string; telegramName?: string };
          };
          if (data.verified) {
            stopPolling();
            setStatus('verified');
            window.setTimeout(() => {
              onVerified(data.member);
            }, 300);
          } else if (data.status === 'revoked') {
            stopPolling();
            setStatus('revoked');
          } else if (data.status === 'device_locked') {
            stopPolling();
            setStatus('device_locked');
          } else if (data.status === 'not_subscribed') {
            setStatus('not_subscribed');
          }
        } catch {
          // Silent retry on next poll tick
        } finally {
          window.setTimeout(() => {
            returnCheckInFlightRef.current = false;
          }, 500);
        }
      })();
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        triggerInstantReturnCheck();
      }
    };

    window.addEventListener('focus', triggerInstantReturnCheck);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      window.removeEventListener('focus', triggerInstantReturnCheck);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [deviceInstallId, isOpen, onVerified, pollSessionStatus, sessionCode, status, stopPolling]);

  if (!isOpen) return null;

  return (
    <div
      data-afp-no-click-ad="true"
      className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-black/95 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-labelledby="tg-gate-title"
    >
      <div className="w-full max-w-md rounded-2xl bg-[#0e1018] border border-white/15 p-6 shadow-2xl space-y-5 text-white">
        <div className="flex items-start gap-3">
          <div className="w-11 h-11 rounded-xl bg-sky-500/20 border border-sky-400/40 flex items-center justify-center shrink-0">
            {status === 'revoked' || status === 'device_locked' ? (
              <Lock className="w-5 h-5 text-rose-400" />
            ) : status === 'verified' ? (
              <CheckCircle2 className="w-5 h-5 text-emerald-400" />
            ) : (
              <ShieldCheck className="w-5 h-5 text-sky-400" />
            )}
          </div>
          <div className="space-y-1 min-w-0">
            <h2 id="tg-gate-title" className="text-lg font-black tracking-tight text-white">
              Official Channel Verification
            </h2>
            <p className="text-xs text-zinc-400 leading-relaxed">
              Join our official Telegram channel and verify with <span className="text-sky-300 font-semibold">@{botUsername}</span> to unlock streaming on this device.
            </p>
          </div>
        </div>

        {(status === 'not_subscribed' || status === 'device_locked' || status === 'revoked' || status === 'expired' || status === 'error') && (
          <div
            className={`rounded-xl p-3 border text-xs flex items-start gap-2.5 ${
              status === 'revoked' || status === 'device_locked' || status === 'error'
                ? 'bg-rose-500/12 border-rose-400/35 text-rose-200'
                : 'bg-amber-500/12 border-amber-400/35 text-amber-200'
            }`}
          >
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>
              {status === 'not_subscribed' && 'You are not currently subscribed to the official channel. Please join first, then verify.'}
              {status === 'device_locked' && 'This Telegram account is already linked to another device. Ask the admin to unbind the previous device if you switched phones.'}
              {status === 'revoked' && 'Access for this Telegram account has been revoked by the administrator.'}
              {status === 'expired' && 'Your verification code expired. Tap Step 2 below to generate a fresh code.'}
              {status === 'error' && (errorMsg || 'Verification could not be completed. Please retry.')}
            </span>
          </div>
        )}

        {status === 'verified' && (
          <div className="rounded-xl p-3.5 border border-emerald-400/40 bg-emerald-500/12 text-emerald-200 text-xs font-bold flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>Membership confirmed! Unlocking app…</span>
          </div>
        )}

        <div className="space-y-3">
          <a
            href={channelInviteUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => e.stopPropagation()}
            className="w-full py-3 px-4 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] border border-white/15 text-white font-bold text-sm flex items-center justify-between transition-colors"
          >
            <span className="flex items-center gap-2.5">
              <span className="w-6 h-6 rounded-full bg-sky-500/25 text-sky-300 text-xs font-black flex items-center justify-center">
                1
              </span>
              Join Official Channel
            </span>
            <ExternalLink className="w-4 h-4 text-zinc-300 shrink-0" />
          </a>

          <button
            type="button"
            disabled={status === 'initializing' || status === 'verified' || status === 'revoked'}
            onClick={(e) => {
              e.stopPropagation();
              void startVerification();
            }}
            className="w-full py-3 px-4 rounded-xl bg-gradient-to-r from-sky-500 to-blue-600 hover:brightness-110 disabled:opacity-50 text-white font-black text-sm flex items-center justify-between cursor-pointer transition-all"
          >
            <span className="flex items-center gap-2.5">
              <span className="w-6 h-6 rounded-full bg-black/25 text-white text-xs font-black flex items-center justify-center">
                2
              </span>
              {status === 'initializing'
                ? 'Preparing Code…'
                : status === 'waiting'
                  ? `Open @${botUsername} Again`
                  : `Verify with @${botUsername}`}
            </span>
            <Send className="w-4 h-4 shrink-0" />
          </button>
        </div>

        {status === 'waiting' && sessionCode && (
          <div className="rounded-xl bg-black/50 border border-sky-500/30 p-3 text-center space-y-1.5">
            <p className="text-[11px] text-zinc-400">
              Tap <span className="text-white font-bold">Start</span> in Telegram DM — waiting for confirmation…
            </p>
            <p className="text-xs font-mono font-bold tracking-widest text-sky-300">CODE: {sessionCode}</p>
            {deepLink && (
              <a
                href={deepLink}
                target="_blank"
                rel="noopener noreferrer"
                onClick={(e) => e.stopPropagation()}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-sky-400 hover:underline pt-1"
              >
                Open verification link <ExternalLink className="w-3 h-3" />
              </a>
            )}
          </div>
        )}

        <div className="flex items-center justify-between gap-2 pt-1">
          <p className="text-[10.5px] text-zinc-500">1 Telegram account = 1 active device</p>
          <button
            type="button"
            disabled={isRechecking || status === 'verified'}
            onClick={(e) => {
              e.stopPropagation();
              void handleManualRecheck();
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/[0.08] hover:bg-white/[0.15] border border-white/12 text-[11px] font-bold text-zinc-200 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isRechecking ? 'animate-spin' : ''}`} />
            Check Status
          </button>
        </div>
      </div>
    </div>
  );
};

export default TelegramChannelGateModal;
