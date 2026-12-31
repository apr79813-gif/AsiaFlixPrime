import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ShieldCheck,
  ExternalLink,
  RefreshCw,
  Lock,
  CheckCircle2,
  AlertTriangle,
  Send,
  KeyRound,
  UserCheck,
  Loader2,
} from 'lucide-react';
import {
  DemoSessionState,
  detectClientDeviceType,
  getPersistentDeviceId,
  saveDemoSession,
  saveTgVerifyToken,
} from '../utils/deviceIdentity';

export interface TelegramChannelGateModalProps {
  isOpen: boolean;
  deviceInstallId: string;
  email?: string;
  botUsername?: string;
  channelInviteUrl?: string;
  initialStatus?: string;
  initialError?: string;
  onVerified: (info?: { telegramUserId?: string; telegramUsername?: string; telegramName?: string; verifyToken?: string }) => void;
  onDemoVerified?: (session: DemoSessionState) => void;
}

type GateStatus =
  | 'idle'
  | 'initializing'
  | 'waiting'
  | 'verified'
  | 'not_subscribed'
  | 'device_locked'
  | 'revoked'
  | 'expired'
  | 'error';

function mapVerifyErrorMessage(code?: string, fallback?: string): string {
  switch (code) {
    case 'NOT_JOINED_CHANNEL':
      return 'You have not joined the official Telegram channel yet. Please join first, then tap Verify Again.';
    case 'INVALID_OR_EXPIRED_CODE':
      return 'This verification code is invalid or expired. Tap "Get New Code" to start again.';
    case 'DEVICE_LIMIT_MOBILE':
      return 'Phone limit reached: This account is already active on 1 phone. A second phone is not allowed.';
    case 'DEVICE_LIMIT_DESKTOP':
      return 'Desktop limit reached: This account is already active on 1 Windows/Mac PC. A second PC is not allowed.';
    case 'DEVICE_TYPE_SPOOFED':
      return 'Device type mismatch detected. Please refresh the app and try again.';
    case 'BOT_CONFIG_ERROR':
      return 'Verification bot configuration error. Please notify the administrator.';
    case 'TELEGRAM_API_UNAVAILABLE':
      return 'Telegram verification is temporarily unavailable. Please tap Retry in a moment.';
    case 'DEMO_EXPIRED':
      return 'This Demo Account has expired.';
    default:
      return fallback || 'Verification could not be completed. Please tap Retry.';
  }
}

