import React, { useEffect, useMemo, useState } from 'react';
import {
  ThumbsUp,
  MessageSquare,
  Share2,
  Bookmark,
  BookmarkCheck,
  Download,
  Check,
  Send,
  ChevronDown,
  ChevronUp,
  CornerDownRight,
} from 'lucide-react';
import {
  VideoCommentEntry,
  addUserCommentReply,
  addUserVideoComment,
  formatCompactMetric,
  getDynamicVideoEngagement,
  getSeededVideoComments,
  isVideoDownloadedStatByMe,
  isVideoLikedByMe,
  markVideoDownloadedStatByMe,
  toggleCommentLikeByMe,
  toggleVideoLikeByMe,
} from '../services/vipPlayerHelper';
import { loadVipProfile } from './UserProfileModal';

interface VideoEngagementBarProps {
  itemId: string;
  title: string;
  rating?: number;
  releasedAtMs?: number;
  isMusic?: boolean;
  isSaved?: boolean;
  isDownloadedOffline?: boolean;
  onToggleSave?: () => void;
  onShare?: () => void;
  onDownload?: () => void;
}

export const VideoEngagementBar: React.FC<VideoEngagementBarProps> = ({
  itemId,
  title,
  rating = 9.0,
  releasedAtMs,
  isMusic = false,
  isSaved = false,
  isDownloadedOffline = false,
  onToggleSave,
  onShare,
  onDownload,
}) => {
  const baseMetrics = useMemo(
    () =>
      getDynamicVideoEngagement({
        itemId,
        rating,
        releasedAtMs,
        titleSeed: title,
        isShortClip: false,
      }),
    [itemId, rating, releasedAtMs, title]
  );

  const [liked, setLiked] = useState<boolean>(() => isVideoLikedByMe(itemId));
  const [downloadedStat, setDownloadedStat] = useState<boolean>(
    () => isDownloadedOffline || isVideoDownloadedStatByMe(itemId)
  );
  const [sharedPulse, setSharedPulse] = useState<boolean>(false);
  const [commentsOpen, setCommentsOpen] = useState<boolean>(true);
  const [commentText, setCommentText] = useState<string>('');
  const [comments, setComments] = useState<VideoCommentEntry[]>(() =>
    getSeededVideoComments({ itemId, title, baseLikes: baseMetrics.likes, isMusic })
  );
  const [replyTargetId, setReplyTargetId] = useState<string | null>(null);
  const [replyText, setReplyText] = useState<string>('');

  useEffect(() => {
    setLiked(isVideoLikedByMe(itemId));
    setDownloadedStat(isDownloadedOffline || isVideoDownloadedStatByMe(itemId));
    setComments(getSeededVideoComments({ itemId, title, baseLikes: baseMetrics.likes, isMusic }));
    setReplyTargetId(null);
    setReplyText('');
  }, [itemId, title, baseMetrics.likes, isMusic, isDownloadedOffline]);

  const userAddedCount = useMemo(
    () => comments.filter((c) => c.id.startsWith('uc-')).length,
    [comments]
  );

  const displayedLikes = baseMetrics.likes + (liked ? 1 : 0);
  const displayedComments = baseMetrics.commentsCount + userAddedCount;
  const displayedShares = baseMetrics.sharesCount + (sharedPulse ? 1 : 0);
  const displayedSaves = baseMetrics.savesCount + (isSaved ? 1 : 0);
  const displayedDownloads = baseMetrics.downloadsCount + (downloadedStat || isDownloadedOffline ? 1 : 0);

  const activeAuthor = useMemo(() => {
    const prof = loadVipProfile();
    if (prof?.username) return `@${prof.username.replace(/^@/, '')}`;
    if (prof?.name) return prof.name;
    return '@vip_member';
  }, []);

  const handleLikeToggle = () => {
    const next = toggleVideoLikeByMe(itemId);
    setLiked(next);
  };

  const handleShareClick = () => {
    setSharedPulse(true);
    window.setTimeout(() => setSharedPulse(false), 2000);
    onShare?.();
  };

  const handleDownloadClick = () => {
    markVideoDownloadedStatByMe(itemId);
    setDownloadedStat(true);
    onDownload?.();
  };

  const handlePostComment = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = commentText.trim();
    if (!clean) return;
    addUserVideoComment(itemId, activeAuthor, clean);
    setCommentText('');
    setComments(getSeededVideoComments({ itemId, title, baseLikes: baseMetrics.likes, isMusic }));
  };

  const handleToggleCommentLike = (commentId: string) => {
    const next = toggleCommentLikeByMe(commentId);
    setComments((prev) =>
      prev.map((c) => {
        if (c.id !== commentId) return c;
        const delta = next && !c.likedByMe ? 1 : !next && c.likedByMe ? -1 : 0;
        return { ...c, likedByMe: next, likes: Math.max(0, c.likes + delta) };
      })
    );
  };

  const handlePostReply = (commentId: string) => {
    const clean = replyText.trim();
    if (!clean) return;
    if (commentId.startsWith('uc-')) {
      addUserCommentReply(itemId, commentId, activeAuthor, clean);
    }
    setComments((prev) =>
      prev.map((c) =>
        c.id === commentId
          ? {
              ...c,
              replies: [
                ...(c.replies || []),
                {
                  id: `rep-${Date.now()}`,
                  author: activeAuthor,
                  text: clean,
                  timeAgo: 'Just now',
                },
              ],
            }
          : c
      )
    );
    setReplyText('');
    setReplyTargetId(null);
  };

  return (
    <section
      aria-label="Video engagement & comments"
      className="bg-[#0a0b12] border-t border-white/10 px-3 sm:px-4 py-3 space-y-3"
    >
      {/* YouTube-Style Horizontal Action Bar */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
        <button
          type="button"
          onClick={handleLikeToggle}
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-black border transition-all cursor-pointer shrink-0 active:scale-95 ${
            liked
              ? 'bg-gradient-to-r from-[#e50914] to-[#ff1e56] text-white border-red-300 shadow-[0_0_16px_rgba(229,9,20,0.45)]'
              : 'bg-white/[0.06] hover:bg-white/[0.12] text-zinc-100 border-white/15'
          }`}
        >
          <ThumbsUp className={`w-3.5 h-3.5 ${liked ? 'fill-white' : ''}`} />
          <span>{formatCompactMetric(displayedLikes)}</span>
        </button>

        <button
          type="button"
          onClick={() => setCommentsOpen((v) => !v)}
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-black border transition-all cursor-pointer shrink-0 ${
            commentsOpen
              ? 'bg-white/15 text-white border-white/25'
              : 'bg-white/[0.06] hover:bg-white/[0.12] text-zinc-200 border-white/15'
          }`}
        >
          <MessageSquare className="w-3.5 h-3.5 text-[#ff7a00]" />
          <span>{formatCompactMetric(displayedComments)}</span>
          {commentsOpen ? (
            <ChevronUp className="w-3 h-3 text-zinc-400" />
          ) : (
            <ChevronDown className="w-3 h-3 text-zinc-400" />
          )}
        </button>

        <button
          type="button"
          onClick={handleShareClick}
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-black border transition-all cursor-pointer shrink-0 ${
            sharedPulse
              ? 'bg-emerald-500/20 text-emerald-200 border-emerald-400/50'
              : 'bg-white/[0.06] hover:bg-white/[0.12] text-zinc-200 border-white/15'
          }`}
        >
          {sharedPulse ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Share2 className="w-3.5 h-3.5 text-sky-400" />}
          <span>{sharedPulse ? 'Copied' : `Share · ${formatCompactMetric(displayedShares)}`}</span>
        </button>

        {onToggleSave && (
          <button
            type="button"
            onClick={onToggleSave}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-black border transition-all cursor-pointer shrink-0 ${
              isSaved
                ? 'bg-amber-500/20 text-amber-200 border-amber-400/50'
                : 'bg-white/[0.06] hover:bg-white/[0.12] text-zinc-200 border-white/15'
            }`}
          >
            {isSaved ? (
              <BookmarkCheck className="w-3.5 h-3.5 text-amber-400" />
            ) : (
              <Bookmark className="w-3.5 h-3.5 text-amber-300" />
            )}
            <span>{isSaved ? 'Saved' : 'Save'} · {formatCompactMetric(displayedSaves)}</span>
          </button>
        )}

        {onDownload && (
          <button
            type="button"
            onClick={handleDownloadClick}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-black border transition-all cursor-pointer shrink-0 ${
              isDownloadedOffline || downloadedStat
                ? 'bg-emerald-500/20 text-emerald-200 border-emerald-400/50'
                : 'bg-white/[0.06] hover:bg-white/[0.12] text-zinc-200 border-white/15'
            }`}
          >
            <Download className="w-3.5 h-3.5 text-emerald-400" />
            <span>{formatCompactMetric(displayedDownloads)}</span>
          </button>
        )}

        <span className="ml-auto hidden sm:inline-flex items-center gap-1 text-[11px] font-bold text-zinc-400 shrink-0 pl-2">
          <span>{formatCompactMetric(baseMetrics.viewsCount)} streams</span>
        </span>
      </div>

      {/* Expandable Interactive Comments Section */}
      {commentsOpen && (
        <div className="rounded-2xl bg-[#10111a]/95 border border-white/10 p-3 sm:p-3.5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h4 className="text-xs font-black uppercase tracking-wider text-white flex items-center gap-1.5">
              <span>Comments</span>
              <span className="text-[#ff7a00]">{formatCompactMetric(displayedComments)}</span>
            </h4>
            <span className="text-[10.5px] font-semibold text-zinc-400">Top fan reactions</span>
          </div>

          {/* Add a Comment Input */}
          <form onSubmit={handlePostComment} className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-full bg-gradient-to-br from-[#e50914] to-[#ff7a00] text-white text-[11px] font-black flex items-center justify-center shrink-0">
              {activeAuthor.replace('@', '').charAt(0).toUpperCase() || 'V'}
            </div>
            <input
              type="text"
              value={commentText}
              onChange={(e) => setCommentText(e.target.value)}
              placeholder="Add a comment..."
              maxLength={240}
              className="flex-1 min-w-0 px-3 py-1.5 rounded-xl bg-black/50 border border-white/10 focus:border-[#ff1e56] text-xs text-white placeholder-zinc-500 outline-none"
            />
            <button
              type="submit"
              disabled={!commentText.trim()}
              className="px-3 py-1.5 rounded-xl bg-gradient-to-r from-[#e50914] to-[#ff1e56] disabled:opacity-40 text-white text-xs font-black flex items-center gap-1 cursor-pointer shrink-0"
            >
              <Send className="w-3 h-3" />
              <span className="hidden sm:inline">Post</span>
            </button>
          </form>

          {/* Comments Feed */}
          <div className="space-y-2.5 max-h-64 overflow-y-auto pr-1">
            {comments.map((c) => (
              <div key={c.id} className="space-y-1.5">
                <div className="flex items-start gap-2.5">
                  <div
                    className={`w-7 h-7 rounded-full bg-gradient-to-br ${c.avatarColor} text-white text-[10px] font-black flex items-center justify-center shrink-0 mt-0.5`}
                  >
                    {c.author.replace('@', '').charAt(0).toUpperCase()}
                  </div>
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-[11px] font-black text-zinc-200">{c.author}</span>
                      <span className="text-[10px] text-zinc-500">{c.timeAgo}</span>
                    </div>
                    <p className="text-xs text-zinc-200 leading-relaxed">{c.text}</p>
                    <div className="flex items-center gap-3 pt-0.5">
                      <button
                        type="button"
                        onClick={() => handleToggleCommentLike(c.id)}
                        className={`inline-flex items-center gap-1 text-[11px] font-bold cursor-pointer transition-colors ${
                          c.likedByMe ? 'text-[#ff1e56]' : 'text-zinc-400 hover:text-white'
                        }`}
                      >
                        <ThumbsUp className={`w-3 h-3 ${c.likedByMe ? 'fill-[#ff1e56]' : ''}`} />
                        <span>{formatCompactMetric(c.likes)}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setReplyTargetId((prev) => (prev === c.id ? null : c.id))}
                        className="text-[11px] font-bold text-zinc-400 hover:text-white cursor-pointer"
                      >
                        Reply
                      </button>
                    </div>

                    {replyTargetId === c.id && (
                      <div className="flex items-center gap-1.5 pt-1">
                        <input
                          type="text"
                          value={replyText}
                          onChange={(e) => setReplyText(e.target.value)}
                          placeholder={`Reply to ${c.author}...`}
                          className="flex-1 min-w-0 px-2.5 py-1 rounded-lg bg-black/50 border border-white/10 text-[11px] text-white outline-none focus:border-[#ff1e56]"
                        />
                        <button
                          type="button"
                          onClick={() => handlePostReply(c.id)}
                          className="px-2.5 py-1 rounded-lg bg-[#e50914] text-white text-[10px] font-black cursor-pointer"
                        >
                          Reply
                        </button>
                      </div>
                    )}

                    {c.replies && c.replies.length > 0 && (
                      <div className="pl-3 mt-1.5 border-l border-white/10 space-y-1">
                        {c.replies.map((rep) => (
                          <div key={rep.id} className="text-[11px] text-zinc-300 flex items-start gap-1.5">
                            <CornerDownRight className="w-3 h-3 text-[#ff7a00] shrink-0 mt-0.5" />
                            <div>
                              <span className="font-black text-amber-300 mr-1.5">{rep.author}</span>
                              <span>{rep.text}</span>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
};
