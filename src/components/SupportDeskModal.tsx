import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { X, Headphones, Send, Shield, Video } from 'lucide-react';
import { SupportTicket, TelegramBotSettings } from '../types/drama';
import {
  CHAT_SUPPORT_BOT_NAME,
  DEFAULT_CHAT_SUPPORT_ID,
  sendSupportOrRequestTelegramMessage,
} from '../services/notificationService';

interface SupportDeskModalProps {
  isOpen: boolean;
  onClose: () => void;
  tickets: SupportTicket[];
  telegramBotSettings?: TelegramBotSettings;
}

export const SupportDeskModal: React.FC<SupportDeskModalProps> = ({
  isOpen,
  onClose,
  tickets,
  telegramBotSettings,
}) => {
  const [activeTab, setActiveTab] = useState<'submit' | 'tickets'>('submit');
  const [userName, setUserName] = useState('');
  const [issueCategory, setIssueCategory] = useState('Telegram Link Not Working / Broken');
  const [dramaTitle, setDramaTitle] = useState('');
  const [issueDetails, setIssueDetails] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [sentDirectlyToApi, setSentDirectlyToApi] = useState(false);
  const [fallbackTelegramUrl, setFallbackTelegramUrl] = useState('');
  const [captureQuota, setCaptureQuota] = useState<{
    screenshotsUsed: number;
    recordingSecondsUsed: number;
    bugReportActive: boolean;
  } | null>(null);

  const hasNativeQuotaBridge =
    typeof window !== 'undefined' &&
    Boolean((window as any).AsiaFlixNative?.getCaptureQuotaJson);

  useEffect(() => {
    if (!isOpen || !hasNativeQuotaBridge) return;
    const readQuota = () => {
      try {
        const raw = (window as any).AsiaFlixNative?.getCaptureQuotaJson?.();
        if (!raw) return;
        const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
        if (parsed && typeof parsed === 'object') {
          setCaptureQuota({
            screenshotsUsed: Math.max(0, Math.min(10, Math.floor(Number(parsed.screenshotsUsed) || 0))),
            recordingSecondsUsed: Math.max(
              0,
              Math.min(600, Math.floor(Number(parsed.recordingSecondsUsed) || 0))
            ),
            bugReportActive: Boolean(parsed.bugReportActive ?? parsed.isBugReportMode),
          });
        }
      } catch {}
    };
    readQuota();
    const onQuotaEvt = (evt: Event) => {
      try {
        const d = (evt as CustomEvent<any>)?.detail;
        if (d && typeof d === 'object') {
          setCaptureQuota((prev) => ({
            screenshotsUsed: Math.max(
              0,
              Math.min(10, Math.floor(Number(d.screenshotsUsed ?? prev?.screenshotsUsed) || 0))
            ),
            recordingSecondsUsed: Math.max(
              0,
              Math.min(
                600,
                Math.floor(Number(d.recordingSecondsUsed ?? prev?.recordingSecondsUsed) || 0)
              )
            ),
            bugReportActive: Boolean(d.bugReportActive ?? d.isBugReportMode ?? prev?.bugReportActive),
          }));
        } else {
          readQuota();
        }
      } catch {}
    };
    window.addEventListener('asiaflix:capture-quota', onQuotaEvt);
    return () => {
      window.removeEventListener('asiaflix:capture-quota', onQuotaEvt);
    };
  }, [isOpen, hasNativeQuotaBridge]);

  const handleToggleBugReportMode = () => {
    try {
      const bridge = (window as any).AsiaFlixNative;
      if (!bridge) return;
      if (captureQuota?.bugReportActive) {
        bridge.stopBugReportMode?.();
        setCaptureQuota((prev) => (prev ? { ...prev, bugReportActive: false } : prev));
      } else {
        bridge.startBugReportMode?.();
        setCaptureQuota((prev) => (prev ? { ...prev, bugReportActive: true } : prev));
      }
    } catch {}
  };

  if (!isOpen) return null;

  const targetSupportId =
    telegramBotSettings?.adminSupportChatId?.trim() || DEFAULT_CHAT_SUPPORT_ID;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanUser = userName.trim();
    const cleanDetails = issueDetails.trim();
    if (
      !cleanUser ||
      !cleanDetails ||
      cleanDetails.replace(/[\s"'`:_-]/g, '').length < 4 ||
      /^request\s*:\s*["'""']*\s*$/i.test(cleanDetails) ||
      /^request\s*sent!?$/i.test(cleanDetails) ||
      isSending
    ) {
      return;
    }

    setIsSending(true);
    const cleanTitle = dramaTitle.trim() || 'General';

    const htmlText = [
      `🎧 <b>NEW SUPPORT TICKET (${CHAT_SUPPORT_BOT_NAME})</b> 🎧`,
      '',
      `👤 <b>User:</b> ${cleanUser}`,
      `⚠️ <b>Issue:</b> ${issueCategory}`,
      `🎬 <b>Drama:</b> ${cleanTitle}`,
      `💬 <b>Message:</b> ${cleanDetails}`,
      `🆔 <b>Support ID:</b> ${targetSupportId}`,
      '',
      `🌐 <i>Sent via AsiaFlix Prime Portal</i>`,
    ].join('\n');

    const plainText = `🎧 NEW SUPPORT TICKET 🎧\n\n👤 User: ${cleanUser}\n⚠️ Issue: ${issueCategory}\n🎬 Drama: ${cleanTitle}\n💬 Message: ${cleanDetails}\n\n🌐 Sent via AsiaFlix Prime Portal`;
    const botUsername = (telegramBotSettings?.botUsername || 'asiaflix_request_bot').replace(/^@/, '');
    const botUrl = `https://t.me/${botUsername}?text=${encodeURIComponent(plainText)}`;
    setFallbackTelegramUrl(botUrl);

    const apiRes = await sendSupportOrRequestTelegramMessage(telegramBotSettings, htmlText);
    setSentDirectlyToApi(apiRes.success);
    setIsSending(false);
    setSubmitted(true);

    if (!apiRes.success) {
      try {
        const a = document.createElement('a');
        a.href = botUrl;
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
      } catch {
        // Fallback button remains visible inside confirmation UI
      }
    }

    window.setTimeout(() => {
      setSubmitted(false);
      onClose();
      setIssueDetails('');
    }, apiRes.success ? 2400 : 3400);
  };

  const modalContent = (
    <div
      onClick={onClose}
      className="afp-app-modal-frame fixed inset-0 z-[99999] flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-fade-in"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg bg-[#14151b] border border-white/10 rounded-2xl p-6 shadow-2xl relative max-h-[90vh] flex flex-col"
      >
        <button
          onClick={onClose}
          className="absolute top-4 right-4 p-2 text-zinc-400 hover:text-white rounded-lg transition-colors cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="flex items-center gap-3 mb-4">
          <div className="p-2.5 rounded-xl bg-sky-500/20 text-sky-400">
            <Headphones className="w-6 h-6" />
          </div>
          <div>
            <h3 className="text-base font-black text-white">Support & User Help Desk</h3>
            <p className="text-xs text-zinc-400">
              {CHAT_SUPPORT_BOT_NAME} Private Support Bot • ID {targetSupportId}
            </p>
          </div>
        </div>

        {hasNativeQuotaBridge && captureQuota && (() => {
          const screenshotsLeft = Math.max(0, 10 - captureQuota.screenshotsUsed);
          const recLeftSec = Math.max(0, 600 - captureQuota.recordingSecondsUsed);
          const recLeftMin = Math.floor(recLeftSec / 60);
          const recLeftRem = recLeftSec % 60;
          return (
            <div className="mb-4 rounded-xl bg-white/[0.04] border border-white/10 p-3 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-[11px] font-black text-zinc-200">
                  <Shield className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Device Quota</span>
                </div>
                {captureQuota.bugReportActive && (
                  <span className="px-2 py-0.5 rounded-full bg-rose-500/20 border border-rose-400/40 text-[9px] font-black text-rose-200">
                    Recording Mode ON
                  </span>
                )}
              </div>
              <div className="grid grid-cols-2 gap-2 text-[11px]">
                <div className="rounded-lg bg-black/30 border border-white/5 px-2.5 py-1.5">
                  <p className="text-[10px] text-zinc-400">Screenshots Left</p>
                  <p className="font-black text-white">{screenshotsLeft}/10</p>
                </div>
                <div className="rounded-lg bg-black/30 border border-white/5 px-2.5 py-1.5">
                  <p className="text-[10px] text-zinc-400">Screen Recording Left</p>
                  <p className="font-black text-white">
                    {recLeftMin}m {recLeftRem}s / 10m
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleToggleBugReportMode}
                disabled={recLeftSec <= 0 && !captureQuota.bugReportActive}
                className={`w-full py-2 px-3 rounded-xl text-[11px] font-black flex items-center justify-center gap-1.5 transition-all cursor-pointer disabled:opacity-50 ${
                  captureQuota.bugReportActive
                    ? 'bg-rose-600 hover:bg-rose-500 text-white'
                    : 'bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/35 text-sky-200'
                }`}
              >
                <Video className="w-3.5 h-3.5" />
                <span>
                  {captureQuota.bugReportActive
                    ? 'Stop Bug Report Recording'
                    : 'Enable Bug Report Recording (Max 10 min)'}
                </span>
              </button>
            </div>
          );
        })()}

        {/* Tab switch */}
        <div className="flex border-b border-white/10 mb-5">
          <button
            onClick={() => setActiveTab('submit')}
            className={`flex-1 py-2.5 text-xs font-bold border-b-2 transition-all ${
              activeTab === 'submit'
                ? 'border-[#e50914] text-white'
                : 'border-transparent text-zinc-400 hover:text-zinc-200'
            }`}
          >
            Submit Issue / Complaint
          </button>
          <button
            onClick={() => setActiveTab('tickets')}
            className={`flex-1 py-2.5 text-xs font-bold border-b-2 transition-all flex items-center justify-center gap-1.5 ${
              activeTab === 'tickets'
                ? 'border-[#e50914] text-white'
                : 'border-transparent text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <span>Admin Resolved Tickets</span>
            <span className="bg-emerald-500/20 text-emerald-300 px-1.5 py-0.2 rounded text-[10px] font-black">
              {tickets.length}
            </span>
          </button>
        </div>

        {/* Tab 1: Submit */}
        {activeTab === 'submit' ? (
          <div className="overflow-y-auto pr-1 flex-1">
            {submitted ? (
              <div className="py-7 text-center space-y-2.5">
                <div className="w-12 h-12 rounded-full bg-emerald-500/20 text-emerald-400 flex items-center justify-center mx-auto text-xl">
                  ✓
                </div>
                <h4 className="text-sm font-black text-white">
                  {sentDirectlyToApi
                    ? `Ticket Sent to ${CHAT_SUPPORT_BOT_NAME}!`
                    : 'Ticket Ready for Telegram!'}
                </h4>
                <p className="text-xs text-zinc-400 leading-relaxed">
                  {sentDirectlyToApi
                    ? `Dispatched directly to ${CHAT_SUPPORT_BOT_NAME} Support Desk (ID ${targetSupportId}). 🌸`
                    : `The ${CHAT_SUPPORT_BOT_NAME} admin bot is receiving your ticket and will resolve it shortly. 🌸`}
                </p>
                {!sentDirectlyToApi && fallbackTelegramUrl && (
                  <a
                    href={fallbackTelegramUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#229ed9] hover:bg-[#2bb0f0] text-white text-xs font-black transition-all"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>Open {CHAT_SUPPORT_BOT_NAME} in Telegram</span>
                  </a>
                )}
              </div>
            ) : (
              <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3.5">
                <div>
                  <label className="block text-xs font-bold text-zinc-300 mb-1">
                    Your Telegram Username / Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={userName}
                    onChange={(e) => setUserName(e.target.value)}
                    placeholder="e.g. @rahul_korea"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-white/[0.04] border border-white/10 text-white placeholder-zinc-500 text-xs focus:border-[#e50914] outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-zinc-300 mb-1">
                    Issue Category *
                  </label>
                  <select
                    value={issueCategory}
                    onChange={(e) => setIssueCategory(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl bg-[#181924] border border-white/10 text-white text-xs outline-none focus:border-[#e50914] cursor-pointer"
                  >
                    <option value="Telegram Link Not Working / Broken">🔗 Telegram Link Not Working / Broken</option>
                    <option value="Audio Mismatch / Low Quality">🔊 Audio Mismatch / Low Quality</option>
                    <option value="Missing Episodes in Series">📁 Missing Episodes in Series</option>
                    <option value="General Feedback / Suggestion">💬 General Feedback / Thank You</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-zinc-300 mb-1">
                    Drama / Movie Name
                  </label>
                  <input
                    type="text"
                    value={dramaTitle}
                    onChange={(e) => setDramaTitle(e.target.value)}
                    placeholder="e.g. Rain or Shine, Colony"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-white/[0.04] border border-white/10 text-white placeholder-zinc-500 text-xs focus:border-[#e50914] outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-zinc-300 mb-1">
                    Explain Your Issue *
                  </label>
                  <textarea
                    required
                    rows={3}
                    value={issueDetails}
                    onChange={(e) => setIssueDetails(e.target.value)}
                    placeholder="Describe clearly kya issue hai (e.g. Ep 11 audio track)..."
                    className="w-full px-3.5 py-2.5 rounded-xl bg-white/[0.04] border border-white/10 text-white placeholder-zinc-500 text-xs focus:border-[#e50914] outline-none"
                  />
                </div>

                <div className="pt-2">
                  <button
                    type="submit"
                    disabled={isSending}
                    className="w-full py-3 rounded-xl bg-gradient-to-r from-[#229ed9] to-[#1778b5] hover:from-[#2bb0f0] hover:to-[#1c8ad0] disabled:opacity-60 text-white text-xs font-black flex items-center justify-center gap-2 shadow-lg transition-all cursor-pointer"
                  >
                    <Send className="w-4 h-4" />
                    <span>
                      {isSending
                        ? `Dispatching to ${CHAT_SUPPORT_BOT_NAME}...`
                        : `Send Ticket to ${CHAT_SUPPORT_BOT_NAME}`}
                    </span>
                  </button>
                </div>
              </form>
            )}
          </div>
        ) : (
          /* Tab 2: Admin Tickets */
          <div className="overflow-y-auto space-y-3 flex-1 pr-1">
            {tickets.map((t) => (
              <div
                key={t.id}
                className="p-3.5 rounded-xl bg-white/[0.03] border border-white/[0.06] space-y-2"
              >
                <div className="flex items-center justify-between text-xs">
                  <span className="font-extrabold text-white">
                    🎟️ #{t.id} · <span className="text-zinc-300">{t.title}</span>
                  </span>
                  <span className="bg-emerald-500/20 text-emerald-400 text-[10px] font-black px-2 py-0.5 rounded border border-emerald-500/30">
                    {t.status}
                  </span>
                </div>

                <p className="text-xs text-zinc-400">
                  <strong className="text-zinc-300">Issue:</strong> "{t.issue}"
                </p>

                <div className="p-2.5 rounded-lg bg-black/50 border-l-2 border-[#e50914] text-xs text-zinc-300 leading-relaxed">
                  <strong className="text-red-400 block mb-0.5">🛡️ AsiaFlix Official Support 🌸:</strong>
                  {t.reply}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalContent, document.body) : null;
};

