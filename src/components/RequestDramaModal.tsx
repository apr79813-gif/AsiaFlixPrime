import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { X, Film, Send } from 'lucide-react';
import { TelegramBotSettings } from '../types/drama';
import {
  CHAT_SUPPORT_BOT_NAME,
  DEFAULT_CHAT_SUPPORT_ID,
  sendSupportOrRequestTelegramMessage,
} from '../services/notificationService';

interface RequestDramaModalProps {
  isOpen: boolean;
  onClose: () => void;
  telegramBotSettings?: TelegramBotSettings;
}

export const RequestDramaModal: React.FC<RequestDramaModalProps> = ({
  isOpen,
  onClose,
  telegramBotSettings,
}) => {
  const [dramaName, setDramaName] = useState('');
  const [telegramUser, setTelegramUser] = useState('');
  const [releaseYear, setReleaseYear] = useState('2026');
  const [audioPreference, setAudioPreference] = useState<string>('Hindi Dubbed');
  const [customNote, setCustomNote] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [sentDirectlyToApi, setSentDirectlyToApi] = useState(false);
  const [fallbackTelegramUrl, setFallbackTelegramUrl] = useState('');

  if (!isOpen) return null;

  const targetSupportId =
    telegramBotSettings?.adminSupportChatId?.trim() || DEFAULT_CHAT_SUPPORT_ID;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = dramaName.trim();
    const cleanUser = telegramUser.trim();
    if (
      !cleanTitle ||
      cleanTitle.replace(/[\s"'`:_-]/g, '').length < 2 ||
      !cleanUser ||
      /^request\s*:\s*["'""']*\s*$/i.test(cleanTitle) ||
      /^request\s*sent!?$/i.test(cleanTitle) ||
      isSending
    ) {
      return;
    }

    setIsSending(true);
    const cleanYear = releaseYear.trim() || 'N/A';
    const cleanNote = customNote.trim() || 'Clean 1080p FHD';

    const htmlText = [
      `🎬 <b>NEW DRAMA REQUEST (${CHAT_SUPPORT_BOT_NAME})</b> 🌸`,
      '',
      `👤 <b>User:</b> ${cleanUser}`,
      `📌 <b>Title:</b> ${cleanTitle}`,
      `📅 <b>Year:</b> ${cleanYear}`,
      `🔊 <b>Audio:</b> ${audioPreference}`,
      `📝 <b>Note:</b> ${cleanNote}`,
      `🆔 <b>Queue ID:</b> ${targetSupportId}`,
      '',
      `🌐 <i>Sent via AsiaFlix Prime Portal</i>`,
    ].join('\n');

    const plainText = `🎬 NEW DRAMA REQUEST 🌸\n\n👤 User: ${cleanUser}\n📌 Title: ${cleanTitle}\n📅 Year: ${cleanYear}\n🔊 Audio: ${audioPreference}\n📝 Note: ${cleanNote}\n\n🌐 Sent via AsiaFlix Prime Portal`;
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
      setDramaName('');
      setCustomNote('');
    }, apiRes.success ? 2400 : 3400);
  };

  const modalContent = (
    <div
      onClick={onClose}
      className="afp-app-modal-frame fixed inset-0 z-[99999] flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-fade-in"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md bg-[#14151b] border border-white/10 rounded-2xl p-6 shadow-2xl relative"
      >
        <button
          onClick={onClose}
          className="absolute top-4 right-4 p-2 text-zinc-400 hover:text-white rounded-lg transition-colors cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="flex items-center gap-3 mb-5">
          <div className="p-2.5 rounded-xl bg-[#e50914]/20 text-[#ff2b54]">
            <Film className="w-6 h-6" />
          </div>
          <div>
            <h3 className="text-base font-black text-white">Request a Drama or Movie</h3>
            <p className="text-xs text-zinc-400">
              {CHAT_SUPPORT_BOT_NAME} Request Queue • ID {targetSupportId}
            </p>
          </div>
        </div>

        {submitted ? (
          <div className="py-7 text-center space-y-2.5">
            <div className="w-12 h-12 rounded-full bg-emerald-500/20 text-emerald-400 flex items-center justify-center mx-auto text-xl">
              ✓
            </div>
            <h4 className="text-sm font-black text-white">
              {sentDirectlyToApi
                ? `Request Dispatched to ${CHAT_SUPPORT_BOT_NAME}!`
                : 'Telegram Request Ready!'}
            </h4>
            <p className="text-xs text-zinc-400 leading-relaxed">
              {sentDirectlyToApi
                ? `Delivered to ${CHAT_SUPPORT_BOT_NAME} admin queue (ID ${targetSupportId}). 🌸`
                : 'Press "Send" in Telegram to deliver your request directly to the admin queue. 🌸'}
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
          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-zinc-300 mb-1.5">
                Drama / Movie Name *
              </label>
              <input
                type="text"
                required
                value={dramaName}
                onChange={(e) => setDramaName(e.target.value)}
                placeholder="e.g. Vincenzo, Hidden Love, When the Camellia Blooms"
                className="w-full px-3.5 py-2.5 rounded-xl bg-white/[0.04] border border-white/10 text-white placeholder-zinc-500 text-xs focus:border-[#e50914] outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-zinc-300 mb-1.5">
                Your Telegram Username *
              </label>
              <input
                type="text"
                required
                value={telegramUser}
                onChange={(e) => setTelegramUser(e.target.value)}
                placeholder="e.g. @rahul_kdrama"
                className="w-full px-3.5 py-2.5 rounded-xl bg-white/[0.04] border border-white/10 text-white placeholder-zinc-500 text-xs focus:border-[#e50914] outline-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-zinc-300 mb-1.5">
                  Release Year
                </label>
                <input
                  type="text"
                  value={releaseYear}
                  onChange={(e) => setReleaseYear(e.target.value)}
                  placeholder="e.g. 2026"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white/[0.04] border border-white/10 text-white placeholder-zinc-500 text-xs focus:border-[#e50914] outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-zinc-300 mb-1.5">
                  Audio Preference
                </label>
                <select
                  value={audioPreference}
                  onChange={(e) => setAudioPreference(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl bg-[#181924] border border-white/10 text-white text-xs outline-none focus:border-[#e50914] cursor-pointer"
                >
                  <option value="Hindi Dubbed">Hindi Dubbed</option>
                  <option value="Fan Dubbed">Fan Dubbed</option>
                  <option value="Eng Sub / Original">Eng Sub / Original</option>
                  <option value="Any Available">Any Available</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-zinc-300 mb-1.5">
                Custom Note (Optional)
              </label>
              <input
                type="text"
                value={customNote}
                onChange={(e) => setCustomNote(e.target.value)}
                placeholder="e.g. Please provide 1080p FHD batch link if possible"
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
                    ? `Sending to ${CHAT_SUPPORT_BOT_NAME}...`
                    : `Send Request to ${CHAT_SUPPORT_BOT_NAME}`}
                </span>
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalContent, document.body) : null;
};