export const TelegramChannelGateModal: React.FC<TelegramChannelGateModalProps> = ({
  isOpen,
  deviceInstallId,
  email,
  botUsername: initialBotUsername = 'asiaflix_request_bot',
  channelInviteUrl: initialInviteUrl = 'https://t.me/asiaflixprimeofficial',
  initialStatus,
  initialError,
  onVerified,
  onDemoVerified,
}) => {
  const [activeTab, setActiveTab] = useState<'telegram' | 'demo'>('telegram');
  const [status, setStatus] = useState<GateStatus>(() => {
    if (initialStatus === 'device_locked') return 'device_locked';
    if (initialStatus === 'revoked') return 'revoked';
    if (initialStatus === 'not_subscribed') return 'not_subscribed';
    if (initialStatus === 'demo_expired') return 'error';
    return 'idle';
  });
  const [sessionCode, setSessionCode] = useState<string>('');
  const [deepLink, setDeepLink] = useState<string>('');
  const [botUsername, setBotUsername] = useState<string>(initialBotUsername.replace(/^@+/, '') || 'asiaflix_request_bot');
  const [channelInviteUrl, setChannelInviteUrl] = useState<string>(initialInviteUrl || 'https://t.me/asiaflixprimeofficial');
  const [errorMsg, setErrorMsg] = useState<string>(initialError || '');
  const [isRechecking, setIsRechecking] = useState<boolean>(false);
  const pollTimerRef = useRef<number | null>(null);

  // Demo account form state
  const [demoEmail, setDemoEmail] = useState<string>('');
  const [demoPassword, setDemoPassword] = useState<string>('');
  const [demoLoading, setDemoLoading] = useState<boolean>(false);
  const [demoError, setDemoError] = useState<string>(initialStatus === 'demo_expired' ? 'This Demo Account has expired.' : '');

  const resolvedDeviceId = deviceInstallId || getPersistentDeviceId();
  const deviceType = detectClientDeviceType();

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
    if (initialError) setErrorMsg(initialError);
    if (initialStatus === 'revoked') setStatus('revoked');
    else if (initialStatus === 'device_locked') setStatus('device_locked');
    else if (initialStatus === 'not_subscribed') setStatus('not_subscribed');
    else if (initialStatus === 'demo_expired') {
      setActiveTab('demo');
      setDemoError('This Demo Account has expired.');
    }
    return () => stopPolling();
  }, [isOpen, initialStatus, initialError, stopPolling]);

  const pollSessionStatus = useCallback(
    async (code: string) => {
      if (!code) return;
      try {
        const resp = await fetch('/api/telegram/verify-member', {
          method: 'POST',
          cache: 'no-store',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'status',
            sessionCode: code.trim().toUpperCase(),
            deviceId: resolvedDeviceId,
            deviceInstallId: resolvedDeviceId,
            deviceType,
          }),
        });
        const data = (await resp.json().catch(() => ({}))) as {
          ok?: boolean;
          verified?: boolean;
          status?: string;
          code?: string;
          error?: string;
          verifyToken?: string;
          telegramUserId?: string;
          telegramUsername?: string;
          telegramName?: string;
        };
        if (data.verified || data.status === 'verified') {
          stopPolling();
          if (data.verifyToken) saveTgVerifyToken(data.verifyToken);
          setErrorMsg('');
          setStatus('verified');
          window.setTimeout(() => {
            onVerified({
              telegramUserId: data.telegramUserId,
              telegramUsername: data.telegramUsername,
              telegramName: data.telegramName,
              verifyToken: data.verifyToken,
            });
          }, 350);
          return;
        }
        if (data.status === 'not_subscribed') {
          setErrorMsg(mapVerifyErrorMessage(data.code || 'NOT_JOINED_CHANNEL', data.error));
          setStatus('not_subscribed');
        } else if (data.status === 'device_locked') {
          stopPolling();
          setErrorMsg(mapVerifyErrorMessage(data.code, data.error));
          setStatus('device_locked');
        } else if (data.status === 'revoked') {
          stopPolling();
          setErrorMsg(data.error || 'Access for this Telegram account has been revoked by the administrator.');
          setStatus('revoked');
        } else if (data.status === 'expired') {
          stopPolling();
          setErrorMsg(mapVerifyErrorMessage(data.code || 'INVALID_OR_EXPIRED_CODE', data.error));
          setStatus('expired');
        }
      } catch {
        // Silent retry on next poll tick
      }
    },
    [deviceType, onVerified, resolvedDeviceId, stopPolling]
  );

  const startVerification = useCallback(async () => {
    stopPolling();
    setStatus('initializing');
    setErrorMsg('');
    try {
      const resp = await fetch('/api/telegram/verify-member', {
        method: 'POST',
        cache: 'no-store',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'init',
          deviceId: resolvedDeviceId,
          deviceInstallId: resolvedDeviceId,
          deviceType,
          email: email || '',
        }),
      });
      const data = (await resp.json().catch(() => ({}))) as {
        ok?: boolean;
        code?: string;
        error?: string;
        sessionCode?: string;
        botUsername?: string;
        channelInviteUrl?: string;
        deepLink?: string;
      };
      if (!resp.ok || !data.ok || !data.sessionCode) {
        setStatus('error');
        setErrorMsg(mapVerifyErrorMessage(data.code, data.error || 'Could not start verification. Please try again.'));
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

      const nativeBridge = (window as unknown as { AsiaFlixNative?: { openExternalApp?: (u: string) => void } }).AsiaFlixNative;
      if (nativeBridge && typeof nativeBridge.openExternalApp === 'function') {
        nativeBridge.openExternalApp(link);
      } else {
        try {
          window.open(link, '_blank', 'noopener,noreferrer');
        } catch {
          // User can tap the link below
        }
      }
    } catch {
      setStatus('error');
      setErrorMsg('Network issue while starting verification. Please tap Retry.');
    }
  }, [botUsername, deviceType, email, pollSessionStatus, resolvedDeviceId, stopPolling]);

  const handleManualRecheck = useCallback(async () => {
    setIsRechecking(true);
    setErrorMsg('');
    try {
      if (sessionCode) {
        await pollSessionStatus(sessionCode);
      }
      const resp = await fetch('/api/telegram/verify-member', {
        method: 'POST',
        cache: 'no-store',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'recheck',
          deviceId: resolvedDeviceId,
          deviceInstallId: resolvedDeviceId,
          deviceType,
          forceFresh: true,
        }),
      });
      const data = (await resp.json().catch(() => ({}))) as {
        verified?: boolean;
        status?: string;
        code?: string;
        error?: string;
        verifyToken?: string;
        member?: { telegramUserId?: string; telegramUsername?: string; telegramName?: string };
      };
      if (data.verified) {
        stopPolling();
        if (data.verifyToken) saveTgVerifyToken(data.verifyToken);
        setStatus('verified');
        window.setTimeout(() => {
          onVerified({ ...data.member, verifyToken: data.verifyToken });
        }, 250);
      } else if (data.status === 'device_locked') {
        setErrorMsg(mapVerifyErrorMessage(data.code, data.error));
        setStatus('device_locked');
      } else if (data.status === 'revoked') {
        setErrorMsg(data.error || 'Access for this Telegram account has been revoked by the administrator.');
        setStatus('revoked');
      } else if (data.status === 'not_subscribed') {
        setErrorMsg(mapVerifyErrorMessage(data.code || 'NOT_JOINED_CHANNEL', data.error));
        setStatus('not_subscribed');
      } else if (data.code) {
        setErrorMsg(mapVerifyErrorMessage(data.code, data.error));
        setStatus('error');
      }
    } catch {
      setErrorMsg('Telegram verification is temporarily unavailable. Please tap Retry.');
      setStatus('error');
    } finally {
      setIsRechecking(false);
    }
  }, [deviceType, onVerified, pollSessionStatus, resolvedDeviceId, sessionCode, stopPolling]);

  const handleDemoLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const cleanEmail = demoEmail.trim();
    if (!cleanEmail || !demoPassword) {
      setDemoError('Enter your demo account email and password.');
      return;
    }
    setDemoLoading(true);
    setDemoError('');
    try {
      const resp = await fetch('/api/demo-auth', {
        method: 'POST',
        cache: 'no-store',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'login',
          email: cleanEmail,
          password: demoPassword,
          deviceId: resolvedDeviceId,
          deviceType,
        }),
      });
      const data = (await resp.json().catch(() => ({}))) as {
        ok?: boolean;
        code?: string;
        error?: string;
        token?: string;
        email?: string;
        expiresAt?: number;
        note?: string;
        deviceType?: 'mobile' | 'desktop';
      };
      if (!resp.ok || !data.ok || !data.token || !data.expiresAt) {
        setDemoError(mapVerifyErrorMessage(data.code, data.error || 'Invalid demo credentials.'));
        return;
      }
      const session: DemoSessionState = {
        email: data.email || cleanEmail.toLowerCase(),
        token: data.token,
        expiresAt: data.expiresAt,
        note: data.note,
        deviceId: resolvedDeviceId,
        deviceType: data.deviceType === 'mobile' ? 'mobile' : deviceType,
      };
      saveDemoSession(session);
      stopPolling();
      setStatus('verified');
      if (onDemoVerified) {
        onDemoVerified(session);
      } else {
        onVerified({ telegramName: `Demo (${session.email})` });
      }
    } catch {
      setDemoError('Network error. Please try again.');
    } finally {
      setDemoLoading(false);
    }
  };

  const returnCheckInFlightRef = useRef<boolean>(false);

  useEffect(() => {
    if (!isOpen || activeTab !== 'telegram' || status !== 'waiting' || !sessionCode) return;

    const triggerInstantReturnCheck = () => {
      if (returnCheckInFlightRef.current) return;
      returnCheckInFlightRef.current = true;
      void (async () => {
        try {
          await pollSessionStatus(sessionCode);
          const resp = await fetch('/api/telegram/verify-member', {
            method: 'POST',
            cache: 'no-store',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              action: 'recheck',
              deviceId: resolvedDeviceId,
              deviceInstallId: resolvedDeviceId,
              deviceType,
              forceFresh: true,
            }),
          });
          const data = (await resp.json().catch(() => ({}))) as {
            verified?: boolean;
            status?: string;
            code?: string;
            error?: string;
            verifyToken?: string;
            member?: { telegramUserId?: string; telegramUsername?: string; telegramName?: string };
          };
          if (data.verified) {
            stopPolling();
            if (data.verifyToken) saveTgVerifyToken(data.verifyToken);
            setStatus('verified');
            window.setTimeout(() => {
              onVerified({ ...data.member, verifyToken: data.verifyToken });
            }, 250);
          } else if (data.status === 'revoked') {
            stopPolling();
            setErrorMsg(data.error || 'Access for this Telegram account has been revoked.');
            setStatus('revoked');
          } else if (data.status === 'device_locked') {
            stopPolling();
            setErrorMsg(mapVerifyErrorMessage(data.code, data.error));
            setStatus('device_locked');
          } else if (data.status === 'not_subscribed') {
            setErrorMsg(mapVerifyErrorMessage(data.code || 'NOT_JOINED_CHANNEL', data.error));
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
  }, [activeTab, deviceType, isOpen, onVerified, pollSessionStatus, resolvedDeviceId, sessionCode, status, stopPolling]);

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
            ) : activeTab === 'demo' ? (
              <KeyRound className="w-5 h-5 text-amber-400" />
            ) : (
              <ShieldCheck className="w-5 h-5 text-sky-400" />
            )}
          </div>
          <div className="space-y-1 min-w-0">
            <h2 id="tg-gate-title" className="text-lg font-black tracking-tight text-white">
              {activeTab === 'demo' ? 'Demo Account Login' : 'Official Channel Verification'}
            </h2>
            <p className="text-xs text-zinc-400 leading-relaxed">
              {activeTab === 'demo'
                ? 'Sign in with a temporary Owner-issued Demo Account (auto-expires after max 12 hours).'
                : (
                  <>
                    Join our official Telegram channel and verify with <span className="text-sky-300 font-semibold">@{botUsername}</span> to unlock streaming on this device.
                  </>
                )}
            </p>
          </div>
        </div>

        {/* Mode Switcher */}
        <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-black/50 border border-white/10">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setActiveTab('telegram');
            }}
            className={`py-2 px-3 rounded-lg text-xs font-extrabold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
              activeTab === 'telegram'
                ? 'bg-sky-500/25 text-sky-200 border border-sky-400/40'
                : 'text-zinc-400 hover:text-white border border-transparent'
            }`}
          >
            <UserCheck className="w-3.5 h-3.5" />
            Telegram Verify
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setActiveTab('demo');
            }}
            className={`py-2 px-3 rounded-lg text-xs font-extrabold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
              activeTab === 'demo'
                ? 'bg-amber-500/25 text-amber-200 border border-amber-400/40'
                : 'text-zinc-400 hover:text-white border border-transparent'
            }`}
          >
            <KeyRound className="w-3.5 h-3.5" />
            Demo Login
          </button>
        </div>

        {activeTab === 'telegram' ? (
          <>
            {(status === 'not_subscribed' ||
              status === 'device_locked' ||
              status === 'revoked' ||
              status === 'expired' ||
              status === 'error') && (
              <div
                className={`rounded-xl p-3 border text-xs flex items-start gap-2.5 ${
                  status === 'revoked' || status === 'device_locked' || status === 'error'
                    ? 'bg-rose-500/12 border-rose-400/35 text-rose-200'
                    : 'bg-amber-500/12 border-amber-400/35 text-amber-200'
                }`}
              >
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>
                  {errorMsg ||
                    (status === 'not_subscribed'
                      ? 'You have not joined the official Telegram channel yet. Please join first, then verify.'
                      : status === 'device_locked'
                        ? 'Device limit reached (max 1 phone + 1 Windows/Mac PC per account). Ask the admin to reset your bound device slot.'
                        : status === 'revoked'
                          ? 'Access for this Telegram account has been revoked by the administrator.'
                          : status === 'expired'
                            ? 'Your verification code expired. Tap "Get New Code" below.'
                            : 'Verification could not be completed. Please retry.')}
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
                    : status === 'expired'
                      ? 'Get New Code'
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
              <p className="text-[10.5px] text-zinc-500">Limit: 1 phone + 1 PC per account</p>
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
                {status === 'error' || status === 'not_subscribed' ? 'Verify Again / Retry' : 'Check Status'}
              </button>
            </div>
          </>
        ) : (
          <form onSubmit={handleDemoLogin} className="space-y-3.5" onClick={(e) => e.stopPropagation()}>
            {demoError && (
              <div className="rounded-xl p-3 border border-rose-400/35 bg-rose-500/12 text-rose-200 text-xs flex items-start gap-2.5">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{demoError}</span>
              </div>
            )}

            {status === 'verified' && (
              <div className="rounded-xl p-3.5 border border-emerald-400/40 bg-emerald-500/12 text-emerald-200 text-xs font-bold flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>Demo login accepted! Unlocking app…</span>
              </div>
            )}

            <div className="space-y-1.5">
              <label className="text-[11px] font-bold text-zinc-300 block">Demo Email / Username</label>
              <input
                type="text"
                autoComplete="username"
                value={demoEmail}
                onChange={(e) => setDemoEmail(e.target.value)}
                placeholder="e.g. reviewer@demo.local"
                className="w-full px-3.5 py-2.5 rounded-xl bg-black/50 border border-white/15 focus:border-amber-400/60 focus:outline-none text-sm text-white placeholder:text-zinc-500"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-[11px] font-bold text-zinc-300 block">Password</label>
              <input
                type="password"
                autoComplete="current-password"
                value={demoPassword}
                onChange={(e) => setDemoPassword(e.target.value)}
                placeholder="Enter demo password"
                className="w-full px-3.5 py-2.5 rounded-xl bg-black/50 border border-white/15 focus:border-amber-400/60 focus:outline-none text-sm text-white placeholder:text-zinc-500"
              />
            </div>

            <button
              type="submit"
              disabled={demoLoading || status === 'verified'}
              className="w-full py-3 px-4 rounded-xl bg-gradient-to-r from-amber-500 to-orange-600 hover:brightness-110 disabled:opacity-50 text-black font-black text-sm flex items-center justify-center gap-2 cursor-pointer transition-all"
            >
              {demoLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <KeyRound className="w-4 h-4" />}
              <span>{demoLoading ? 'Signing in…' : 'Sign In with Demo Account'}</span>
            </button>

            <p className="text-[10.5px] text-zinc-500 text-center">
              Limit: 1 phone + 1 PC • Screen protection remains strictly ON • Auto-expires on schedule
            </p>
          </form>
        )}
      </div>
    </div>
  );
};

export default TelegramChannelGateModal;
