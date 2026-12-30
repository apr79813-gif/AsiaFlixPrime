import React, { useEffect, useMemo, useRef, useState } from 'react';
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
  Pin,
  Loader2,
} from 'lucide-react';
import {
  VideoCommentDramaMeta,
  VideoCommentEntry,
  addUserCommentReply,
  addUserVideoComment,
  formatCompactMetric,
  getDynamicVideoEngagement,
  getSeededVideoComments,
  getVideoCommentsHasMore,
  isVideoDownloadedStatByMe,
  isVideoLikedByMe,
  markVideoDownloadedStatByMe,
  toggleCommentLikeByMe,
  toggleVideoLikeByMe,
} from '../services/vipPlayerHelper';
import { loadVipProfile } from './UserProfileModal';
import {
  RealItemStat,
  fetchRealItemStats,
  isAdminRealModeEnabled,
  logPolicyViolationEvent,
  logUserInAppActivity,
  recordRealItemEvent,
} from '../services/supabaseService';

interface VideoEngagementBarProps {
  itemId: string;
  title: string;
  rating?: number;
  releasedAtMs?: number;
  hasStreamLink?: boolean;
  isMusic?: boolean;
  isSaved?: boolean;
  isDownloadedOffline?: boolean;
  dramaMeta?: VideoCommentDramaMeta;
  onToggleSave?: () => void;
  onShare?: () => void;
  onDownload?: () => void;
  isOwnerRole?: boolean;
}

