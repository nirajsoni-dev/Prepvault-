import React, { useEffect, useMemo, useRef, useState } from 'react';
import { CourseItem, LiveLectureMessage } from '../../types';
import {
  adminAnswerLiveDoubt,
  adminSetLectureLiveStatus,
  adminTogglePinLiveMessage,
  deleteLiveMessage,
  isSafeHttpUrl,
  sendLiveMessage,
  subscribeLiveMessages,
} from '../../firebase/adminService';
import { LivePollsPanel } from './LivePollsPanel';
import { NativeLiveStage } from './NativeLiveStage';
import { auth } from '../../firebase/config';
import {
  formatCountdown,
  formatScheduledDate,
  getSafeVideoEmbed,
} from '../../utils/lectureVideo';
import {
  ArrowLeft,
  BarChart3,
  CalendarClock,
  CheckCircle2,
  ExternalLink,
  FileText,
  HelpCircle,
  ListVideo,
  Lock,
  Maximize,
  MessageSquare,
  Minimize,
  Pause,
  PictureInPicture2,
  Pin,
  Play,
  Radio,
  RotateCcw,
  RotateCw,
  Send,
  Square,
  Trash2,
  User,
  Volume2,
  VolumeX,
} from 'lucide-react';

interface LecturePlayerModalProps {
  courseId: string;
  chapterTitle: string;
  lecture: CourseItem;
  playlist: CourseItem[];
  chapterNotes: CourseItem[];
  isAdmin: boolean;
  canEndLiveClasses?: boolean;
  isLocked?: boolean;
  priceLabel?: string;
  onBuyClick?: () => void;
  viewerName: string;
  watchedIds: string[];
  onToggleWatched: (lectureId: string) => void;
  onSelectLecture: (lec: CourseItem) => void;
  onClose: () => void;
  onStatusChanged?: () => void;
}

type PlayerSideTab = 'chat' | 'doubts' | 'polls' | 'playlist' | 'notes';

const SPEED_OPTIONS = [0.75, 1, 1.25, 1.5, 2];

function formatMediaTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const total = Math.floor(seconds);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export const LecturePlayerModal: React.FC<LecturePlayerModalProps> = ({
  courseId,
  chapterTitle,
  lecture,
  playlist,
  chapterNotes,
  isAdmin,
  canEndLiveClasses = false,
  isLocked = false,
  priceLabel,
  onBuyClick,
  viewerName,
  watchedIds,
  onToggleWatched,
  onSelectLecture,
  onClose,
  onStatusChanged,
}) => {
  const effectiveLocked = isLocked && !isAdmin;
  const isLiveLecture = Boolean(lecture.isLive);
  const liveStatus = lecture.liveStatus || (isLiveLecture ? 'scheduled' : 'ended');
  const isLiveNow = isLiveLecture && liveStatus === 'live';
  const isScheduled = isLiveLecture && liveStatus === 'scheduled';
  const isEnded = isLiveLecture && liveStatus === 'ended';

  const [sideTab, setSideTab] = useState<PlayerSideTab>(isLiveLecture ? 'chat' : 'playlist');
  const [preferReplay, setPreferReplay] = useState(isEnded && Boolean(lecture.recordingUrl));
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [updatingStatus, setUpdatingStatus] = useState(false);

  // Live chat & doubts state
  const [messages, setMessages] = useState<LiveLectureMessage[]>([]);
  const [chatText, setChatText] = useState('');
  const [doubtText, setDoubtText] = useState('');
  const [replyingDoubtId, setReplyingDoubtId] = useState<string | null>(null);
  const [replyText, setReplyText] = useState('');
  const [sendingMsg, setSendingMsg] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const chatEndRef = useRef<HTMLDivElement>(null);

  // Custom HTML5 video state
  const videoContainerRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [isMuted, setIsMuted] = useState(false);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showSpeedMenu, setShowSpeedMenu] = useState(false);

  // Reset per-lecture UI state when switching videos
  useEffect(() => {
    setPreferReplay(Boolean(lecture.isLive && lecture.liveStatus === 'ended' && lecture.recordingUrl));
    setSideTab(lecture.isLive ? 'chat' : 'playlist');
    setIsPlaying(false);
    setCurrentTime(0);
    setDuration(0);
    setShowSpeedMenu(false);
    setChatError(null);
  }, [lecture.id, lecture.isLive, lecture.liveStatus, lecture.recordingUrl]);

  // Countdown tick for scheduled live class
  useEffect(() => {
    if (!isScheduled || !lecture.scheduledAt) return;
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [isScheduled, lecture.scheduledAt]);

  // Subscribe to real-time live chat / doubts for this lecture
  useEffect(() => {
    if (!auth.currentUser || effectiveLocked) {
      setMessages([]);
      return;
    }
    const unsub = subscribeLiveMessages(
      courseId,
      lecture.id,
      list => {
        setMessages(list);
        setChatError(null);
      },
      err => {
        setChatError(err.message);
      }
    );
    return () => unsub();
  }, [courseId, lecture.id, effectiveLocked]);

  // Scroll to newest chat message
  useEffect(() => {
    if (sideTab === 'chat') {
      chatEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
  }, [messages.length, sideTab]);

  // Keyboard shortcuts (Escape to close, Space to toggle HTML5 video)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      } else if (
        e.key === ' ' &&
        !(e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement)
      ) {
        if (videoRef.current) {
          e.preventDefault();
          if (videoRef.current.paused) {
            videoRef.current.play().catch(() => {});
          } else {
            videoRef.current.pause();
          }
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const activeMediaUrl = useMemo(() => {
    if (isEnded && (preferReplay || !lecture.url) && lecture.recordingUrl) {
      return lecture.recordingUrl;
    }
    return lecture.url || '';
  }, [isEnded, preferReplay, lecture.recordingUrl, lecture.url]);

  const useNativeLiveStage = useMemo(() => {
    if (!isLiveLecture) return false;
    if (isEnded && preferReplay && Boolean(lecture.recordingUrl)) return false;
    if (lecture.broadcastMode === 'external' && Boolean(lecture.url)) return false;
    return lecture.broadcastMode === 'native' || !lecture.url;
  }, [isLiveLecture, isEnded, preferReplay, lecture.recordingUrl, lecture.broadcastMode, lecture.url]);

  const embed = useMemo(() => getSafeVideoEmbed(activeMediaUrl, true), [activeMediaUrl]);
  const safeExternalUrl = isSafeHttpUrl(activeMediaUrl) ? activeMediaUrl : '';
  const pinnedMessage = useMemo(() => messages.find(m => m.isPinned) || null, [messages]);
  const chatMessages = useMemo(() => messages.filter(m => !m.isDoubt), [messages]);
  const doubtMessages = useMemo(() => messages.filter(m => Boolean(m.isDoubt)), [messages]);
  const isWatched = watchedIds.includes(lecture.id);

  const toggleVideoPlay = () => {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) {
      v.play().catch(() => {});
    } else {
      v.pause();
    }
  };

  const seekBy = (delta: number) => {
    const v = videoRef.current;
    if (!v) return;
    v.currentTime = Math.max(0, Math.min(v.duration || 0, v.currentTime + delta));
  };

  const handleSpeedChange = (rate: number) => {
    setPlaybackRate(rate);
    if (videoRef.current) videoRef.current.playbackRate = rate;
    setShowSpeedMenu(false);
  };

  const handleToggleMute = () => {
    const v = videoRef.current;
    if (!v) return;
    v.muted = !v.muted;
    setIsMuted(v.muted);
  };

  const handleTogglePiP = async () => {
    const v = videoRef.current;
    if (!v || !document.pictureInPictureEnabled) return;
    try {
      if (document.pictureInPictureElement) {
        await document.exitPictureInPicture();
      } else {
        await v.requestPictureInPicture();
      }
    } catch {
      // Ignore unsupported PiP errors
    }
  };

  const handleToggleFullscreen = async () => {
    const container = videoContainerRef.current;
    if (!container) return;
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else {
        await container.requestFullscreen();
      }
    } catch {
      // Ignore fullscreen denial
    }
  };

  const handleLiveStatusChange = async (next: 'live' | 'ended' | 'scheduled') => {
    if (next === 'ended' && !canEndLiveClasses) {
      setChatError('Only Admin or roles with "End live classes" permission can close this class.');
      return;
    }
    setUpdatingStatus(true);
    try {
      await adminSetLectureLiveStatus(courseId, lecture.id, next, lecture.title);
      onStatusChanged?.();
    } catch (err) {
      setChatError(err instanceof Error ? err.message : 'Failed to update live class status.');
    } finally {
      setUpdatingStatus(false);
    }
  };

  const handleSendChat = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = chatText.trim();
    if (!text || sendingMsg) return;
    setSendingMsg(true);
    setChatError(null);
    try {
      await sendLiveMessage(courseId, lecture.id, text, viewerName || 'Student', isAdmin, false);
      setChatText('');
    } catch (err) {
      setChatError(err instanceof Error ? err.message : 'Could not send message.');
    } finally {
      setSendingMsg(false);
    }
  };

  const handleSendDoubt = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = doubtText.trim();
    if (!text || sendingMsg) return;
    setSendingMsg(true);
    setChatError(null);
    try {
      await sendLiveMessage(courseId, lecture.id, text, viewerName || 'Student', isAdmin, true);
      setDoubtText('');
    } catch (err) {
      setChatError(err instanceof Error ? err.message : 'Could not post doubt.');
    } finally {
      setSendingMsg(false);
    }
  };

  const handleAnswerDoubt = async (doubtId: string) => {
    const clean = replyText.trim();
    if (!clean || sendingMsg) return;
    setSendingMsg(true);
    setChatError(null);
    try {
      await adminAnswerLiveDoubt(courseId, lecture.id, doubtId, clean, lecture.teacherName || viewerName || 'Teacher');
      setReplyingDoubtId(null);
      setReplyText('');
    } catch (err) {
      setChatError(err instanceof Error ? err.message : 'Could not post answer.');
    } finally {
      setSendingMsg(false);
    }
  };

  const handleTogglePin = async (msg: LiveLectureMessage) => {
    try {
      await adminTogglePinLiveMessage(courseId, lecture.id, msg.id, !msg.isPinned);
    } catch (err) {
      setChatError(err instanceof Error ? err.message : 'Could not update pinned message.');
    }
  };

  const handleDeleteMsg = async (msgId: string) => {
    try {
      await deleteLiveMessage(courseId, lecture.id, msgId);
    } catch (err) {
      setChatError(err instanceof Error ? err.message : 'Could not delete message.');
    }
  };

  const currentIdx = playlist.findIndex(p => p.id === lecture.id);
  const nextLecture = currentIdx >= 0 && currentIdx < playlist.length - 1 ? playlist[currentIdx + 1] : null;
  const countdownText = isScheduled ? formatCountdown(lecture.scheduledAt, nowMs) : '';

  return (
    <div className="fixed inset-0 z-50 bg-[#0B0F17] flex flex-col">
      {/* Compact Theater Top Bar */}
      <header className="h-14 px-3 sm:px-5 bg-[#0F1623] border-b border-white/10 flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onClose}
            className="w-10 h-10 rounded-xl bg-white/10 hover:bg-white/20 text-white flex items-center justify-center shrink-0 cursor-pointer transition-colors"
            aria-label="Close lecture player"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>

          <div className="min-w-0">
            <div className="flex items-center gap-2 text-[11px] text-slate-400 truncate">
              {isLiveNow && (
                <span className="inline-flex items-center gap-1.5 font-semibold text-rose-400 shrink-0">
                  <span className="w-2 h-2 rounded-full bg-rose-500 animate-pulse" />
                  Live
                </span>
              )}
              {isScheduled && (
                <span className="font-semibold text-amber-300 shrink-0">Scheduled Live</span>
              )}
              {isEnded && (
                <span className="font-medium text-slate-300 shrink-0">
                  {lecture.recordingUrl ? 'Live Replay' : 'Class Ended'}
                </span>
              )}
              {!isLiveLecture && (
                <span className="font-medium text-emerald-400 shrink-0">Recorded</span>
              )}
              {lecture.isFreePreview && !isAdmin && (
                <span className="px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 text-[10px] font-bold shrink-0">
                  Free Preview
                </span>
              )}
              <span aria-hidden="true">·</span>
              <span className="truncate">{chapterTitle}</span>
            </div>
            <h1 className="text-sm sm:text-base font-semibold text-white truncate leading-tight">
              {lecture.title}
            </h1>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {isAdmin && isLiveLecture && !useNativeLiveStage && (
            <>
              {liveStatus !== 'live' ? (
                <button
                  type="button"
                  disabled={updatingStatus}
                  onClick={() => handleLiveStatusChange('live')}
                  className="h-9 px-3 bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                >
                  <Radio className="w-3.5 h-3.5" />
                  <span>Go Live</span>
                </button>
              ) : canEndLiveClasses ? (
                <button
                  type="button"
                  disabled={updatingStatus}
                  onClick={() => handleLiveStatusChange('ended')}
                  className="h-9 px-3 bg-white/15 hover:bg-rose-600 disabled:opacity-60 text-white rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                >
                  <Square className="w-3 h-3 fill-current" />
                  <span>End Live</span>
                </button>
              ) : (
                <span
                  className="h-9 px-3 bg-white/10 text-slate-300 rounded-lg text-[11px] font-medium inline-flex items-center gap-1.5 whitespace-nowrap"
                  title="Only Admin or roles with End Live permission can close this class"
                >
                  <Lock className="w-3 h-3" />
                  <span>Admin only to end</span>
                </span>
              )}
            </>
          )}

          {safeExternalUrl && !useNativeLiveStage && (
            <a
              href={safeExternalUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="hidden sm:inline-flex h-9 px-3 bg-white/10 hover:bg-white/20 text-white rounded-lg text-xs font-medium items-center gap-1.5 whitespace-nowrap"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Open</span>
            </a>
          )}
        </div>
      </header>

      {/* Main Split: Video Stage (Left/Top) + Side Panel (Right/Bottom) */}
      <div className="flex-1 flex flex-col lg:flex-row min-h-0 overflow-hidden">
        {/* Video Theater Column */}
        <div className="flex flex-col lg:flex-1 min-h-0 bg-[#0B0F17] lg:overflow-y-auto shrink-0 lg:shrink">
          <div
            ref={videoContainerRef}
            className="relative w-full aspect-video bg-black flex items-center justify-center overflow-hidden"
          >
            {/* Strict Purchase Lock Guard */}
            {effectiveLocked ? (
              <div className="w-full h-full bg-gradient-to-br from-[#0F172A] via-[#131C31] to-[#0B0F17] flex flex-col items-center justify-center text-center px-6 py-8 space-y-4">
                <div className="w-14 h-14 rounded-2xl bg-amber-500/15 border border-amber-400/30 text-amber-300 flex items-center justify-center">
                  <Lock className="w-7 h-7" />
                </div>
                <div className="space-y-1.5 max-w-md">
                  <h2 className="text-lg font-bold text-white">Buy batch to unlock this lecture</h2>
                  <p className="text-xs text-slate-300 leading-relaxed">
                    This class is reserved for enrolled students. Purchase the batch to get full access to all lectures, live rooms, notes, and tests.
                  </p>
                </div>
                {onBuyClick && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onBuyClick();
                    }}
                    className="h-10 px-5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold cursor-pointer transition-colors"
                  >
                    {priceLabel ? `Enroll Now · ${priceLabel}` : 'Enroll Now to Unlock'}
                  </button>
                )}
              </div>
            ) : useNativeLiveStage ? (
              <NativeLiveStage
                courseId={courseId}
                lecture={lecture}
                isAdmin={isAdmin}
                canEndLiveClasses={canEndLiveClasses}
                viewerName={viewerName}
                onStatusChanged={onStatusChanged}
                onWatchReplay={() => setPreferReplay(true)}
                onToggleFullscreen={handleToggleFullscreen}
                isFullscreen={isFullscreen}
              />
            ) : isScheduled && !isAdmin ? (
              <div className="w-full h-full bg-gradient-to-br from-[#0F172A] via-[#131C31] to-[#0B0F17] flex flex-col items-center justify-center text-center px-6 py-8 space-y-4">
                <div className="w-14 h-14 rounded-2xl bg-amber-500/15 border border-amber-400/30 text-amber-300 flex items-center justify-center">
                  <CalendarClock className="w-7 h-7" />
                </div>
                <div className="space-y-1.5 max-w-md">
                  <p className="text-xs font-semibold text-amber-300">Live class starts soon</p>
                  <h2 className="text-lg sm:text-xl font-bold text-white leading-snug">
                    {lecture.title}
                  </h2>
                  {lecture.scheduledAt && (
                    <p className="text-xs text-slate-300">
                      {formatScheduledDate(lecture.scheduledAt)}
                      {lecture.teacherName ? ` · ${lecture.teacherName}` : ''}
                    </p>
                  )}
                </div>
                {countdownText && (
                  <div className="text-2xl sm:text-3xl font-mono font-bold text-white tabular-nums tracking-tight">
                    {countdownText}
                  </div>
                )}
                <p className="text-xs text-slate-400 max-w-sm">
                  This screen will automatically unlock as soon as the teacher starts the live class.
                </p>
              </div>
            ) : isEnded && !preferReplay && !lecture.recordingUrl ? (
              <div className="w-full h-full bg-gradient-to-br from-[#0F172A] to-[#0B0F17] flex flex-col items-center justify-center text-center px-6 py-8 space-y-3">
                <div className="w-12 h-12 rounded-2xl bg-white/10 text-slate-300 flex items-center justify-center">
                  <CheckCircle2 className="w-6 h-6" />
                </div>
                <h2 className="text-lg font-bold text-white">This live class has ended</h2>
                <p className="text-xs text-slate-400 max-w-sm">
                  The recording will appear here once uploaded by your teacher. You can still review chat doubts and chapter notes below.
                </p>
                {safeExternalUrl && (
                  <a
                    href={safeExternalUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-1 px-4 py-2 bg-white text-slate-900 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Open Original Link</span>
                  </a>
                )}
              </div>
            ) : embed.supportsIframe ? (
              <iframe
                src={embed.src}
                title={lecture.title}
                className="w-full h-full border-0"
                allow="camera; microphone; fullscreen; display-capture; autoplay; clipboard-write; encrypted-media; picture-in-picture"
                allowFullScreen
              />
            ) : embed.kind === 'video' ? (
              <>
                <video
                  ref={videoRef}
                  src={embed.src}
                  playsInline
                  onClick={toggleVideoPlay}
                  onPlay={() => setIsPlaying(true)}
                  onPause={() => setIsPlaying(false)}
                  onTimeUpdate={e => setCurrentTime(e.currentTarget.currentTime)}
                  onLoadedMetadata={e => {
                    setDuration(e.currentTarget.duration || 0);
                    e.currentTarget.playbackRate = playbackRate;
                  }}
                  onEnded={() => {
                    setIsPlaying(false);
                    if (!watchedIds.includes(lecture.id)) {
                      onToggleWatched(lecture.id);
                    }
                  }}
                  className="w-full h-full object-contain cursor-pointer"
                />

                {/* Big Center Play Button When Paused */}
                {!isPlaying && (
                  <button
                    type="button"
                    onClick={toggleVideoPlay}
                    className="absolute w-16 h-16 rounded-full bg-emerald-600/95 hover:bg-emerald-500 text-white flex items-center justify-center shadow-lg transition-transform active:scale-95 cursor-pointer"
                    aria-label="Play video"
                  >
                    <Play className="w-7 h-7 fill-current ml-0.5" />
                  </button>
                )}

                {/* Bottom Custom Control Bar with Scrim */}
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/55 to-transparent pt-8 pb-3 px-3 sm:px-4 space-y-2">
                  {/* Seek Bar */}
                  <input
                    type="range"
                    min={0}
                    max={duration || 100}
                    step={0.1}
                    value={Math.min(currentTime, duration || 100)}
                    onChange={e => {
                      const val = Number(e.target.value);
                      if (videoRef.current) videoRef.current.currentTime = val;
                      setCurrentTime(val);
                    }}
                    aria-label="Seek video"
                    className="w-full h-1.5 accent-emerald-500 cursor-pointer"
                  />

                  <div className="flex items-center justify-between gap-2 text-white">
                    <div className="flex items-center gap-1 sm:gap-2">
                      <button
                        type="button"
                        onClick={toggleVideoPlay}
                        className="w-9 h-9 rounded-lg hover:bg-white/15 flex items-center justify-center cursor-pointer"
                        aria-label={isPlaying ? 'Pause' : 'Play'}
                      >
                        {isPlaying ? <Pause className="w-4 h-4 fill-current" /> : <Play className="w-4 h-4 fill-current" />}
                      </button>
                      <button
                        type="button"
                        onClick={() => seekBy(-10)}
                        className="w-9 h-9 rounded-lg hover:bg-white/15 flex items-center justify-center cursor-pointer"
                        aria-label="Back 10 seconds"
                        title="Back 10s"
                      >
                        <RotateCcw className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => seekBy(10)}
                        className="w-9 h-9 rounded-lg hover:bg-white/15 flex items-center justify-center cursor-pointer"
                        aria-label="Forward 10 seconds"
                        title="Forward 10s"
                      >
                        <RotateCw className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={handleToggleMute}
                        className="w-9 h-9 rounded-lg hover:bg-white/15 flex items-center justify-center cursor-pointer"
                        aria-label={isMuted ? 'Unmute' : 'Mute'}
                      >
                        {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                      </button>
                      <span className="text-xs font-mono tabular-nums text-slate-200 pl-1">
                        {formatMediaTime(currentTime)} / {formatMediaTime(duration)}
                      </span>
                    </div>

                    <div className="flex items-center gap-1 relative">
                      <button
                        type="button"
                        onClick={() => setShowSpeedMenu(prev => !prev)}
                        className="h-9 px-2.5 rounded-lg hover:bg-white/15 text-xs font-mono font-semibold cursor-pointer"
                        title="Playback speed"
                      >
                        {playbackRate}x
                      </button>
                      {showSpeedMenu && (
                        <div className="absolute bottom-11 right-12 bg-[#161E2E] border border-white/15 rounded-xl py-1 shadow-xl z-20 min-w-[76px]">
                          {SPEED_OPTIONS.map(rate => (
                            <button
                              key={rate}
                              type="button"
                              onClick={() => handleSpeedChange(rate)}
                              className={`w-full px-3 py-1.5 text-xs font-mono text-left hover:bg-white/10 cursor-pointer ${
                                playbackRate === rate ? 'text-emerald-400 font-bold' : 'text-white'
                              }`}
                            >
                              {rate}x
                            </button>
                          ))}
                        </div>
                      )}
                      {typeof document !== 'undefined' && document.pictureInPictureEnabled && (
                        <button
                          type="button"
                          onClick={handleTogglePiP}
                          className="w-9 h-9 rounded-lg hover:bg-white/15 hidden sm:flex items-center justify-center cursor-pointer"
                          aria-label="Picture in picture"
                        >
                          <PictureInPicture2 className="w-4 h-4" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={handleToggleFullscreen}
                        className="w-9 h-9 rounded-lg hover:bg-white/15 flex items-center justify-center cursor-pointer"
                        aria-label="Toggle fullscreen"
                      >
                        {isFullscreen ? <Minimize className="w-4 h-4" /> : <Maximize className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                </div>
              </>
            ) : embed.kind === 'external' ? (
              <div className="w-full h-full bg-gradient-to-br from-[#0F172A] via-[#172036] to-[#0B0F17] flex flex-col items-center justify-center text-center px-6 py-8 space-y-4">
                <div className="w-14 h-14 rounded-2xl bg-emerald-500/15 border border-emerald-400/30 text-emerald-300 flex items-center justify-center">
                  {isLiveLecture ? <Radio className="w-7 h-7" /> : <Play className="w-7 h-7 fill-current ml-0.5" />}
                </div>
                <div className="space-y-1 max-w-md">
                  <p className="text-xs font-semibold text-emerald-300">{embed.platformLabel}</p>
                  <h2 className="text-lg font-bold text-white leading-snug">{lecture.title}</h2>
                  <p className="text-xs text-slate-400">
                    This session opens in {embed.platformLabel}. Keep this tab open for live doubts and chapter notes.
                  </p>
                </div>
                <a
                  href={safeExternalUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-sm font-semibold inline-flex items-center gap-2 transition-colors"
                >
                  <ExternalLink className="w-4 h-4" />
                  <span>{isLiveLecture ? 'Join Live Session' : 'Open Lecture'}</span>
                </a>
              </div>
            ) : (
              <div className="w-full h-full bg-[#0F172A] flex flex-col items-center justify-center text-center px-6 py-8 space-y-2">
                <Play className="w-8 h-8 text-slate-600" />
                <p className="text-sm font-semibold text-white">No video stream link added yet</p>
                <p className="text-xs text-slate-400 max-w-sm">
                  {isAdmin
                    ? 'Edit this lecture in Admin Panel to add a YouTube, Vimeo, or MP4 replay link, or switch it to Live Broadcast.'
                    : 'Your teacher has not attached the video for this lecture yet.'}
                </p>
              </div>
            )}
          </div>

          {/* Desktop / Below-Video Lecture Info Bar */}
          <div className="hidden lg:flex items-center justify-between gap-4 px-6 py-4 bg-[#0F1623] border-t border-white/10">
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-400">
                {lecture.teacherName && (
                  <span className="inline-flex items-center gap-1 text-slate-200 font-medium">
                    <User className="w-3.5 h-3.5 text-slate-400" />
                    {lecture.teacherName}
                  </span>
                )}
                {lecture.teacherName && lecture.durationLabel && <span aria-hidden="true">·</span>}
                {lecture.durationLabel && <span>{lecture.durationLabel}</span>}
                {embed.kind !== 'none' && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{embed.platformLabel}</span>
                  </>
                )}
                {isScheduled && lecture.scheduledAt && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{formatScheduledDate(lecture.scheduledAt)}</span>
                  </>
                )}
              </div>
              {lecture.body && (
                <p className="text-sm text-slate-300 leading-relaxed max-w-3xl">{lecture.body}</p>
              )}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {isEnded && lecture.recordingUrl && (
                <button
                  type="button"
                  onClick={() => setPreferReplay(r => !r)}
                  className="px-3.5 py-2 bg-white/10 hover:bg-white/20 text-white rounded-xl text-xs font-semibold cursor-pointer whitespace-nowrap"
                >
                  {preferReplay ? 'Original Link' : 'Watch Replay'}
                </button>
              )}
              <button
                type="button"
                onClick={() => onToggleWatched(lecture.id)}
                className={`px-3.5 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors ${
                  isWatched
                    ? 'bg-emerald-600/20 text-emerald-300 border border-emerald-500/40'
                    : 'bg-white text-slate-900 hover:bg-slate-100'
                }`}
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>{isWatched ? 'Completed' : 'Mark Complete'}</span>
              </button>
              {nextLecture && (
                <button
                  type="button"
                  onClick={() => onSelectLecture(nextLecture)}
                  className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-semibold whitespace-nowrap cursor-pointer"
                >
                  Next Lecture
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Interactive Side Panel (PW-Style: Chat / Doubts / Polls / Playlist / Notes) */}
        <aside className="flex-1 lg:flex-none lg:w-[385px] xl:w-[415px] bg-white flex flex-col min-h-0 border-t lg:border-t-0 lg:border-l border-slate-200">
          {/* Tabs */}
          <div className="flex items-center overflow-x-auto no-scrollbar border-b border-slate-200 shrink-0 bg-slate-50/80">
            {[
              { id: 'chat' as const, label: 'Chat', icon: MessageSquare, count: chatMessages.length },
              { id: 'doubts' as const, label: 'Doubts', icon: HelpCircle, count: doubtMessages.length },
              { id: 'polls' as const, label: 'Polls', icon: BarChart3, count: null as number | null },
              { id: 'playlist' as const, label: 'Lectures', icon: ListVideo, count: playlist.length },
              { id: 'notes' as const, label: 'Notes', icon: FileText, count: chapterNotes.length },
            ].map(tab => {
              const Icon = tab.icon;
              const active = sideTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setSideTab(tab.id)}
                  className={`h-12 px-3 flex-1 min-w-[74px] text-[11px] font-semibold inline-flex items-center justify-center gap-1 border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? 'border-slate-900 text-slate-900 bg-white'
                      : 'border-transparent text-slate-500 hover:text-slate-800'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span>{tab.label}</span>
                  {tab.count !== null && (
                    <span className="text-[10px] font-mono text-slate-400 tabular-nums">{tab.count}</span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Mobile quick actions strip */}
          <div className="lg:hidden px-4 py-2.5 border-b border-slate-100 flex items-center justify-between gap-2 bg-white shrink-0">
            <div className="text-xs text-slate-500 truncate">
              {lecture.teacherName || chapterTitle}
              {lecture.durationLabel ? ` · ${lecture.durationLabel}` : ''}
            </div>
            <button
              type="button"
              onClick={() => onToggleWatched(lecture.id)}
              className={`px-3 py-1.5 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 shrink-0 cursor-pointer ${
                isWatched ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-700'
              }`}
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>{isWatched ? 'Done' : 'Mark done'}</span>
            </button>
          </div>

          {/* LIVE CHAT TAB */}
          {sideTab === 'chat' && (
            <div className="flex-1 flex flex-col min-h-0">
              {pinnedMessage && (
                <div className="px-4 py-2.5 bg-amber-50 border-b border-amber-200 flex items-start justify-between gap-2 shrink-0">
                  <div className="min-w-0">
                    <div className="text-[11px] font-semibold text-amber-800 inline-flex items-center gap-1">
                      <Pin className="w-3 h-3" />
                      <span>Pinned by {pinnedMessage.senderName}</span>
                    </div>
                    <p className="text-xs text-amber-950 leading-snug mt-0.5">{pinnedMessage.text}</p>
                  </div>
                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => handleTogglePin(pinnedMessage)}
                      className="text-[11px] font-semibold text-amber-800 hover:underline shrink-0 cursor-pointer"
                    >
                      Unpin
                    </button>
                  )}
                </div>
              )}

              <div className="flex-1 overflow-y-auto px-4 py-3 space-y-2.5">
                {chatMessages.length === 0 ? (
                  <div className="py-10 text-center space-y-1.5">
                    <MessageSquare className="w-6 h-6 text-slate-300 mx-auto" />
                    <p className="text-xs font-semibold text-slate-700">
                      {isLiveLecture ? 'Live chat is quiet right now' : 'No comments yet'}
                    </p>
                    <p className="text-[11px] text-slate-500 max-w-[230px] mx-auto">
                      {isAdmin
                        ? 'Send announcements or reply to students in real time. Switch to Polls for live MCQs.'
                        : 'Say hello or react with classmates. Use the Doubts tab for questions.'}
                    </p>
                  </div>
                ) : (
                  chatMessages.map(msg => {
                    const isMine = auth.currentUser?.uid === msg.senderUid;
                    const isTeacher = msg.senderRole === 'teacher';
                    return (
                      <div
                        key={msg.id}
                        className={`rounded-xl px-3.5 py-2.5 text-xs space-y-1 ${
                          isTeacher
                            ? 'bg-emerald-50 border border-emerald-200/80'
                            : isMine
                            ? 'bg-slate-900 text-white'
                            : 'bg-slate-100 text-slate-800'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`font-semibold truncate ${
                              isTeacher
                                ? 'text-emerald-800'
                                : isMine
                                ? 'text-slate-200'
                                : 'text-slate-700'
                            }`}
                          >
                            {msg.senderName}
                            {isTeacher && ' · Teacher'}
                          </span>
                          <div className="flex items-center gap-1 shrink-0">
                            {isAdmin && (
                              <button
                                type="button"
                                onClick={() => handleTogglePin(msg)}
                                className={`p-1 rounded hover:bg-black/10 cursor-pointer ${
                                  msg.isPinned ? 'text-amber-600' : 'text-slate-400'
                                }`}
                                title={msg.isPinned ? 'Unpin' : 'Pin message'}
                              >
                                <Pin className="w-3 h-3" />
                              </button>
                            )}
                            {(isAdmin || isMine) && (
                              <button
                                type="button"
                                onClick={() => handleDeleteMsg(msg.id)}
                                className={`p-1 rounded hover:bg-black/10 cursor-pointer ${
                                  isMine && !isTeacher ? 'text-slate-400 hover:text-rose-300' : 'text-slate-400 hover:text-rose-600'
                                }`}
                                title="Delete message"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            )}
                          </div>
                        </div>
                        <p className={`leading-relaxed break-words ${isTeacher ? 'text-slate-900' : ''}`}>
                          {msg.text}
                        </p>
                      </div>
                    );
                  })
                )}
                <div ref={chatEndRef} />
              </div>

              {chatError && (
                <div className="px-4 py-2 bg-rose-50 border-t border-rose-200 text-[11px] text-rose-700 shrink-0">
                  {chatError}
                </div>
              )}

              <form onSubmit={handleSendChat} className="p-3 border-t border-slate-200 bg-white flex items-center gap-2 shrink-0">
                <input
                  type="text"
                  maxLength={400}
                  value={chatText}
                  onChange={e => setChatText(e.target.value)}
                  disabled={!auth.currentUser}
                  placeholder={
                    !auth.currentUser
                      ? 'Sign in to join chat...'
                      : isAdmin
                      ? 'Send message as Teacher...'
                      : 'Chat with your class...'
                  }
                  className="flex-1 min-w-0 h-10 px-3.5 text-xs bg-slate-100 border border-slate-200 rounded-xl focus:outline-none focus:bg-white focus:border-emerald-500 disabled:opacity-60"
                />
                <button
                  type="submit"
                  disabled={!auth.currentUser || !chatText.trim() || sendingMsg}
                  className="w-10 h-10 rounded-xl bg-slate-900 hover:bg-emerald-600 disabled:bg-slate-200 disabled:text-slate-400 text-white flex items-center justify-center shrink-0 cursor-pointer transition-colors"
                  aria-label="Send message"
                >
                  <Send className="w-4 h-4" />
                </button>
              </form>
            </div>
          )}

          {/* DOUBTS Q&A TAB (Physics Wallah-style student doubts + inline teacher answer) */}
          {sideTab === 'doubts' && (
            <div className="flex-1 flex flex-col min-h-0">
              <div className="flex-1 overflow-y-auto px-4 py-3 space-y-3">
                {doubtMessages.length === 0 ? (
                  <div className="py-10 text-center space-y-1.5">
                    <HelpCircle className="w-6 h-6 text-slate-300 mx-auto" />
                    <p className="text-xs font-semibold text-slate-700">No doubts asked yet</p>
                    <p className="text-[11px] text-slate-500 max-w-[230px] mx-auto">
                      Post your subject doubt below. Teachers can reply directly with solutions visible to the entire batch.
                    </p>
                  </div>
                ) : (
                  doubtMessages.map(d => {
                    const isMine = auth.currentUser?.uid === d.senderUid;
                    const isAnswered = Boolean(d.answerText);
                    const isReplying = replyingDoubtId === d.id;
                    return (
                      <div key={d.id} className="border border-slate-200 rounded-xl p-3 bg-white space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="text-[11px] text-slate-500">
                              <span className="font-semibold text-slate-800">{d.senderName}</span>
                              <span> · </span>
                              <span className={isAnswered ? 'text-emerald-700 font-semibold' : 'text-amber-700 font-semibold'}>
                                {isAnswered ? 'Answered' : 'Pending'}
                              </span>
                            </div>
                            <p className="text-xs text-slate-900 leading-relaxed mt-1 break-words">{d.text}</p>
                          </div>
                          {(isAdmin || isMine) && (
                            <button
                              type="button"
                              onClick={() => handleDeleteMsg(d.id)}
                              className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer shrink-0"
                              title="Delete doubt"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>

                        {isAnswered && (
                          <div className="bg-emerald-50 border border-emerald-200/80 rounded-lg p-2.5 space-y-0.5">
                            <div className="text-[11px] font-semibold text-emerald-800">
                              {d.answeredBy || 'Teacher'} · Solution
                            </div>
                            <p className="text-xs text-slate-800 leading-relaxed break-words">{d.answerText}</p>
                          </div>
                        )}

                        {isAdmin && !isReplying && (
                          <button
                            type="button"
                            onClick={() => {
                              setReplyingDoubtId(d.id);
                              setReplyText(d.answerText || '');
                            }}
                            className="text-[11px] font-semibold text-emerald-700 hover:underline cursor-pointer"
                          >
                            {isAnswered ? 'Edit reply' : 'Reply as Teacher'}
                          </button>
                        )}

                        {isAdmin && isReplying && (
                          <div className="space-y-2 pt-1">
                            <textarea
                              rows={2}
                              maxLength={500}
                              value={replyText}
                              onChange={e => setReplyText(e.target.value)}
                              placeholder="Type the solution or explanation..."
                              className="w-full p-2.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-emerald-500"
                            />
                            <div className="flex items-center justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  setReplyingDoubtId(null);
                                  setReplyText('');
                                }}
                                className="px-2.5 py-1 text-[11px] font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
                              >
                                Cancel
                              </button>
                              <button
                                type="button"
                                disabled={!replyText.trim() || sendingMsg}
                                onClick={() => handleAnswerDoubt(d.id)}
                                className="px-3 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-[11px] font-semibold disabled:opacity-50 cursor-pointer"
                              >
                                Save Reply
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>

              {chatError && (
                <div className="px-4 py-2 bg-rose-50 border-t border-rose-200 text-[11px] text-rose-700 shrink-0">
                  {chatError}
                </div>
              )}

              <form onSubmit={handleSendDoubt} className="p-3 border-t border-slate-200 bg-white flex items-center gap-2 shrink-0">
                <input
                  type="text"
                  maxLength={400}
                  value={doubtText}
                  onChange={e => setDoubtText(e.target.value)}
                  disabled={!auth.currentUser}
                  placeholder={!auth.currentUser ? 'Sign in to ask a doubt...' : 'Ask a question / doubt...'}
                  className="flex-1 min-w-0 h-10 px-3.5 text-xs bg-slate-100 border border-slate-200 rounded-xl focus:outline-none focus:bg-white focus:border-emerald-500 disabled:opacity-60"
                />
                <button
                  type="submit"
                  disabled={!auth.currentUser || !doubtText.trim() || sendingMsg}
                  className="h-10 px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-200 disabled:text-slate-400 text-white text-xs font-semibold shrink-0 cursor-pointer transition-colors"
                >
                  Ask
                </button>
              </form>
            </div>
          )}

          {/* LIVE POLLS TAB (Real-time A/B/C/D & custom classroom polls) */}
          {sideTab === 'polls' && (
            <LivePollsPanel courseId={courseId} itemId={lecture.id} isAdmin={isAdmin} />
          )}

          {/* PLAYLIST TAB */}
          {sideTab === 'playlist' && (
            <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
              {playlist.map((item, idx) => {
                const active = item.id === lecture.id;
                const done = watchedIds.includes(item.id);
                const itemLive = Boolean(item.isLive && item.liveStatus === 'live');
                const itemScheduled = Boolean(item.isLive && item.liveStatus === 'scheduled');
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onSelectLecture(item)}
                    className={`w-full px-4 py-3.5 flex items-start gap-3 text-left transition-colors cursor-pointer ${
                      active ? 'bg-emerald-50/80' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div
                      className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 mt-0.5 text-xs font-mono font-bold tabular-nums ${
                        active
                          ? 'bg-emerald-600 text-white'
                          : done
                          ? 'bg-emerald-100 text-emerald-700'
                          : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {active ? (
                        <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                      ) : done ? (
                        <CheckCircle2 className="w-4 h-4" />
                      ) : (
                        idx + 1
                      )}
                    </div>
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className={`text-xs font-semibold leading-snug ${active ? 'text-emerald-900' : 'text-slate-900'}`}>
                        {item.title}
                      </div>
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500">
                        {itemLive && <span className="font-semibold text-rose-600">Live Now</span>}
                        {itemScheduled && <span className="font-semibold text-amber-700">Scheduled</span>}
                        {item.durationLabel && <span>{item.durationLabel}</span>}
                        {item.teacherName && <span>· {item.teacherName}</span>}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {/* NOTES & DESCRIPTION TAB */}
          {sideTab === 'notes' && (
            <div className="flex-1 overflow-y-auto p-4 space-y-4">
              {lecture.body && (
                <div className="space-y-1.5 pb-4 border-b border-slate-100">
                  <h3 className="text-xs font-bold text-slate-900">About this lecture</h3>
                  <p className="text-xs text-slate-600 leading-relaxed whitespace-pre-line">{lecture.body}</p>
                </div>
              )}

              <div className="space-y-2.5">
                <h3 className="text-xs font-bold text-slate-900">Chapter notes</h3>
                {chapterNotes.length === 0 ? (
                  <p className="text-xs text-slate-500">No written notes attached to this chapter yet.</p>
                ) : (
                  chapterNotes.map(note => {
                    const safeNoteUrl = isSafeHttpUrl(note.url) ? note.url : '';
                    return (
                      <div key={note.id} className="border border-slate-200 rounded-xl p-3.5 space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <span className="text-xs font-semibold text-slate-900">{note.title}</span>
                          {safeNoteUrl && (
                            <a
                              href={safeNoteUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-[11px] font-semibold text-sky-700 hover:underline inline-flex items-center gap-1 shrink-0"
                            >
                              <ExternalLink className="w-3 h-3" />
                              PDF
                            </a>
                          )}
                        </div>
                        {note.body && (
                          <p className="text-xs text-slate-600 leading-relaxed whitespace-pre-line">{note.body}</p>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
};
