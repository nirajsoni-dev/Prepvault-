import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  CourseItem,
  LiveBroadcastPeer,
  LiveBroadcastSession,
  LiveBroadcastSource,
} from '../../types';
import { auth } from '../../firebase/config';
import {
  endNativeLiveSession,
  hostUpdatePeerSignal,
  joinLiveSessionAsViewer,
  leaveLiveSessionPeer,
  RTC_ICE_SERVERS,
  startNativeLiveSession,
  subscribeLatestLiveSession,
  subscribeLivePeers,
  subscribeOwnLivePeer,
  updateNativeLiveSession,
  viewerUpdatePeerSignal,
} from '../../firebase/liveBroadcastService';
import { formatCountdown, formatScheduledDate } from '../../utils/lectureVideo';
import {
  CalendarClock,
  Camera,
  CameraOff,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Circle,
  Download,
  Eraser,
  FlipHorizontal2,
  Highlighter,
  ImageDown,
  Lock,
  Maximize,
  Megaphone,
  Mic,
  MicOff,
  Minimize,
  MonitorUp,
  PenTool,
  PictureInPicture2,
  Play,
  Plus,
  Radio,
  RefreshCw,
  Square,
  Trash2,
  Undo2,
  Users,
  Video,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';

interface NativeLiveStageProps {
  courseId: string;
  lecture: CourseItem;
  isAdmin: boolean;
  canEndLiveClasses?: boolean;
  viewerName: string;
  onStatusChanged?: () => void;
  onWatchReplay?: () => void;
  onToggleFullscreen?: () => void;
  isFullscreen?: boolean;
}

const BOARD_COLORS = [
  { id: 'white', hex: '#F8FAFC', label: 'White' },
  { id: 'amber', hex: '#FCD34D', label: 'Amber' },
  { id: 'sky', hex: '#38BDF8', label: 'Sky' },
  { id: 'emerald', hex: '#34D399', label: 'Emerald' },
  { id: 'rose', hex: '#FB7185', label: 'Rose' },
];

const BOARD_WIDTH = 1280;
const BOARD_HEIGHT = 720;

function formatElapsed(sec: number): string {
  const total = Math.max(0, Math.floor(sec));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  if (h > 0) return `${pad(h)}:${pad(m)}:${pad(s)}`;
  return `${pad(m)}:${pad(s)}`;
}

function parseCandidateList(raw?: string): RTCIceCandidateInit[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function paintBoardBackground(ctx: CanvasRenderingContext2D) {
  ctx.fillStyle = '#0B1220';
  ctx.fillRect(0, 0, BOARD_WIDTH, BOARD_HEIGHT);
  // Subtle classroom dot grid
  ctx.fillStyle = 'rgba(148, 163, 184, 0.14)';
  for (let x = 40; x < BOARD_WIDTH; x += 48) {
    for (let y = 40; y < BOARD_HEIGHT; y += 48) {
      ctx.beginPath();
      ctx.arc(x, y, 1.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

const SOURCE_LABELS: Record<LiveBroadcastSource, string> = {
  camera: 'Live Camera',
  screen: 'Screen Share',
  board: 'Live Blackboard',
};

export const NativeLiveStage: React.FC<NativeLiveStageProps> = ({
  courseId,
  lecture,
  isAdmin,
  canEndLiveClasses = false,
  viewerName,
  onStatusChanged,
  onWatchReplay,
  onToggleFullscreen,
  isFullscreen = false,
}) => {
  // Active Firestore session (observed by both host & viewer)
  const [activeSession, setActiveSession] = useState<LiveBroadcastSession | null>(null);
  const [stageError, setStageError] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  // Host (Teacher) Studio state
  const [sourceMode, setSourceMode] = useState<LiveBroadcastSource>('camera');
  const [micMuted, setMicMuted] = useState(false);
  const [camOff, setCamOff] = useState(false);
  const [recordLocally, setRecordLocally] = useState(false);
  const [isBroadcasting, setIsBroadcasting] = useState(false);
  const [starting, setStarting] = useState(false);
  const [ending, setEnding] = useState(false);
  const [confirmEnd, setConfirmEnd] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [connectedPeersCount, setConnectedPeersCount] = useState(0);
  const [lastRecordingUrl, setLastRecordingUrl] = useState<string | null>(null);
  const [hostSessionId, setHostSessionId] = useState<string | null>(null);

  // Host live studio polish state
  const [mirrorCamera, setMirrorCamera] = useState(true);
  const [micLevel, setMicLevel] = useState(0);
  const [showBannerEditor, setShowBannerEditor] = useState(false);
  const [bannerDraft, setBannerDraft] = useState('');
  const [liveBanner, setLiveBanner] = useState('');
  const audioCtxRef = useRef<AudioContext | null>(null);
  const audioMeterRafRef = useRef<number | null>(null);

  // Blackboard drawing & multi-page state
  const [penColor, setPenColor] = useState('#F8FAFC');
  const [penSize, setPenSize] = useState(4);
  const [boardTool, setBoardTool] = useState<'pen' | 'highlighter' | 'eraser'>('pen');
  const [boardPageIndex, setBoardPageIndex] = useState(0);
  const [boardPageCount, setBoardPageCount] = useState(1);
  const [canUndo, setCanUndo] = useState(false);
  const boardCanvasRef = useRef<HTMLCanvasElement>(null);
  const boardPagesRef = useRef<(ImageData | null)[]>([null]);
  const boardUndoStackRef = useRef<ImageData[]>([]);
  const isDrawingRef = useRef(false);
  const lastPointRef = useRef<{ x: number; y: number } | null>(null);

  // Host media refs
  const hostPreviewVideoRef = useRef<HTMLVideoElement>(null);
  const audioStreamRef = useRef<MediaStream | null>(null);
  const cameraStreamRef = useRef<MediaStream | null>(null);
  const screenStreamRef = useRef<MediaStream | null>(null);
  const boardStreamRef = useRef<MediaStream | null>(null);
  const activeVideoTrackRef = useRef<MediaStreamTrack | null>(null);
  const activeAudioTrackRef = useRef<MediaStreamTrack | null>(null);
  const hostPeersRef = useRef<
    Map<
      string,
      {
        pc: RTCPeerConnection;
        sentCandidates: RTCIceCandidateInit[];
        appliedRemoteCount: number;
        flushTimer: number | null;
      }
    >
  >(new Map());
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);
  const lastViewerCountSentRef = useRef<number>(-1);
  const elapsedTimerRef = useRef<number | null>(null);

  // Viewer (Student) state
  const viewerVideoRef = useRef<HTMLVideoElement>(null);
  const viewerPcRef = useRef<RTCPeerConnection | null>(null);
  const viewerAppliedOfferRef = useRef<string | null>(null);
  const viewerAppliedHostCandRef = useRef<number>(0);
  const viewerSentCandRef = useRef<RTCIceCandidateInit[]>([]);
  const viewerFlushTimerRef = useRef<number | null>(null);
  const [viewerStatus, setViewerStatus] = useState<'idle' | 'connecting' | 'connected' | 'reconnecting' | 'error'>('idle');
  const [needsAudioTap, setNeedsAudioTap] = useState(false);
  const [viewerMuted, setViewerMuted] = useState(false);
  const [viewerVolume, setViewerVolume] = useState(1);
  const [viewerSessionSeed, setViewerSessionSeed] = useState(0);

  // Countdown tick for scheduled waiting room
  useEffect(() => {
    if (isAdmin || activeSession?.isActive || lecture.liveStatus !== 'scheduled' || !lecture.scheduledAt) {
      return;
    }
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [isAdmin, activeSession?.isActive, lecture.liveStatus, lecture.scheduledAt]);

  // Initialize blackboard background
  const ensureBoardReady = useCallback(() => {
    const canvas = boardCanvasRef.current;
    if (!canvas) return null;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    if (canvas.width !== BOARD_WIDTH || canvas.height !== BOARD_HEIGHT) {
      canvas.width = BOARD_WIDTH;
      canvas.height = BOARD_HEIGHT;
      paintBoardBackground(ctx);
    }
    return { canvas, ctx };
  }, []);

  useEffect(() => {
    if (isAdmin && sourceMode === 'board') {
      const canvas = boardCanvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx && canvas.dataset.painted !== '1') {
          canvas.width = BOARD_WIDTH;
          canvas.height = BOARD_HEIGHT;
          paintBoardBackground(ctx);
          canvas.dataset.painted = '1';
        }
      }
    }
  }, [isAdmin, sourceMode]);

  // Subscribe to the latest live session for this lecture
  useEffect(() => {
    if (!auth.currentUser) return;
    const unsub = subscribeLatestLiveSession(
      courseId,
      lecture.id,
      session => {
        setActiveSession(session);
      },
      err => setStageError(err.message)
    );
    return () => unsub();
  }, [courseId, lecture.id]);

  // Helper: Replace video track on all connected host peer connections seamlessly
  const pushTrackToAllPeers = useCallback((kind: 'video' | 'audio', track: MediaStreamTrack | null) => {
    hostPeersRef.current.forEach(({ pc }) => {
      const sender = pc.getSenders().find(s => s.track?.kind === kind);
      if (sender && track) {
        sender.replaceTrack(track).catch(() => {});
      } else if (track && !sender) {
        try {
          pc.addTrack(track);
        } catch {
          // Ignore duplicate track errors
        }
      }
    });
  }, []);

  // Helper: Update local host preview video element
  const attachHostPreview = useCallback((videoTrack: MediaStreamTrack | null) => {
    const el = hostPreviewVideoRef.current;
    if (!el) return;
    if (videoTrack) {
      el.srcObject = new MediaStream([videoTrack]);
      el.play().catch(() => {});
    } else {
      el.srcObject = null;
    }
  }, []);

  // Acquire mic track once
  const ensureAudioTrack = useCallback(async (muted: boolean): Promise<MediaStreamTrack | null> => {
    if (activeAudioTrackRef.current && activeAudioTrackRef.current.readyState === 'live') {
      activeAudioTrackRef.current.enabled = !muted;
      return activeAudioTrackRef.current;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
      audioStreamRef.current = stream;
      const track = stream.getAudioTracks()[0] || null;
      if (track) {
        track.enabled = !muted;
        activeAudioTrackRef.current = track;
      }
      return track;
    } catch {
      return null;
    }
  }, []);

  // Stop audio level meter cleanly
  const stopAudioMeter = useCallback(() => {
    if (audioMeterRafRef.current !== null) {
      window.cancelAnimationFrame(audioMeterRafRef.current);
      audioMeterRafRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    setMicLevel(0);
  }, []);

  // Start lightweight Web Audio RMS level meter for host mic feedback
  const startAudioMeter = useCallback(
    (track: MediaStreamTrack | null) => {
      stopAudioMeter();
      if (!track || typeof window === 'undefined') return;
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      try {
        const ctx = new AudioCtx();
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        const source = ctx.createMediaStreamSource(new MediaStream([track]));
        source.connect(analyser);
        const data = new Uint8Array(analyser.frequencyBinCount);
        audioCtxRef.current = ctx;

        const tick = () => {
          if (!activeAudioTrackRef.current || !activeAudioTrackRef.current.enabled) {
            setMicLevel(0);
          } else {
            analyser.getByteFrequencyData(data);
            let sum = 0;
            for (let i = 0; i < data.length; i += 1) sum += data[i];
            const avg = sum / Math.max(1, data.length);
            setMicLevel(Math.min(1, avg / 95));
          }
          audioMeterRafRef.current = window.requestAnimationFrame(tick);
        };
        audioMeterRafRef.current = window.requestAnimationFrame(tick);
      } catch {
        // Ignore blocked audio context
      }
    },
    [stopAudioMeter]
  );

  // Stop helper streams cleanly
  const stopHostMedia = useCallback(() => {
    stopAudioMeter();
    [audioStreamRef, cameraStreamRef, screenStreamRef, boardStreamRef].forEach(ref => {
      ref.current?.getTracks().forEach(t => {
        try {
          t.stop();
        } catch {
          // Ignore
        }
      });
      ref.current = null;
    });
    activeVideoTrackRef.current = null;
    activeAudioTrackRef.current = null;
    if (hostPreviewVideoRef.current) hostPreviewVideoRef.current.srcObject = null;
  }, [stopAudioMeter]);

  // Close all host peer connections
  const closeAllHostPeers = useCallback(() => {
    hostPeersRef.current.forEach(entry => {
      if (entry.flushTimer) window.clearTimeout(entry.flushTimer);
      try {
        entry.pc.close();
      } catch {
        // Ignore
      }
    });
    hostPeersRef.current.clear();
    setConnectedPeersCount(0);
    lastViewerCountSentRef.current = -1;
  }, []);

  // Activate a specific source ('camera' | 'screen' | 'board')
  const activateHostSource = useCallback(
    async (mode: LiveBroadcastSource): Promise<MediaStreamTrack | null> => {
      setStageError(null);
      if (mode === 'board') {
        const ready = ensureBoardReady();
        if (!ready) {
          // Defer until canvas mounts; return existing or retry
          setSourceMode('board');
          return null;
        }
        const stream = ready.canvas.captureStream(30);
        boardStreamRef.current = stream;
        const vTrack = stream.getVideoTracks()[0] || null;
        activeVideoTrackRef.current = vTrack;
        setSourceMode('board');
        pushTrackToAllPeers('video', vTrack);
        return vTrack;
      }

      if (mode === 'screen') {
        try {
          const stream = await navigator.mediaDevices.getDisplayMedia({
            video: { frameRate: 30 },
            audio: false,
          });
          screenStreamRef.current?.getTracks().forEach(t => t.stop());
          screenStreamRef.current = stream;
          const vTrack = stream.getVideoTracks()[0] || null;
          if (vTrack) {
            vTrack.onended = () => {
              // Automatically switch to live blackboard when user stops screen sharing
              setSourceMode('board');
              setTimeout(() => {
                const canvas = boardCanvasRef.current;
                if (canvas) {
                  if (canvas.dataset.painted !== '1') {
                    canvas.width = BOARD_WIDTH;
                    canvas.height = BOARD_HEIGHT;
                    const ctx = canvas.getContext('2d');
                    if (ctx) paintBoardBackground(ctx);
                    canvas.dataset.painted = '1';
                  }
                  const bStream = canvas.captureStream(30);
                  boardStreamRef.current = bStream;
                  const bt = bStream.getVideoTracks()[0] || null;
                  activeVideoTrackRef.current = bt;
                  pushTrackToAllPeers('video', bt);
                }
              }, 80);
            };
            activeVideoTrackRef.current = vTrack;
            setSourceMode('screen');
            attachHostPreview(vTrack);
            pushTrackToAllPeers('video', vTrack);
          }
          return vTrack;
        } catch {
          setStageError('Screen share was cancelled or blocked. You can use Camera or Live Blackboard.');
          return activeVideoTrackRef.current;
        }
      }

      // Camera mode
      try {
        if (!cameraStreamRef.current || cameraStreamRef.current.getVideoTracks()[0]?.readyState !== 'live') {
          const stream = await navigator.mediaDevices.getUserMedia({
            video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: 'user' },
            audio: false,
          });
          cameraStreamRef.current = stream;
        }
        const vTrack = cameraStreamRef.current.getVideoTracks()[0] || null;
        if (vTrack) {
          vTrack.enabled = !camOff;
          activeVideoTrackRef.current = vTrack;
          setSourceMode('camera');
          attachHostPreview(vTrack);
          pushTrackToAllPeers('video', vTrack);
        }
        return vTrack;
      } catch {
        setStageError('Camera permission unavailable. Switching to Live Blackboard instead.');
        setSourceMode('board');
        return null;
      }
    },
    [attachHostPreview, camOff, ensureBoardReady, pushTrackToAllPeers]
  );

  // Sync camera preview when switching back to camera or screen
  useEffect(() => {
    if (!isAdmin || sourceMode === 'board') return;
    if (activeVideoTrackRef.current && hostPreviewVideoRef.current) {
      attachHostPreview(activeVideoTrackRef.current);
    }
  }, [isAdmin, sourceMode, attachHostPreview]);

  // If board becomes active while broadcasting and canvas just mounted, capture it
  useEffect(() => {
    if (!isAdmin || !isBroadcasting || sourceMode !== 'board') return;
    const canvas = boardCanvasRef.current;
    if (!canvas) return;
    if (canvas.dataset.painted !== '1') {
      canvas.width = BOARD_WIDTH;
      canvas.height = BOARD_HEIGHT;
      const ctx = canvas.getContext('2d');
      if (ctx) paintBoardBackground(ctx);
      canvas.dataset.painted = '1';
    }
    const existing = boardStreamRef.current?.getVideoTracks()[0];
    if (existing && existing.readyState === 'live') {
      if (activeVideoTrackRef.current !== existing) {
        activeVideoTrackRef.current = existing;
        pushTrackToAllPeers('video', existing);
      }
      return;
    }
    const stream = canvas.captureStream(30);
    boardStreamRef.current = stream;
    const vTrack = stream.getVideoTracks()[0] || null;
    if (vTrack) {
      activeVideoTrackRef.current = vTrack;
      pushTrackToAllPeers('video', vTrack);
    }
  }, [isAdmin, isBroadcasting, sourceMode, pushTrackToAllPeers]);

  // Host: Toggle Mic
  const handleToggleMic = () => {
    const next = !micMuted;
    setMicMuted(next);
    if (activeAudioTrackRef.current) activeAudioTrackRef.current.enabled = !next;
    if (hostSessionId) {
      updateNativeLiveSession(courseId, lecture.id, hostSessionId, { micMuted: next });
    }
  };

  // Host: Toggle Cam
  const handleToggleCam = () => {
    const next = !camOff;
    setCamOff(next);
    if (sourceMode === 'camera' && activeVideoTrackRef.current) {
      activeVideoTrackRef.current.enabled = !next;
    }
    if (hostSessionId) {
      updateNativeLiveSession(courseId, lecture.id, hostSessionId, { camOff: next });
    }
  };

  // Host: Switch broadcast source live without dropping viewers
  const handleSwitchSource = async (nextMode: LiveBroadcastSource) => {
    if (nextMode === sourceMode && isBroadcasting) return;
    setSourceMode(nextMode);
    if (isBroadcasting) {
      await activateHostSource(nextMode);
      if (hostSessionId) {
        updateNativeLiveSession(courseId, lecture.id, hostSessionId, { sourceMode: nextMode });
      }
    } else if (nextMode !== 'board') {
      await activateHostSource(nextMode);
    }
  };

  // Host: Start local MediaRecorder if teacher opted in
  const startLocalRecording = (videoTrack: MediaStreamTrack | null, audioTrack: MediaStreamTrack | null) => {
    try {
      const tracks: MediaStreamTrack[] = [];
      if (videoTrack) tracks.push(videoTrack);
      if (audioTrack) tracks.push(audioTrack);
      if (!tracks.length || typeof MediaRecorder === 'undefined') return;
      recordedChunksRef.current = [];
      const stream = new MediaStream(tracks);
      const mime = MediaRecorder.isTypeSupported('video/webm;codecs=vp9,opus')
        ? 'video/webm;codecs=vp9,opus'
        : 'video/webm';
      const recorder = new MediaRecorder(stream, { mimeType: mime });
      recorder.ondataavailable = e => {
        if (e.data && e.data.size > 0) recordedChunksRef.current.push(e.data);
      };
      recorder.onstop = () => {
        if (recordedChunksRef.current.length > 0) {
          const blob = new Blob(recordedChunksRef.current, { type: 'video/webm' });
          const url = URL.createObjectURL(blob);
          setLastRecordingUrl(url);
        }
      };
      recorder.start(2000);
      mediaRecorderRef.current = recorder;
    } catch {
      // Silently ignore unsupported MediaRecorder codecs
    }
  };

  // Host: Start Live Broadcast
  const handleStartBroadcast = async () => {
    if (starting || isBroadcasting) return;
    setStarting(true);
    setStageError(null);
    setLastRecordingUrl(null);
    try {
      const audioTrack = await ensureAudioTrack(micMuted);
      if (audioTrack) startAudioMeter(audioTrack);
      const videoTrack = await activateHostSource(sourceMode);

      const sessionId = await startNativeLiveSession(
        courseId,
        lecture.id,
        lecture.title,
        viewerName || lecture.teacherName || 'Teacher',
        sourceMode,
        micMuted || !audioTrack,
        camOff
      );
      setHostSessionId(sessionId);
      setIsBroadcasting(true);
      setElapsedSec(0);
      if (elapsedTimerRef.current) window.clearInterval(elapsedTimerRef.current);
      elapsedTimerRef.current = window.setInterval(() => {
        setElapsedSec(s => s + 1);
      }, 1000);

      if (recordLocally) {
        startLocalRecording(videoTrack, audioTrack);
      }
      if (liveBanner.trim()) {
        updateNativeLiveSession(courseId, lecture.id, sessionId, { announcement: liveBanner.trim() });
      }
      onStatusChanged?.();
    } catch (err) {
      setStageError(err instanceof Error ? err.message : 'Could not start live broadcast.');
    } finally {
      setStarting(false);
    }
  };

  // Host: End Live Broadcast
  const handleEndBroadcast = async () => {
    if (!canEndLiveClasses) {
      setStageError('Only Admin or roles with "End live classes" permission can close this class.');
      return;
    }
    if (ending) return;
    setEnding(true);
    setConfirmEnd(false);
    try {
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
      mediaRecorderRef.current = null;
      if (elapsedTimerRef.current) {
        window.clearInterval(elapsedTimerRef.current);
        elapsedTimerRef.current = null;
      }
      closeAllHostPeers();
      stopHostMedia();
      const sid = hostSessionId || activeSession?.id || null;
      await endNativeLiveSession(courseId, lecture.id, sid, lecture.title);
      setIsBroadcasting(false);
      setHostSessionId(null);
      onStatusChanged?.();
    } catch (err) {
      setStageError(err instanceof Error ? err.message : 'Failed to end broadcast cleanly.');
    } finally {
      setEnding(false);
    }
  };

  // Host: Cleanup on unmount
  useEffect(() => {
    return () => {
      if (elapsedTimerRef.current) window.clearInterval(elapsedTimerRef.current);
      closeAllHostPeers();
      stopHostMedia();
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        try {
          mediaRecorderRef.current.stop();
        } catch {
          // Ignore
        }
      }
    };
  }, [closeAllHostPeers, stopHostMedia]);

  // Host: Subscribe to joining viewers & manage WebRTC offers/ICE
  useEffect(() => {
    if (!isAdmin || !isBroadcasting || !hostSessionId) return;

    const syncCount = () => {
      let connected = 0;
      hostPeersRef.current.forEach(({ pc }) => {
        if (pc.connectionState === 'connected' || pc.connectionState === 'connecting') {
          connected += 1;
        }
      });
      setConnectedPeersCount(connected);
      if (connected !== lastViewerCountSentRef.current) {
        lastViewerCountSentRef.current = connected;
        updateNativeLiveSession(courseId, lecture.id, hostSessionId, { viewerCount: connected });
      }
    };

    const handlePeer = async (peer: LiveBroadcastPeer) => {
      let entry = hostPeersRef.current.get(peer.viewerUid);

      if (peer.status === 'joining' && !entry) {
        const pc = new RTCPeerConnection(RTC_ICE_SERVERS);
        entry = { pc, sentCandidates: [], appliedRemoteCount: 0, flushTimer: null };
        hostPeersRef.current.set(peer.viewerUid, entry);

        // Attach current broadcast media tracks
        if (activeVideoTrackRef.current && activeVideoTrackRef.current.readyState === 'live') {
          pc.addTrack(activeVideoTrackRef.current);
        }
        if (activeAudioTrackRef.current && activeAudioTrackRef.current.readyState === 'live') {
          pc.addTrack(activeAudioTrackRef.current);
        }

        const currentEntry = entry;
        const scheduleHostCandFlush = () => {
          if (currentEntry.flushTimer) window.clearTimeout(currentEntry.flushTimer);
          currentEntry.flushTimer = window.setTimeout(() => {
            hostUpdatePeerSignal(courseId, lecture.id, hostSessionId, peer.viewerUid, {
              hostCandidatesJson: JSON.stringify(currentEntry.sentCandidates.slice(-36)),
            });
          }, 350);
        };

        pc.onicecandidate = e => {
          if (e.candidate) {
            currentEntry.sentCandidates.push(e.candidate.toJSON());
            scheduleHostCandFlush();
          }
        };

        pc.onconnectionstatechange = () => {
          if (
            pc.connectionState === 'failed' ||
            pc.connectionState === 'closed' ||
            pc.connectionState === 'disconnected'
          ) {
            if (pc.connectionState !== 'disconnected') {
              hostPeersRef.current.delete(peer.viewerUid);
            }
          }
          syncCount();
        };

        try {
          const offer = await pc.createOffer({
            offerToReceiveAudio: false,
            offerToReceiveVideo: false,
          });
          await pc.setLocalDescription(offer);
          await hostUpdatePeerSignal(courseId, lecture.id, hostSessionId, peer.viewerUid, {
            offerSdp: JSON.stringify(offer),
            status: 'offered',
          });
          syncCount();
        } catch (err) {
          console.debug('Host offer creation failed:', err);
        }
        return;
      }

      if (!entry) return;

      // Apply viewer answer SDP once
      if (
        (peer.status === 'answered' || peer.status === 'connected') &&
        peer.answerSdp &&
        !entry.pc.remoteDescription
      ) {
        try {
          const ans = JSON.parse(peer.answerSdp) as RTCSessionDescriptionInit;
          await entry.pc.setRemoteDescription(new RTCSessionDescription(ans));
        } catch (err) {
          console.debug('Host setRemoteDescription failed:', err);
        }
      }

      // Apply any newly received viewer ICE candidates
      if (peer.viewerCandidatesJson && entry.pc.remoteDescription) {
        const list = parseCandidateList(peer.viewerCandidatesJson);
        for (let i = entry.appliedRemoteCount; i < list.length; i += 1) {
          try {
            await entry.pc.addIceCandidate(new RTCIceCandidate(list[i]));
          } catch {
            // Ignore stale candidates
          }
        }
        entry.appliedRemoteCount = list.length;
      }
    };

    const unsub = subscribeLivePeers(courseId, lecture.id, hostSessionId, peers => {
      const aliveIds = new Set(peers.map(p => p.viewerUid));
      // Close peers that left
      hostPeersRef.current.forEach((entry, uid) => {
        if (!aliveIds.has(uid)) {
          if (entry.flushTimer) window.clearTimeout(entry.flushTimer);
          try {
            entry.pc.close();
          } catch {
            // Ignore
          }
          hostPeersRef.current.delete(uid);
        }
      });
      peers.forEach(p => {
        handlePeer(p);
      });
      syncCount();
    });

    return () => {
      unsub();
    };
  }, [isAdmin, isBroadcasting, hostSessionId, courseId, lecture.id]);

  // =========================================================================
  // VIEWER (STUDENT) WEBRTC RECEIVER
  // =========================================================================
  const sessionIdForViewer = !isAdmin && activeSession?.isActive ? activeSession.id : null;

  useEffect(() => {
    if (isAdmin || !sessionIdForViewer) {
      if (viewerPcRef.current) {
        try {
          viewerPcRef.current.close();
        } catch {
          // Ignore
        }
        viewerPcRef.current = null;
      }
      setViewerStatus('idle');
      return;
    }

    const uid = auth.currentUser?.uid;
    if (!uid) return;

    let cancelled = false;
    viewerAppliedOfferRef.current = null;
    viewerAppliedHostCandRef.current = 0;
    viewerSentCandRef.current = [];
    setViewerStatus('connecting');
    setNeedsAudioTap(false);

    const pc = new RTCPeerConnection(RTC_ICE_SERVERS);
    viewerPcRef.current = pc;

    const remoteStream = new MediaStream();
    pc.ontrack = e => {
      e.streams[0]?.getTracks().forEach(t => remoteStream.addTrack(t));
      if (!e.streams[0] && e.track) remoteStream.addTrack(e.track);
      const vid = viewerVideoRef.current;
      if (vid) {
        vid.srcObject = remoteStream;
        vid
          .play()
          .then(() => {
            setNeedsAudioTap(false);
          })
          .catch(() => {
            // Browser blocked unmuted autoplay — allow instant tap-to-unmute
            vid.muted = true;
            setViewerMuted(true);
            setNeedsAudioTap(true);
            vid.play().catch(() => {});
          });
      }
      setViewerStatus('connected');
    };

    const flushViewerCands = () => {
      if (viewerFlushTimerRef.current) window.clearTimeout(viewerFlushTimerRef.current);
      viewerFlushTimerRef.current = window.setTimeout(() => {
        if (!cancelled) {
          viewerUpdatePeerSignal(courseId, lecture.id, sessionIdForViewer, uid, {
            viewerCandidatesJson: JSON.stringify(viewerSentCandRef.current.slice(-36)),
          });
        }
      }, 350);
    };

    pc.onicecandidate = e => {
      if (e.candidate) {
        viewerSentCandRef.current.push(e.candidate.toJSON());
        flushViewerCands();
      }
    };

    pc.onconnectionstatechange = () => {
      if (cancelled) return;
      if (pc.connectionState === 'connected') {
        setViewerStatus('connected');
      } else if (pc.connectionState === 'failed') {
        setViewerStatus('error');
      } else if (pc.connectionState === 'disconnected') {
        setViewerStatus('reconnecting');
      }
    };

    let unsubPeer: (() => void) | null = null;

    joinLiveSessionAsViewer(courseId, lecture.id, sessionIdForViewer, viewerName || 'Student')
      .then(() => {
        if (cancelled) return;
        unsubPeer = subscribeOwnLivePeer(
          courseId,
          lecture.id,
          sessionIdForViewer,
          uid,
          async peer => {
            if (cancelled || !peer) return;
            // Apply host Offer SDP
            if (peer.offerSdp && viewerAppliedOfferRef.current !== peer.offerSdp) {
              viewerAppliedOfferRef.current = peer.offerSdp;
              try {
                const offer = JSON.parse(peer.offerSdp) as RTCSessionDescriptionInit;
                await pc.setRemoteDescription(new RTCSessionDescription(offer));
                const answer = await pc.createAnswer();
                await pc.setLocalDescription(answer);
                await viewerUpdatePeerSignal(courseId, lecture.id, sessionIdForViewer, uid, {
                  answerSdp: JSON.stringify(answer),
                  status: 'answered',
                });
              } catch (err) {
                console.debug('Viewer SDP handshake failed:', err);
                setViewerStatus('error');
              }
            }
            // Apply host ICE candidates
            if (peer.hostCandidatesJson && pc.remoteDescription) {
              const list = parseCandidateList(peer.hostCandidatesJson);
              for (let i = viewerAppliedHostCandRef.current; i < list.length; i += 1) {
                try {
                  await pc.addIceCandidate(new RTCIceCandidate(list[i]));
                } catch {
                  // Ignore stale candidate
                }
              }
              viewerAppliedHostCandRef.current = list.length;
            }
          }
        );
      })
      .catch(err => {
        if (!cancelled) {
          setStageError(err instanceof Error ? err.message : 'Unable to connect to broadcast.');
          setViewerStatus('error');
        }
      });

    return () => {
      cancelled = true;
      unsubPeer?.();
      if (viewerFlushTimerRef.current) window.clearTimeout(viewerFlushTimerRef.current);
      try {
        pc.close();
      } catch {
        // Ignore
      }
      viewerPcRef.current = null;
      leaveLiveSessionPeer(courseId, lecture.id, sessionIdForViewer, uid);
    };
  }, [isAdmin, sessionIdForViewer, courseId, lecture.id, viewerName, viewerSessionSeed]);

  // =========================================================================
  // BLACKBOARD DRAWING HANDLERS
  // =========================================================================
  const getBoardPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = boardCanvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return null;
    return {
      x: ((e.clientX - rect.left) / rect.width) * BOARD_WIDTH,
      y: ((e.clientY - rect.top) / rect.height) * BOARD_HEIGHT,
    };
  };

  const saveCurrentBoardPage = () => {
    const ctx = boardCanvasRef.current?.getContext('2d');
    if (!ctx) return;
    try {
      boardPagesRef.current[boardPageIndex] = ctx.getImageData(0, 0, BOARD_WIDTH, BOARD_HEIGHT);
    } catch {
      // Ignore canvas read failure
    }
  };

  const restoreBoardPage = (targetIdx: number) => {
    const ctx = boardCanvasRef.current?.getContext('2d');
    if (!ctx) return;
    const saved = boardPagesRef.current[targetIdx];
    if (saved) {
      ctx.putImageData(saved, 0, 0);
    } else {
      paintBoardBackground(ctx);
    }
    boardUndoStackRef.current = [];
    setCanUndo(false);
  };

  const handleSwitchBoardPage = (nextIdx: number) => {
    if (nextIdx < 0 || nextIdx >= boardPagesRef.current.length || nextIdx === boardPageIndex) return;
    saveCurrentBoardPage();
    setBoardPageIndex(nextIdx);
    restoreBoardPage(nextIdx);
  };

  const handleAddBoardPage = () => {
    saveCurrentBoardPage();
    if (boardPagesRef.current.length >= 20) return;
    boardPagesRef.current.push(null);
    const nextIdx = boardPagesRef.current.length - 1;
    setBoardPageCount(boardPagesRef.current.length);
    setBoardPageIndex(nextIdx);
    restoreBoardPage(nextIdx);
  };

  const handleUndoBoard = () => {
    const ctx = boardCanvasRef.current?.getContext('2d');
    if (!ctx || boardUndoStackRef.current.length === 0) return;
    const prev = boardUndoStackRef.current.pop();
    if (prev) ctx.putImageData(prev, 0, 0);
    setCanUndo(boardUndoStackRef.current.length > 0);
  };

  const handleDownloadBoardPng = () => {
    const canvas = boardCanvasRef.current;
    if (!canvas) return;
    try {
      const link = document.createElement('a');
      link.download = `${lecture.title.replace(/[^a-zA-Z0-9_-]/g, '_')}_board_p${boardPageIndex + 1}.png`;
      link.href = canvas.toDataURL('image/png');
      link.click();
    } catch {
      // Ignore export error
    }
  };

  const handlePublishBanner = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = bannerDraft.trim().slice(0, 240);
    setLiveBanner(text);
    setShowBannerEditor(false);
    if (hostSessionId) {
      await updateNativeLiveSession(courseId, lecture.id, hostSessionId, { announcement: text });
    }
  };

  const handleClearBanner = async () => {
    setLiveBanner('');
    setBannerDraft('');
    setShowBannerEditor(false);
    if (hostSessionId) {
      await updateNativeLiveSession(courseId, lecture.id, hostSessionId, { announcement: '' });
    }
  };

  const handleBoardDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const pt = getBoardPoint(e);
    const canvas = boardCanvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!pt || !canvas || !ctx) return;
    try {
      const snap = ctx.getImageData(0, 0, BOARD_WIDTH, BOARD_HEIGHT);
      boardUndoStackRef.current.push(snap);
      if (boardUndoStackRef.current.length > 15) boardUndoStackRef.current.shift();
      setCanUndo(true);
    } catch {
      // Ignore snapshot failure
    }
    canvas.setPointerCapture(e.pointerId);
    isDrawingRef.current = true;
    lastPointRef.current = pt;
  };

  const handleBoardMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current || !lastPointRef.current) return;
    const pt = getBoardPoint(e);
    const ctx = boardCanvasRef.current?.getContext('2d');
    if (!pt || !ctx) return;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    if (boardTool === 'eraser') {
      ctx.globalAlpha = 1;
      ctx.strokeStyle = '#0B1220';
      ctx.lineWidth = penSize * 7;
    } else if (boardTool === 'highlighter') {
      ctx.globalAlpha = 0.28;
      ctx.strokeStyle = penColor;
      ctx.lineWidth = penSize * 6;
    } else {
      ctx.globalAlpha = 1;
      ctx.strokeStyle = penColor;
      ctx.lineWidth = penSize;
    }
    ctx.beginPath();
    ctx.moveTo(lastPointRef.current.x, lastPointRef.current.y);
    ctx.lineTo(pt.x, pt.y);
    ctx.stroke();
    ctx.restore();
    lastPointRef.current = pt;
  };

  const handleBoardUp = () => {
    if (isDrawingRef.current) {
      saveCurrentBoardPage();
    }
    isDrawingRef.current = false;
    lastPointRef.current = null;
  };

  const handleClearBoard = () => {
    const ctx = boardCanvasRef.current?.getContext('2d');
    if (!ctx) return;
    try {
      boardUndoStackRef.current.push(ctx.getImageData(0, 0, BOARD_WIDTH, BOARD_HEIGHT));
      setCanUndo(true);
    } catch {
      // Ignore
    }
    paintBoardBackground(ctx);
    saveCurrentBoardPage();
  };

  // Viewer media controls
  const handleEnableAudio = () => {
    const vid = viewerVideoRef.current;
    if (!vid) return;
    vid.muted = false;
    vid.volume = viewerVolume || 1;
    setViewerMuted(false);
    setNeedsAudioTap(false);
    vid.play().catch(() => {});
  };

  const handleToggleViewerMute = () => {
    const vid = viewerVideoRef.current;
    if (!vid) return;
    const next = !viewerMuted;
    vid.muted = next;
    setViewerMuted(next);
    if (!next) setNeedsAudioTap(false);
  };

  const handleToggleViewerPiP = async () => {
    const vid = viewerVideoRef.current;
    if (!vid || !document.pictureInPictureEnabled) return;
    try {
      if (document.pictureInPictureElement) {
        await document.exitPictureInPicture();
      } else {
        await vid.requestPictureInPicture();
      }
    } catch {
      // Ignore unsupported PiP
    }
  };

  // =========================================================================
  // RENDER: TEACHER / ADMIN IN-APP BROADCAST STUDIO
  // =========================================================================
  if (isAdmin) {
    return (
      <div className="relative w-full h-full bg-[#0B1220] flex flex-col overflow-hidden select-none">
        {/* Stage Surface */}
        <div className="relative flex-1 min-h-0 flex items-center justify-center bg-[#0B1220]">
          {sourceMode === 'board' ? (
            <canvas
              ref={boardCanvasRef}
              onPointerDown={handleBoardDown}
              onPointerMove={handleBoardMove}
              onPointerUp={handleBoardUp}
              onPointerLeave={handleBoardUp}
              className="w-full h-full object-contain touch-none cursor-crosshair"
            />
          ) : (
            <video
              ref={hostPreviewVideoRef}
              muted
              autoPlay
              playsInline
              className={`w-full h-full object-contain ${sourceMode === 'camera' && camOff ? 'opacity-10' : ''} ${sourceMode === 'camera' && mirrorCamera ? '-scale-x-100' : ''}`}
            />
          )}

          {/* Camera Off Placeholder */}
          {sourceMode === 'camera' && camOff && (
            <div className="absolute inset-0 flex flex-col items-center justify-center text-center gap-2 pointer-events-none">
              <div className="w-16 h-16 rounded-full bg-white/10 text-slate-300 flex items-center justify-center">
                <CameraOff className="w-7 h-7" />
              </div>
              <p className="text-sm font-semibold text-white">Camera is turned off</p>
              <p className="text-xs text-slate-400">Your audio is {micMuted ? 'muted' : 'active'}. Turn camera on or switch to Live Board.</p>
            </div>
          )}

          {/* Pre-Live Green Room Overlay Prompt (when camera/screen hasn't started yet) */}
          {!isBroadcasting && sourceMode !== 'board' && !activeVideoTrackRef.current && (
            <div className="absolute inset-0 bg-gradient-to-br from-[#0F172A]/95 via-[#111C33]/95 to-[#0B1220] flex flex-col items-center justify-center text-center px-6 py-6 space-y-4">
              <div className="w-14 h-14 rounded-2xl bg-rose-500/15 border border-rose-500/30 text-rose-400 flex items-center justify-center">
                <Radio className="w-7 h-7" />
              </div>
              <div className="space-y-1 max-w-md">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-rose-300">
                  Own Live Broadcast Studio
                </p>
                <h2 className="text-lg sm:text-xl font-bold text-white leading-snug">
                  {lecture.title}
                </h2>
                <p className="text-xs text-slate-400">
                  Broadcast directly to students inside the app using your Camera, Screen Share, or Live Blackboard — no external meeting app needed.
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2">
                {(['camera', 'screen', 'board'] as LiveBroadcastSource[]).map(m => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => handleSwitchSource(m)}
                    className={`h-9 px-3.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 border transition-colors cursor-pointer ${
                      sourceMode === m
                        ? 'bg-white text-slate-900 border-white'
                        : 'bg-white/10 text-slate-200 border-white/15 hover:bg-white/20'
                    }`}
                  >
                    {m === 'camera' ? (
                      <Camera className="w-3.5 h-3.5" />
                    ) : m === 'screen' ? (
                      <MonitorUp className="w-3.5 h-3.5" />
                    ) : (
                      <PenTool className="w-3.5 h-3.5" />
                    )}
                    <span>{SOURCE_LABELS[m]}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Top-Left Live HUD */}
          <div className="absolute top-3 left-3 flex flex-wrap items-center gap-2 z-10">
            {isBroadcasting ? (
              <span className="h-7 px-2.5 rounded-lg bg-rose-600 text-white text-[11px] font-bold inline-flex items-center gap-1.5 shadow-sm">
                <span className="w-2 h-2 rounded-full bg-white animate-pulse" />
                LIVE
              </span>
            ) : (
              <span className="h-7 px-2.5 rounded-lg bg-black/60 border border-white/15 text-slate-200 text-[11px] font-semibold inline-flex items-center gap-1.5 backdrop-blur-sm">
                <Circle className="w-2 h-2 fill-amber-400 text-amber-400" />
                Studio Preview
              </span>
            )}
            {isBroadcasting && (
              <>
                <span className="h-7 px-2.5 rounded-lg bg-black/60 border border-white/15 text-white text-[11px] font-mono tabular-nums inline-flex items-center gap-1.5 backdrop-blur-sm">
                  {formatElapsed(elapsedSec)}
                </span>
                <span className="h-7 px-2.5 rounded-lg bg-black/60 border border-white/15 text-white text-[11px] font-mono tabular-nums inline-flex items-center gap-1.5 backdrop-blur-sm">
                  <Users className="w-3 h-3 text-emerald-400" />
                  {connectedPeersCount} watching
                </span>
                {recordLocally && mediaRecorderRef.current && (
                  <span className="h-7 px-2.5 rounded-lg bg-black/60 border border-rose-500/40 text-rose-300 text-[11px] font-semibold inline-flex items-center gap-1.5 backdrop-blur-sm">
                    <span className="w-1.5 h-1.5 rounded-full bg-rose-400 animate-pulse" />
                    REC
                  </span>
                )}
              </>
            )}
          </div>

          {/* Live Announcement Ticker Preview (Host View) */}
          {liveBanner && (
            <div className="absolute bottom-3 left-3 right-3 z-10 px-3 py-1.5 rounded-xl bg-amber-500/95 text-slate-950 text-xs font-semibold flex items-center justify-between gap-2 shadow-lg">
              <span className="inline-flex items-center gap-1.5 min-w-0">
                <Megaphone className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">{liveBanner}</span>
              </span>
              <button
                type="button"
                onClick={handleClearBanner}
                className="p-0.5 rounded hover:bg-black/10 cursor-pointer shrink-0"
                title="Clear ticker banner"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Banner Editor Popover */}
          {showBannerEditor && (
            <form
              onSubmit={handlePublishBanner}
              className="absolute bottom-14 left-3 right-3 sm:left-auto sm:w-96 z-30 p-3 rounded-xl bg-[#0F172A]/95 border border-white/20 backdrop-blur-md space-y-2 shadow-xl"
            >
              <div className="flex items-center justify-between text-xs font-semibold text-white">
                <span>Live Ticker Announcement</span>
                <button type="button" onClick={() => setShowBannerEditor(false)} className="text-slate-400 hover:text-white cursor-pointer">
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <input
                type="text"
                maxLength={240}
                value={bannerDraft}
                onChange={e => setBannerDraft(e.target.value)}
                placeholder="e.g. DPP #04 PDF uploaded in Resources tab!"
                className="w-full h-9 px-3 rounded-lg bg-white/10 border border-white/15 text-xs text-white placeholder:text-slate-400 focus:outline-none focus:border-amber-400"
              />
              <div className="flex items-center justify-end gap-2">
                {liveBanner && (
                  <button
                    type="button"
                    onClick={handleClearBanner}
                    className="h-8 px-2.5 rounded-lg bg-white/10 text-slate-200 text-[11px] font-semibold cursor-pointer"
                  >
                    Clear
                  </button>
                )}
                <button
                  type="submit"
                  className="h-8 px-3 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-[11px] font-bold cursor-pointer"
                >
                  Show to Students
                </button>
              </div>
            </form>
          )}

          {/* Blackboard Drawing Palette (floating top-right when on Board) */}
          {sourceMode === 'board' && (
            <div className="absolute top-3 right-3 z-10 flex flex-wrap items-center justify-end gap-1 px-2 py-1.5 rounded-xl bg-black/80 border border-white/15 backdrop-blur-md max-w-[calc(100%-24px)]">
              {BOARD_COLORS.map(c => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => {
                    if (boardTool === 'eraser') setBoardTool('pen');
                    setPenColor(c.hex);
                  }}
                  title={c.label}
                  className={`w-4 h-4 rounded-full cursor-pointer border-2 transition-transform ${
                    boardTool !== 'eraser' && penColor === c.hex ? 'border-white scale-110' : 'border-transparent'
                  }`}
                  style={{ backgroundColor: c.hex }}
                />
              ))}
              <div className="w-px h-4 bg-white/20 mx-0.5" />
              <button
                type="button"
                onClick={() => setBoardTool('pen')}
                title="Pen"
                className={`p-1 rounded-lg cursor-pointer ${
                  boardTool === 'pen' ? 'bg-emerald-500 text-slate-950' : 'text-slate-200 hover:bg-white/15'
                }`}
              >
                <PenTool className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setBoardTool('highlighter')}
                title="Highlighter"
                className={`p-1 rounded-lg cursor-pointer ${
                  boardTool === 'highlighter' ? 'bg-amber-400 text-slate-950' : 'text-slate-200 hover:bg-white/15'
                }`}
              >
                <Highlighter className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setPenSize(s => (s === 4 ? 8 : s === 8 ? 2 : 4))}
                title="Cycle stroke width"
                className="h-6 px-1.5 rounded text-[10px] font-mono font-bold text-slate-200 hover:bg-white/15 cursor-pointer"
              >
                {penSize}px
              </button>
              <button
                type="button"
                onClick={() => setBoardTool(t => (t === 'eraser' ? 'pen' : 'eraser'))}
                title="Eraser"
                className={`p-1 rounded-lg cursor-pointer ${
                  boardTool === 'eraser' ? 'bg-rose-400 text-slate-950' : 'text-slate-200 hover:bg-white/15'
                }`}
              >
                <Eraser className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                disabled={!canUndo}
                onClick={handleUndoBoard}
                title="Undo last stroke"
                className="p-1 rounded-lg text-slate-200 hover:bg-white/15 disabled:opacity-35 cursor-pointer"
              >
                <Undo2 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={handleDownloadBoardPng}
                title="Save board page as PNG"
                className="p-1 rounded-lg text-slate-200 hover:bg-white/15 cursor-pointer"
              >
                <ImageDown className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={handleClearBoard}
                title="Clear current page"
                className="p-1 rounded-lg text-slate-200 hover:bg-rose-600/80 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
              <div className="w-px h-4 bg-white/20 mx-0.5" />
              <button
                type="button"
                disabled={boardPageIndex === 0}
                onClick={() => handleSwitchBoardPage(boardPageIndex - 1)}
                title="Previous board page"
                className="p-0.5 rounded text-slate-200 hover:bg-white/15 disabled:opacity-30 cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <span className="text-[10px] font-mono text-slate-200 px-0.5 tabular-nums">
                {boardPageIndex + 1}/{boardPageCount}
              </span>
              <button
                type="button"
                disabled={boardPageIndex >= boardPageCount - 1}
                onClick={() => handleSwitchBoardPage(boardPageIndex + 1)}
                title="Next board page"
                className="p-0.5 rounded text-slate-200 hover:bg-white/15 disabled:opacity-30 cursor-pointer"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                disabled={boardPageCount >= 20}
                onClick={handleAddBoardPage}
                title="Add new board page"
                className="p-1 rounded-lg text-emerald-300 hover:bg-emerald-500/20 disabled:opacity-30 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Error Banner */}
          {stageError && (
            <div className="absolute bottom-20 left-1/2 -translate-x-1/2 max-w-[90%] px-3.5 py-2 rounded-xl bg-rose-950/90 border border-rose-500/40 text-rose-100 text-xs z-20">
              {stageError}
            </div>
          )}

          {/* Download Local Recording Chip after class ends */}
          {!isBroadcasting && lastRecordingUrl && (
            <a
              href={lastRecordingUrl}
              download={`${lecture.title.replace(/[^a-zA-Z0-9_-]/g, '_')}_recording.webm`}
              className="absolute bottom-20 left-1/2 -translate-x-1/2 h-9 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold inline-flex items-center gap-2 shadow-lg z-20"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download Class Recording (.webm)</span>
            </a>
          )}
        </div>

        {/* Bottom Studio Control Dock */}
        <div className="px-3 sm:px-4 py-2.5 bg-[#0F172A] border-t border-white/10 flex flex-wrap items-center justify-between gap-2 shrink-0">
          {/* Source Switchers */}
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={handleToggleMic}
              className={`h-9 px-2 rounded-lg flex items-center gap-1.5 cursor-pointer transition-colors ${
                micMuted ? 'bg-rose-600/25 text-rose-300 border border-rose-500/40' : 'bg-white/10 text-white hover:bg-white/20'
              }`}
              title={micMuted ? 'Unmute microphone' : 'Mute microphone'}
            >
              {micMuted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
              {!micMuted && isBroadcasting && (
                <span className="w-1.5 h-5 rounded-full bg-white/15 overflow-hidden flex items-end">
                  <span
                    className="w-full rounded-full bg-emerald-400 transition-all duration-75"
                    style={{ height: `${Math.max(12, Math.round(micLevel * 100))}%` }}
                  />
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={handleToggleCam}
              disabled={sourceMode !== 'camera'}
              className={`h-9 w-9 rounded-lg flex items-center justify-center cursor-pointer transition-colors disabled:opacity-35 ${
                camOff ? 'bg-rose-600/25 text-rose-300 border border-rose-500/40' : 'bg-white/10 text-white hover:bg-white/20'
              }`}
              title={camOff ? 'Turn camera on' : 'Turn camera off'}
            >
              {camOff ? <CameraOff className="w-4 h-4" /> : <Camera className="w-4 h-4" />}
            </button>
            {sourceMode === 'camera' && (
              <button
                type="button"
                onClick={() => setMirrorCamera(m => !m)}
                className={`h-9 w-9 rounded-lg hidden sm:flex items-center justify-center cursor-pointer transition-colors ${
                  mirrorCamera ? 'bg-white/15 text-emerald-300' : 'bg-white/10 text-slate-300 hover:bg-white/20'
                }`}
                title="Mirror camera preview"
              >
                <FlipHorizontal2 className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setBannerDraft(liveBanner);
                setShowBannerEditor(s => !s);
              }}
              className={`h-9 w-9 rounded-lg flex items-center justify-center cursor-pointer transition-colors ${
                liveBanner ? 'bg-amber-400 text-slate-950' : 'bg-white/10 text-slate-200 hover:bg-white/20'
              }`}
              title="Pin live announcement ticker"
            >
              <Megaphone className="w-4 h-4" />
            </button>

            <div className="w-px h-5 bg-white/15 mx-1" />

            <button
              type="button"
              onClick={() => handleSwitchSource('camera')}
              className={`h-9 px-2.5 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                sourceMode === 'camera' ? 'bg-emerald-600 text-white' : 'bg-white/10 text-slate-300 hover:bg-white/20'
              }`}
            >
              <Video className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Camera</span>
            </button>
            <button
              type="button"
              onClick={() => handleSwitchSource('screen')}
              className={`h-9 px-2.5 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                sourceMode === 'screen' ? 'bg-emerald-600 text-white' : 'bg-white/10 text-slate-300 hover:bg-white/20'
              }`}
            >
              <MonitorUp className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Screen</span>
            </button>
            <button
              type="button"
              onClick={() => handleSwitchSource('board')}
              className={`h-9 px-2.5 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                sourceMode === 'board' ? 'bg-emerald-600 text-white' : 'bg-white/10 text-slate-300 hover:bg-white/20'
              }`}
            >
              <PenTool className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Board</span>
            </button>
          </div>

          {/* Right: Record Toggle + Go Live / End Live */}
          <div className="flex items-center gap-2">
            {!isBroadcasting && (
              <label className="hidden sm:inline-flex items-center gap-1.5 text-[11px] text-slate-300 cursor-pointer mr-1">
                <input
                  type="checkbox"
                  checked={recordLocally}
                  onChange={e => setRecordLocally(e.target.checked)}
                  className="rounded accent-rose-500"
                />
                <span>Record locally</span>
              </label>
            )}

            {!isBroadcasting ? (
              <button
                type="button"
                disabled={starting}
                onClick={handleStartBroadcast}
                className="h-9 px-4 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                <Radio className="w-3.5 h-3.5" />
                <span>{starting ? 'Starting...' : 'Go Live Now'}</span>
              </button>
            ) : !canEndLiveClasses ? (
              <span
                className="h-9 px-3 rounded-xl bg-white/10 text-slate-300 text-[11px] font-medium inline-flex items-center gap-1.5"
                title="Only Admin or roles with End Live permission can close this class"
              >
                <Lock className="w-3 h-3" />
                <span>Admin only to end</span>
              </span>
            ) : !confirmEnd ? (
              <button
                type="button"
                onClick={() => setConfirmEnd(true)}
                className="h-9 px-4 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Square className="w-3 h-3 fill-current" />
                <span>End Live</span>
              </button>
            ) : (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setConfirmEnd(false)}
                  className="h-9 px-3 rounded-lg bg-white/10 text-slate-200 text-xs font-semibold cursor-pointer"
                >
                  Keep Live
                </button>
                <button
                  type="button"
                  disabled={ending}
                  onClick={handleEndBroadcast}
                  className="h-9 px-3.5 rounded-lg bg-rose-600 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                >
                  {ending ? 'Ending...' : 'Confirm End'}
                </button>
              </div>
            )}

            {onToggleFullscreen && (
              <button
                type="button"
                onClick={onToggleFullscreen}
                className="h-9 w-9 rounded-lg bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer"
                aria-label="Toggle fullscreen"
              >
                {isFullscreen ? <Minimize className="w-4 h-4" /> : <Maximize className="w-4 h-4" />}
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // RENDER: STUDENT / VIEWER BROADCAST PLAYER (Strictly One-Way, No Meeting UI)
  // =========================================================================
  const isLiveSessionActive = Boolean(activeSession?.isActive);
  const countdownText = formatCountdown(lecture.scheduledAt, nowMs);

  if (!isLiveSessionActive) {
    if (lecture.liveStatus === 'ended') {
      return (
        <div className="w-full h-full bg-gradient-to-br from-[#0F172A] to-[#0B0F17] flex flex-col items-center justify-center text-center px-6 py-8 space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-white/10 text-slate-300 flex items-center justify-center">
            <CheckCircle2 className="w-6 h-6" />
          </div>
          <h2 className="text-lg font-bold text-white">This live class has ended</h2>
          <p className="text-xs text-slate-400 max-w-sm">
            {lecture.recordingUrl
              ? 'The recorded replay is available below.'
              : 'Your teacher will upload the replay soon. You can review live chat doubts, polls, and chapter notes in the panel.'}
          </p>
          {lecture.recordingUrl && onWatchReplay && (
            <button
              type="button"
              onClick={onWatchReplay}
              className="mt-1 px-5 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-semibold inline-flex items-center gap-2 cursor-pointer"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>Watch Replay</span>
            </button>
          )}
        </div>
      );
    }

    return (
      <div className="w-full h-full bg-gradient-to-br from-[#0F172A] via-[#131C31] to-[#0B0F17] flex flex-col items-center justify-center text-center px-6 py-8 space-y-4">
        <div className="w-14 h-14 rounded-2xl bg-amber-500/15 border border-amber-400/30 text-amber-300 flex items-center justify-center">
          <CalendarClock className="w-7 h-7" />
        </div>
        <div className="space-y-1.5 max-w-md">
          <p className="text-xs font-semibold text-amber-300">Waiting for Live Broadcast</p>
          <h2 className="text-lg sm:text-xl font-bold text-white leading-snug">{lecture.title}</h2>
          <p className="text-xs text-slate-300">
            {[lecture.scheduledAt ? formatScheduledDate(lecture.scheduledAt) : '', lecture.teacherName]
              .filter(Boolean)
              .join(' · ')}
          </p>
        </div>
        {countdownText && (
          <div className="text-2xl sm:text-3xl font-mono font-bold text-white tabular-nums tracking-tight">
            {countdownText}
          </div>
        )}
        <p className="text-xs text-slate-400 max-w-sm">
          Stay on this screen — the live video will begin automatically the moment your teacher goes live.
        </p>
      </div>
    );
  }

  return (
    <div className="relative w-full h-full bg-black flex flex-col overflow-hidden">
      <video
        ref={viewerVideoRef}
        autoPlay
        playsInline
        muted={viewerMuted}
        className="w-full h-full object-contain bg-black"
      />

      {/* Top-Left Viewer Live HUD */}
      <div className="absolute top-3 left-3 flex flex-wrap items-center gap-2 z-10">
        <span className="h-7 px-2.5 rounded-lg bg-rose-600 text-white text-[11px] font-bold inline-flex items-center gap-1.5 shadow-sm">
          <span className="w-2 h-2 rounded-full bg-white animate-pulse" />
          LIVE
        </span>
        <span className="h-7 px-2.5 rounded-lg bg-black/65 border border-white/15 text-white text-[11px] font-mono tabular-nums inline-flex items-center gap-1.5 backdrop-blur-sm">
          <Users className="w-3 h-3 text-emerald-400" />
          {activeSession?.viewerCount || 0}
        </span>
        {viewerStatus === 'connected' && (
          <span className="hidden sm:inline-flex h-7 px-2 rounded-lg bg-black/65 border border-emerald-400/30 text-emerald-300 text-[10px] font-semibold items-center gap-1 backdrop-blur-sm">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
            HD Live
          </span>
        )}
        {activeSession?.sourceMode && (
          <span className="hidden sm:inline-flex h-7 px-2.5 rounded-lg bg-black/65 border border-white/15 text-slate-200 text-[11px] font-medium items-center backdrop-blur-sm">
            {SOURCE_LABELS[activeSession.sourceMode]}
          </span>
        )}
        {activeSession?.micMuted && (
          <span className="h-7 px-2 rounded-lg bg-black/70 border border-rose-400/40 text-rose-300 text-[10px] font-semibold inline-flex items-center gap-1 backdrop-blur-sm">
            <MicOff className="w-3 h-3" />
            Teacher muted
          </span>
        )}
      </div>

      {/* Live Announcement Ticker Banner (Viewer View) */}
      {activeSession?.announcement && (
        <div className="absolute top-12 left-3 right-3 sm:right-auto sm:max-w-lg z-10 px-3 py-1.5 rounded-xl bg-amber-400/95 text-slate-950 text-xs font-semibold flex items-center gap-1.5 shadow-lg">
          <Megaphone className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">{activeSession.announcement}</span>
        </div>
      )}

      {/* Connecting / Reconnecting Overlay */}
      {viewerStatus !== 'connected' && (
        <div className="absolute inset-0 bg-[#0B1220]/90 flex flex-col items-center justify-center text-center px-6 gap-3 z-20">
          {viewerStatus === 'error' ? (
            <>
              <p className="text-sm font-semibold text-white">Connection interrupted</p>
              <p className="text-xs text-slate-400 max-w-xs">
                {stageError || 'Could not establish a direct stream right now. Tap Reconnect to try again.'}
              </p>
              <button
                type="button"
                onClick={() => setViewerSessionSeed(s => s + 1)}
                className="h-9 px-4 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Reconnect
              </button>
            </>
          ) : (
            <>
              <div className="w-10 h-10 rounded-full border-2 border-white/20 border-t-rose-500 animate-spin" />
              <p className="text-xs font-semibold text-white">
                {viewerStatus === 'reconnecting' ? 'Reconnecting to live stream...' : 'Joining live broadcast...'}
              </p>
            </>
          )}
        </div>
      )}

      {/* Autoplay audio unlock button */}
      {viewerStatus === 'connected' && needsAudioTap && (
        <button
          type="button"
          onClick={handleEnableAudio}
          className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 h-11 px-5 rounded-full bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold inline-flex items-center gap-2 shadow-xl cursor-pointer z-20"
        >
          <Volume2 className="w-4 h-4" />
          <span>Tap for Live Audio</span>
        </button>
      )}

      {/* Bottom Viewer Control Bar */}
      <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/50 to-transparent pt-8 pb-2.5 px-3 sm:px-4 flex items-center justify-between gap-2 z-10">
        <div className="flex items-center gap-2 text-white">
          <button
            type="button"
            onClick={handleToggleViewerMute}
            className="w-9 h-9 rounded-lg hover:bg-white/15 flex items-center justify-center cursor-pointer"
            aria-label={viewerMuted ? 'Unmute' : 'Mute'}
          >
            {viewerMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={viewerMuted ? 0 : viewerVolume}
            onChange={e => {
              const v = Number(e.target.value);
              setViewerVolume(v);
              setViewerMuted(v === 0);
              if (viewerVideoRef.current) {
                viewerVideoRef.current.volume = v;
                viewerVideoRef.current.muted = v === 0;
              }
            }}
            aria-label="Volume"
            className="w-20 h-1 accent-rose-500 hidden sm:block cursor-pointer"
          />
          <span className="text-[11px] font-medium text-slate-300 truncate max-w-[160px] sm:max-w-[260px]">
            {activeSession?.hostName || lecture.teacherName || 'Teacher'}
          </span>
        </div>

        <div className="flex items-center gap-1 text-white">
          <button
            type="button"
            onClick={() => setViewerSessionSeed(s => s + 1)}
            className="h-9 px-2.5 rounded-lg hover:bg-white/15 text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer"
            title="Refresh live stream"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Sync</span>
          </button>
          {typeof document !== 'undefined' && document.pictureInPictureEnabled && (
            <button
              type="button"
              onClick={handleToggleViewerPiP}
              className="w-9 h-9 rounded-lg hover:bg-white/15 hidden sm:flex items-center justify-center cursor-pointer"
              aria-label="Picture in picture"
            >
              <PictureInPicture2 className="w-4 h-4" />
            </button>
          )}
          {onToggleFullscreen && (
            <button
              type="button"
              onClick={onToggleFullscreen}
              className="w-9 h-9 rounded-lg hover:bg-white/15 flex items-center justify-center cursor-pointer"
              aria-label="Toggle fullscreen"
            >
              {isFullscreen ? <Minimize className="w-4 h-4" /> : <Maximize className="w-4 h-4" />}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