export const VideoEngagementBar: React.FC<VideoEngagementBarProps> = ({
  itemId,
  title,
  rating = 9.0,
  releasedAtMs,
  hasStreamLink = true,
  isMusic = false,
  isSaved = false,
  isDownloadedOffline = false,
  dramaMeta,
  onToggleSave,
  onShare,
  onDownload,
  isOwnerRole = false,
}) => {
  const baseMetrics = useMemo(
    () =>
      getDynamicVideoEngagement({
        itemId,
        rating,
        releasedAtMs,
        hasStreamLink,
        titleSeed: title,
        isShortClip: false,
      }),
    [itemId, rating, releasedAtMs, hasStreamLink, title]
  );

  const [liked, setLiked] = useState<boolean>(() => isVideoLikedByMe(itemId));
  const [downloadedStat, setDownloadedStat] = useState<boolean>(
    () => isDownloadedOffline || isVideoDownloadedStatByMe(itemId)
  );
  const [sharedPulse, setSharedPulse] = useState<boolean>(false);
  const [commentsOpen, setCommentsOpen] = useState<boolean>(true);
  const [commentText, setCommentText] = useState<string>('');
  const [commentLimit, setCommentLimit] = useState<number>(25);
  const [isLoadingMoreComments, setIsLoadingMoreComments] = useState<boolean>(false);
  const loadMoreTimerRef = useRef<number | null>(null);
  const commentPostTimestampsRef = useRef<number[]>([]);
  const [commentNotice, setCommentNotice] = useState<string | null>(null);
  const [isAdminRealModeOn, setIsAdminRealModeOn] = useState<boolean>(() => isAdminRealModeEnabled());
  const [realStats, setRealStats] = useState<RealItemStat | null>(null);
  const showRealOwnerStats = Boolean(isOwnerRole && isAdminRealModeOn);

  const [comments, setComments] = useState<VideoCommentEntry[]>(() =>
    getSeededVideoComments({
      itemId,
      title,
      baseLikes: baseMetrics.likes,
      isMusic,
      releasedAtMs,
      hasStreamLink,
      dramaMeta,
      limit: 25,
    })
  );
  const [replyTargetId, setReplyTargetId] = useState<string | null>(null);
  const [replyText, setReplyText] = useState<string>('');

  useEffect(() => {
    setLiked(isVideoLikedByMe(itemId));
    setDownloadedStat(isDownloadedOffline || isVideoDownloadedStatByMe(itemId));
    setCommentLimit(25);
    setComments(
      getSeededVideoComments({
        itemId,
        title,
        baseLikes: baseMetrics.likes,
        isMusic,
        releasedAtMs,
        hasStreamLink,
        dramaMeta,
        limit: 25,
      })
    );
    setReplyTargetId(null);
    setReplyText('');
  }, [
    itemId,
    title,
    baseMetrics.likes,
    isMusic,
    isDownloadedOffline,
    releasedAtMs,
    hasStreamLink,
    dramaMeta?.releaseYear,
    dramaMeta?.director,
    dramaMeta?.genre,
  ]);

  useEffect(() => {
    setComments(
      getSeededVideoComments({
        itemId,
        title,
        baseLikes: baseMetrics.likes,
        isMusic,
        releasedAtMs,
        hasStreamLink,
        dramaMeta,
        limit: commentLimit,
      })
    );
  }, [commentLimit]);

  useEffect(() => {
    const syncRealMode = () => setIsAdminRealModeOn(isAdminRealModeEnabled());
    window.addEventListener('asiaflix-admin-real-mode-changed', syncRealMode);
    return () => window.removeEventListener('asiaflix-admin-real-mode-changed', syncRealMode);
  }, []);

  useEffect(() => {
    if (!showRealOwnerStats) {
      setRealStats(null);
      return;
    }
    let alive = true;
    void fetchRealItemStats(itemId).then((st) => {
      if (alive) setRealStats(st);
    });
    return () => {
      alive = false;
    };
  }, [showRealOwnerStats, itemId]);

  useEffect(() => {
    return () => {
      if (loadMoreTimerRef.current) window.clearTimeout(loadMoreTimerRef.current);
    };
  }, []);

  const hasMoreComments = useMemo(
    () => getVideoCommentsHasMore({ itemId, loadedRegularCount: commentLimit, releasedAtMs, hasStreamLink }),
    [itemId, commentLimit, releasedAtMs, hasStreamLink]
  );

  const triggerLoadMoreComments = () => {
    if (!hasMoreComments || isLoadingMoreComments) return;
    setIsLoadingMoreComments(true);
    loadMoreTimerRef.current = window.setTimeout(() => {
      setCommentLimit((prev) => prev + 25);
      setIsLoadingMoreComments(false);
    }, 200);
  };

  const handleCommentsScroll = (e: React.UIEvent<HTMLDivElement>) => {
    const el = e.currentTarget;
    if (el.scrollHeight - el.scrollTop - el.clientHeight < 90) {
      triggerLoadMoreComments();
    }
  };

  const userAddedComments = useMemo(
    () => comments.filter((c) => c.id.startsWith('uc-')),
    [comments]
  );
  const visibleComments = showRealOwnerStats ? userAddedComments : comments;
  const userAddedCount = userAddedComments.length;

  const displayedLikes = showRealOwnerStats
    ? realStats?.likes ?? 0
    : baseMetrics.likes + (liked ? 1 : 0);
  const displayedComments = showRealOwnerStats
    ? realStats?.comments ?? userAddedCount
    : baseMetrics.commentsCount + userAddedCount;
  const displayedShares = showRealOwnerStats
    ? realStats?.shares ?? 0
    : baseMetrics.sharesCount + (sharedPulse ? 1 : 0);
  const displayedSaves = showRealOwnerStats
    ? (isSaved ? 1 : 0)
    : baseMetrics.savesCount + (isSaved ? 1 : 0);
  const displayedDownloads = showRealOwnerStats
    ? realStats?.downloads ?? 0
    : baseMetrics.downloadsCount + (downloadedStat || isDownloadedOffline ? 1 : 0);
  const displayedViews = showRealOwnerStats ? realStats?.views ?? 0 : baseMetrics.viewsCount;

  const activeProfileMeta = useMemo(() => {
    const prof = loadVipProfile();
    const displayName = prof?.name?.trim() || 'VIP Member';
    const rawHandle = prof?.username?.trim() || prof?.name?.trim() || 'vip_member';
    const username = `@${rawHandle.replace(/^@/, '').toLowerCase().replace(/[^a-z0-9._-]+/g, '') || 'vip_member'}`;
    const avatarUrl =
      prof?.avatar && /^(data:image\/|https?:\/\/|\/)/i.test(prof.avatar) ? prof.avatar : '';
    return { displayName, username, avatarUrl };
  }, [comments.length]);

  const handleLikeToggle = () => {
    const next = toggleVideoLikeByMe(itemId);
    setLiked(next);
    void recordRealItemEvent(itemId, title, next ? 'like' : 'unlike');
  };

  const handleShareClick = () => {
    setSharedPulse(true);
    window.setTimeout(() => setSharedPulse(false), 2000);
    void recordRealItemEvent(itemId, title, 'share');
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

    const now = Date.now();
    commentPostTimestampsRef.current = commentPostTimestampsRef.current.filter((t) => now - t < 60_000);
    const hasSpamLinkOrAbuse =
      /(https?:\/\/|www\.|t\.me\/|bit\.ly\/|free\s+money|whatsapp\s*\+?\d|casino|betting|porn|xxx|fuck|bitch|motherfucker|madarchod|bhenchod|chutiya|gaandu|harami)/i.test(
        clean
      );
    if (commentPostTimestampsRef.current.length >= 4 || hasSpamLinkOrAbuse) {
      const reason = hasSpamLinkOrAbuse
        ? 'Blocked spam link or abusive language in comment.'
        : 'Comment rate limit exceeded (more than 4 comments in 60s).';
      setCommentNotice(`⚠️ ${reason}`);
      window.setTimeout(() => setCommentNotice(null), 4500);
      void logPolicyViolationEvent({
        violationType: 'violation_spam',
        severity: 'medium',
        title: `Comment Spam: ${title}`,
        details: `${reason} Text: "${clean.slice(0, 80)}"`,
      });
      return;
    }

    commentPostTimestampsRef.current.push(now);
    setCommentNotice(null);
    addUserVideoComment(itemId, activeProfileMeta.displayName, clean, {
      username: activeProfileMeta.username,
      avatarUrl: activeProfileMeta.avatarUrl || undefined,
    });
    void recordRealItemEvent(itemId, title, 'comment');
    void logUserInAppActivity({
      activityType: 'comment_post',
      title,
      details: clean.slice(0, 140),
    });
    setCommentText('');
    setComments(
      getSeededVideoComments({
        itemId,
        title,
        baseLikes: baseMetrics.likes,
        isMusic,
        releasedAtMs,
        hasStreamLink,
        dramaMeta,
        limit: commentLimit,
      })
    );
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
      addUserCommentReply(itemId, commentId, activeProfileMeta.username, clean);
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
                  author: activeProfileMeta.username,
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
      className="bg-white/[0.03] backdrop-blur-2xl border-t border-white/15 px-3 sm:px-4 py-3 space-y-3"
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

        <span className="ml-auto hidden sm:inline-flex items-center gap-1.5 text-[11px] font-bold text-zinc-400 shrink-0 pl-2">
          {showRealOwnerStats && (
            <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/45 text-[9.5px] font-black text-emerald-300 uppercase tracking-wider">
              🟢 Real Stats (Admin Only)
            </span>
          )}
          <span>{formatCompactMetric(displayedViews)} streams</span>
        </span>
      </div>

      {/* Expandable Interactive Comments Section */}
      {commentsOpen && (
        <div className="rounded-2xl bg-white/[0.06] backdrop-blur-2xl border border-white/15 shadow-[0_8px_28px_rgba(0,0,0,0.32)] p-3 sm:p-3.5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h4 className="text-xs font-black uppercase tracking-wider text-white flex items-center gap-1.5">
              <span>Comments</span>
              <span className="text-[#ff7a00]">{formatCompactMetric(displayedComments)}</span>
              {showRealOwnerStats && (
                <span className="sm:hidden px-1.5 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/45 text-[9px] font-black text-emerald-300 normal-case">
                  🟢 Real
                </span>
              )}
            </h4>
            <span className="text-[10.5px] font-semibold text-zinc-400">
              {showRealOwnerStats
                ? `${visibleComments.length} real comment${visibleComments.length === 1 ? '' : 's'}`
                : visibleComments.length === 0
                  ? 'Fresh release'
                  : hasMoreComments
                    ? `${visibleComments.length} loaded · Scroll for more`
                    : `${visibleComments.length} comment${visibleComments.length === 1 ? '' : 's'}`}
            </span>
          </div>

          {/* Add a Comment Input */}
          <form onSubmit={handlePostComment} className="flex items-center gap-2">
            {activeProfileMeta.avatarUrl ? (
              <img
                src={activeProfileMeta.avatarUrl}
                alt={activeProfileMeta.displayName}
                className="w-7 h-7 rounded-full object-cover border border-[#ff1e56]/60 shrink-0"
              />
            ) : (
              <div className="w-7 h-7 rounded-full bg-gradient-to-br from-[#e50914] to-[#ff7a00] text-white text-[11px] font-black flex items-center justify-center shrink-0">
                {activeProfileMeta.displayName.charAt(0).toUpperCase() || 'V'}
              </div>
            )}
            <input
              type="text"
              value={commentText}
              onChange={(e) => setCommentText(e.target.value)}
              placeholder={`Comment as ${activeProfileMeta.username}...`}
              maxLength={240}
              className="flex-1 min-w-0 px-3 py-1.5 rounded-xl bg-white/[0.06] backdrop-blur-md border border-white/15 focus:border-[#ff1e56] text-xs text-white placeholder-zinc-400 outline-none"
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

          {commentNotice && (
            <div className="px-3 py-2 rounded-xl bg-amber-500/15 border border-amber-400/40 text-[11px] font-bold text-amber-200">
              {commentNotice}
            </div>
          )}

          {/* Infinite Scroll Comments Feed */}
          <div
            onScroll={handleCommentsScroll}
            className="space-y-3 max-h-72 overflow-y-auto pr-1"
          >
            {visibleComments.length === 0 ? (
              <p className="text-xs text-zinc-400 text-center py-4 font-semibold">
                {showRealOwnerStats ? 'No real viewer comments recorded yet for this title.' : `Be the first to comment on ${title}!`}
              </p>
            ) : (
              visibleComments.map((c) => (
              <div
                key={c.id}
                className={`space-y-1.5 ${
                  c.pinned ? 'p-2.5 rounded-xl bg-white/[0.04] border border-amber-400/25' : ''
                }`}
              >
                {c.pinned && (
                  <div className="flex items-center gap-1 text-[10px] font-bold text-amber-300 mb-1">
                    <Pin className="w-3 h-3" />
                    <span>Pinned by AsiaFlix Prime</span>
                  </div>
                )}
                <div className="flex items-start gap-2.5">
                  {c.avatarUrl ? (
                    <img
                      src={c.avatarUrl}
                      alt={c.author}
                      loading="lazy"
                      className="w-7 h-7 rounded-full object-cover border border-white/20 shrink-0 mt-0.5 bg-zinc-800"
                    />
                  ) : (
                    <div
                      className={`w-7 h-7 rounded-full bg-gradient-to-br ${c.avatarColor} text-white text-[10px] font-black flex items-center justify-center shrink-0 mt-0.5`}
                    >
                      {c.author.replace('@', '').charAt(0).toUpperCase()}
                    </div>
                  )}
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-[11px] font-black text-zinc-100">{c.author}</span>
                      {c.username && (
                        <span className="text-[10px] text-zinc-400 font-semibold">{c.username}</span>
                      )}
                      <span className="text-[10px] text-zinc-500">• {c.timeAgo}</span>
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
                          placeholder={`Reply to ${c.username || c.author}...`}
                          className="flex-1 min-w-0 px-2.5 py-1 rounded-lg bg-white/[0.06] backdrop-blur-md border border-white/15 text-[11px] text-white outline-none focus:border-[#ff1e56]"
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
                      <div className="pl-3 mt-1.5 border-l border-white/10 space-y-1.5">
                        {c.replies.map((rep) => (
                          <div key={rep.id} className="text-[11px] text-zinc-300 flex items-start gap-2">
                            {rep.isOfficialReply ? (
                              <img
                                src={rep.avatarUrl || '/logo-watermark.png'}
                                alt="AsiaFlix Prime"
                                className="w-5 h-5 rounded-md object-contain bg-black border border-[#ff1e56]/40 shrink-0 mt-0.5 p-0.5"
                              />
                            ) : (
                              <CornerDownRight className="w-3 h-3 text-[#ff7a00] shrink-0 mt-0.5" />
                            )}
                            <div className="min-w-0 flex-1">
                              {rep.isOfficialReply ? (
                                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-gradient-to-r from-[#e50914]/25 to-[#ff1e56]/25 border border-[#ff1e56]/40 text-white font-black text-[10px] mr-1.5">
                                  <span>{rep.author}</span>
                                  <span className="text-[#ff7a00]">• Official</span>
                                </span>
                              ) : (
                                <span className="font-black text-amber-300 mr-1.5">{rep.author}</span>
                              )}
                              <span className="leading-relaxed">{rep.text}</span>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>
              ))
            )}

            {!showRealOwnerStats && hasMoreComments && (
              <div className="pt-1 flex justify-center">
                <button
                  type="button"
                  onClick={triggerLoadMoreComments}
                  className="px-3 py-1 rounded-lg bg-white/[0.06] hover:bg-white/10 text-[11px] font-bold text-zinc-300 flex items-center gap-1.5 cursor-pointer"
                >
                  {isLoadingMoreComments && <Loader2 className="w-3 h-3 animate-spin text-[#ff1e56]" />}
                  <span>{isLoadingMoreComments ? 'Loading more...' : 'Load 25 more comments'}</span>
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
};
