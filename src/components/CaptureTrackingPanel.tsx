import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  Upload,
  Cpu,
  Hand,
  FlipHorizontal2,
  Play,
  Pause,
  AlertTriangle,
} from 'lucide-react';
import { FilesetResolver, HandLandmarker, PoseLandmarker } from '@mediapipe/tasks-vision';
import { generateProceduralPose } from '../data/presets';
import { Nritya_Gati_Yantra } from '../engine/nrityaGatiYantra';
import { LandmarkSmoothingEngine } from '../engine/smoothingEngine';
import {
  BiomechanicalTelemetry,
  DanceStylePreset,
  InputSourceMode,
  JointAngles,
  LandmarkPoint,
  SmoothingMode,
} from '../types/motion';

const POSE_CONNECTIONS: Array<[number, number]> = [
  [11, 12],
  [11, 13],
  [13, 15],
  [12, 14],
  [14, 16],
  [11, 23],
  [12, 24],
  [23, 24],
  [23, 25],
  [25, 27],
  [27, 29],
  [27, 31],
  [24, 26],
  [26, 28],
  [28, 30],
  [28, 32],
  [0, 11],
  [0, 12],
];

const HAND_CONNECTIONS: Array<[number, number]> = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [0, 9], [9, 10], [10, 11], [11, 12],
  [0, 13], [13, 14], [14, 15], [15, 16],
  [0, 17], [17, 18], [18, 19], [19, 20],
  [5, 9], [9, 13], [13, 17],
];

interface CaptureTrackingPanelProps {
  activePreset: DanceStylePreset;
  playbackRate: number;
  inputSource: InputSourceMode;
  onInputSourceChange: (mode: InputSourceMode) => void;
  enableHands: boolean;
  onToggleHands: () => void;
  smoothingMode: SmoothingMode;
  onSmoothingModeChange: (mode: SmoothingMode) => void;
  replayFrame: {
    landmarks: LandmarkPoint[];
    leftHand?: LandmarkPoint[];
    rightHand?: LandmarkPoint[];
    angles: JointAngles;
    telemetry: BiomechanicalTelemetry;
  } | null;
  onFrameProcessed: (payload: {
    timestampMs: number;
    landmarks: LandmarkPoint[];
    worldLandmarks?: LandmarkPoint[];
    leftHandLandmarks?: LandmarkPoint[];
    rightHandLandmarks?: LandmarkPoint[];
    angles: JointAngles;
    telemetry: BiomechanicalTelemetry;
    fps: number;
  }) => void;
}

export const CaptureTrackingPanel: React.FC<CaptureTrackingPanelProps> = ({
  activePreset,
  playbackRate,
  inputSource,
  onInputSourceChange,
  enableHands,
  onToggleHands,
  smoothingMode,
  onSmoothingModeChange,
  replayFrame,
  onFrameProcessed,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const poseLandmarkerRef = useRef<PoseLandmarker | null>(null);
  const handLandmarkerRef = useRef<HandLandmarker | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const videoUrlRef = useRef<string | null>(null);
  const yantraRef = useRef<Nritya_Gati_Yantra>(new Nritya_Gati_Yantra(activePreset.id));
  const smootherRef = useRef<LandmarkSmoothingEngine>(new LandmarkSmoothingEngine());

  const [visionStatus, setVisionStatus] = useState<'idle' | 'loading' | 'ready-gpu' | 'ready-cpu' | 'error'>('idle');
  const [statusMessage, setStatusMessage] = useState<string>('Demo simulator active');
  const [mirrorFeed, setMirrorFeed] = useState(true);
  const [simPaused, setSimPaused] = useState(false);
  const [hasUploadedVideo, setHasUploadedVideo] = useState(false);

  const activePresetRef = useRef(activePreset);
  const playbackRateRef = useRef(playbackRate);
  const enableHandsRef = useRef(enableHands);
  const smoothingModeRef = useRef(smoothingMode);
  const simPausedRef = useRef(simPaused);
  const mirrorRef = useRef(mirrorFeed);
  const replayRef = useRef(replayFrame);
  const onFrameRef = useRef(onFrameProcessed);

  useEffect(() => {
    activePresetRef.current = activePreset;
    yantraRef.current.shaili = activePreset.id;
  }, [activePreset]);

  useEffect(() => {
    playbackRateRef.current = playbackRate;
    if (videoRef.current && inputSource === 'video') {
      videoRef.current.playbackRate = playbackRate;
    }
  }, [playbackRate, inputSource]);

  useEffect(() => {
    enableHandsRef.current = enableHands;
  }, [enableHands]);

  useEffect(() => {
    smoothingModeRef.current = smoothingMode;
    smootherRef.current.reset();
  }, [smoothingMode]);

  useEffect(() => {
    simPausedRef.current = simPaused;
  }, [simPaused]);

  useEffect(() => {
    mirrorRef.current = mirrorFeed;
  }, [mirrorFeed]);

  useEffect(() => {
    replayRef.current = replayFrame;
  }, [replayFrame]);

  useEffect(() => {
    onFrameRef.current = onFrameProcessed;
  }, [onFrameProcessed]);

  // Initialize MediaPipe Tasks Vision lazily when webcam or video upload is activated
  const ensureMediaPipeReady = async (): Promise<boolean> => {
    if (poseLandmarkerRef.current) return true;
    setVisionStatus('loading');
    setStatusMessage('Initializing MediaPipe Pose & Hands WASM...');

    try {
      const vision = await FilesetResolver.forVisionTasks('/wasm');
      let usedDelegate: 'GPU' | 'CPU' = 'GPU';

      try {
        poseLandmarkerRef.current = await PoseLandmarker.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath:
              'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/latest/pose_landmarker_lite.task',
            delegate: 'GPU',
          },
          runningMode: 'VIDEO',
          numPoses: 1,
        });
      } catch {
        usedDelegate = 'CPU';
        poseLandmarkerRef.current = await PoseLandmarker.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath:
              'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/latest/pose_landmarker_lite.task',
            delegate: 'CPU',
          },
          runningMode: 'VIDEO',
          numPoses: 1,
        });
      }

      try {
        handLandmarkerRef.current = await HandLandmarker.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath:
              'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/latest/hand_landmarker.task',
            delegate: usedDelegate,
          },
          runningMode: 'VIDEO',
          numHands: 2,
        });
      } catch {
        // Optional hand tracker fallback: body tracking still runs smoothly
        handLandmarkerRef.current = null;
      }

      setVisionStatus(usedDelegate === 'GPU' ? 'ready-gpu' : 'ready-cpu');
      setStatusMessage(`MediaPipe active (${usedDelegate} acceleration)`);
      return true;
    } catch {
      setVisionStatus('error');
      setStatusMessage('Could not load MediaPipe model assets. Use Demo Simulator or check network.');
      return false;
    }
  };

  const stopCameraStream = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  };

  useEffect(() => {
    let cancelled = false;
    const activateSource = async () => {
      stopCameraStream();
      if (inputSource === 'simulator') {
        setStatusMessage('Procedural choreography simulator active');
        return;
      }

      const ok = await ensureMediaPipeReady();
      if (!ok || cancelled) return;

      if (inputSource === 'webcam') {
        try {
          const stream = await navigator.mediaDevices.getUserMedia({
            video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: 'user' },
            audio: false,
          });
          if (cancelled) {
            stream.getTracks().forEach((t) => t.stop());
            return;
          }
          streamRef.current = stream;
          if (videoRef.current) {
            videoRef.current.srcObject = stream;
            await videoRef.current.play();
          }
          setStatusMessage('Live webcam tracking active');
        } catch {
          if (!cancelled) {
            setVisionStatus('error');
            setStatusMessage('Camera permission denied or unavailable. Switched back or choose Video File.');
          }
        }
      } else if (inputSource === 'video') {
        if (videoUrlRef.current && videoRef.current) {
          videoRef.current.src = videoUrlRef.current;
          videoRef.current.loop = true;
          videoRef.current.playbackRate = playbackRateRef.current;
          videoRef.current.play().catch(() => undefined);
          setStatusMessage('Uploaded video tracking active');
        } else {
          setStatusMessage('Choose a local MP4/WebM video file to track');
        }
      }
    };

    activateSource();

    return () => {
      cancelled = true;
      stopCameraStream();
    };
  }, [inputSource]);

  useEffect(() => {
    return () => {
      if (videoUrlRef.current) {
        URL.revokeObjectURL(videoUrlRef.current);
      }
      poseLandmarkerRef.current?.close();
      handLandmarkerRef.current?.close();
    };
  }, []);

  // Main render & detection loop
  useEffect(() => {
    let rafId = 0;
    let simTimeSec = 0;
    let lastPerf = performance.now();
    let fpsEma = 30;
    let lastVideoTime = -1;

    const drawOverlay = (
      ctx: CanvasRenderingContext2D,
      width: number,
      height: number,
      landmarks: LandmarkPoint[],
      leftHand: LandmarkPoint[] | undefined,
      rightHand: LandmarkPoint[] | undefined,
      telemetry: BiomechanicalTelemetry,
      angles: JointAngles,
      shouldMirror: boolean
    ) => {
      ctx.save();
      if (shouldMirror) {
        ctx.translate(width, 0);
        ctx.scale(-1, 1);
      }

      // Draw body connections
      const boneColor = telemetry.tuttingState === 'STHIRA_90_LOCK' ? '#F59E0B' : '#06B6D4';
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = boneColor;

      for (const [a, b] of POSE_CONNECTIONS) {
        const p1 = landmarks[a];
        const p2 = landmarks[b];
        if (!p1 || !p2) continue;
        ctx.beginPath();
        ctx.moveTo(p1.x * width, p1.y * height);
        ctx.lineTo(p2.x * width, p2.y * height);
        ctx.stroke();
      }

      // Draw 33 joint nodes
      for (let i = 0; i < landmarks.length; i++) {
        const lm = landmarks[i];
        const isElbowLock =
          (i === 13 && telemetry.leftTuttingLock) || (i === 14 && telemetry.rightTuttingLock);
        ctx.fillStyle = isElbowLock ? '#F59E0B' : i >= 23 ? '#38BDF8' : '#F8FAFC';
        ctx.beginPath();
        ctx.arc(lm.x * width, lm.y * height, isElbowLock ? 6 : 3.5, 0, Math.PI * 2);
        ctx.fill();

        if (isElbowLock) {
          ctx.strokeStyle = '#F59E0B';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(lm.x * width, lm.y * height, 11, 0, Math.PI * 2);
          ctx.stroke();
        }
      }

      // Draw 42 hand joints when enabled
      const drawHand = (pts: LandmarkPoint[] | undefined, color: string) => {
        if (!pts || pts.length < 21) return;
        ctx.strokeStyle = color;
        ctx.lineWidth = 1.4;
        for (const [a, b] of HAND_CONNECTIONS) {
          const p1 = pts[a];
          const p2 = pts[b];
          ctx.beginPath();
          ctx.moveTo(p1.x * width, p1.y * height);
          ctx.lineTo(p2.x * width, p2.y * height);
          ctx.stroke();
        }
        ctx.fillStyle = color;
        for (const pt of pts) {
          ctx.beginPath();
          ctx.arc(pt.x * width, pt.y * height, 2, 0, Math.PI * 2);
          ctx.fill();
        }
      };

      if (enableHandsRef.current) {
        drawHand(leftHand, '#34D399');
        drawHand(rightHand, '#34D399');
      }

      ctx.restore();

      // Unmirrored readable angle callouts near elbows
      ctx.font = '600 11px "JetBrains Mono", monospace';
      const drawAngleBadge = (lm: LandmarkPoint | undefined, label: string, locked: boolean) => {
        if (!lm) return;
        const px = (shouldMirror ? 1 - lm.x : lm.x) * width + 8;
        const py = lm.y * height - 8;
        ctx.fillStyle = 'rgba(10, 13, 18, 0.85)';
        ctx.fillRect(px - 3, py - 11, 56, 15);
        ctx.fillStyle = locked ? '#F59E0B' : '#E2E8F0';
        ctx.fillText(label, px, py);
      };

      drawAngleBadge(landmarks[13], `L ${Math.round(angles.leftElbow)}°`, telemetry.leftTuttingLock);
      drawAngleBadge(landmarks[14], `R ${Math.round(angles.rightElbow)}°`, telemetry.rightTuttingLock);
    };

    const tick = (now: number) => {
      const dtMs = Math.max(1, now - lastPerf);
      lastPerf = now;
      const instantFps = 1000 / dtMs;
      fpsEma = fpsEma * 0.9 + instantFps * 0.1;

      const canvas = canvasRef.current;
      if (canvas) {
        const rect = canvas.getBoundingClientRect();
        if (rect.width > 10 && rect.height > 10) {
          const targetW = Math.round(rect.width);
          const targetH = Math.round(rect.height);
          if (canvas.width !== targetW || canvas.height !== targetH) {
            canvas.width = targetW;
            canvas.height = targetH;
          }
        }
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const w = canvas.width;
          const h = canvas.height;
          ctx.clearRect(0, 0, w, h);

          // Priority 1: Replay mode from Takes Library
          if (replayRef.current) {
            ctx.fillStyle = '#0B0F17';
            ctx.fillRect(0, 0, w, h);
            drawGrid(ctx, w, h);
            drawOverlay(
              ctx,
              w,
              h,
              replayRef.current.landmarks,
              replayRef.current.leftHand,
              replayRef.current.rightHand,
              replayRef.current.telemetry,
              replayRef.current.angles,
              false
            );
          } else if (inputSource === 'simulator') {
            if (!simPausedRef.current) {
              simTimeSec += (dtMs / 1000) * playbackRateRef.current;
            }
            ctx.fillStyle = '#0B0F17';
            ctx.fillRect(0, 0, w, h);
            drawGrid(ctx, w, h);

            const sim = generateProceduralPose(activePresetRef.current.id, simTimeSec);
            const smoothedPose = smootherRef.current.smoothPose(sim.landmarks, smoothingModeRef.current);
            const smoothedLeft = smootherRef.current.smoothLeftHand(sim.leftHand, smoothingModeRef.current);
            const smoothedRight = smootherRef.current.smoothRightHand(sim.rightHand, smoothingModeRef.current);
            const timestampMs = Math.round(simTimeSec * 1000);
            const { angles, telemetry } = yantraRef.current.analyzeFrame(
              smoothedPose,
              timestampMs,
              activePresetRef.current
            );

            drawOverlay(
              ctx,
              w,
              h,
              smoothedPose,
              smoothedLeft,
              smoothedRight,
              telemetry,
              angles,
              false
            );

            if (!simPausedRef.current) {
              onFrameRef.current({
                timestampMs,
                landmarks: smoothedPose,
                leftHandLandmarks: enableHandsRef.current ? smoothedLeft : undefined,
                rightHandLandmarks: enableHandsRef.current ? smoothedRight : undefined,
                angles,
                telemetry,
                fps: Math.round(fpsEma),
              });
            }
          } else {
            // Live Webcam or Uploaded Video via MediaPipe
            const video = videoRef.current;
            if (video && video.readyState >= 2 && poseLandmarkerRef.current) {
              if (video.currentTime !== lastVideoTime) {
                lastVideoTime = video.currentTime;
                const ts = Math.round(now);
                const poseRes = poseLandmarkerRef.current.detectForVideo(video, ts);
                const rawPose = poseRes.landmarks?.[0];

                let leftHandPts: LandmarkPoint[] | undefined;
                let rightHandPts: LandmarkPoint[] | undefined;

                if (enableHandsRef.current && handLandmarkerRef.current) {
                  const handRes = handLandmarkerRef.current.detectForVideo(video, ts);
                  if (handRes.landmarks && handRes.landmarks.length > 0) {
                    leftHandPts = handRes.landmarks[0]?.map((p, idx) => ({
                      id: idx,
                      x: p.x,
                      y: p.y,
                      z: p.z,
                    }));
                    rightHandPts = handRes.landmarks[1]?.map((p, idx) => ({
                      id: idx,
                      x: p.x,
                      y: p.y,
                      z: p.z,
                    }));
                  }
                }

                if (rawPose && rawPose.length >= 29) {
                  const rawLandmarks: LandmarkPoint[] = rawPose.map((p, idx) => ({
                    id: idx,
                    x: p.x,
                    y: p.y,
                    z: p.z,
                    visibility: p.visibility,
                  }));
                  const landmarks = smootherRef.current.smoothPose(
                    rawLandmarks,
                    smoothingModeRef.current
                  );
                  const smoothedLeftHand = smootherRef.current.smoothLeftHand(
                    leftHandPts,
                    smoothingModeRef.current
                  );
                  const smoothedRightHand = smootherRef.current.smoothRightHand(
                    rightHandPts,
                    smoothingModeRef.current
                  );
                  const worldLandmarks: LandmarkPoint[] | undefined = poseRes.worldLandmarks?.[0]?.map(
                    (p, idx) => ({
                      id: idx,
                      x: p.x,
                      y: p.y,
                      z: p.z,
                      visibility: p.visibility,
                    })
                  );

                  const { angles, telemetry } = yantraRef.current.analyzeFrame(
                    landmarks,
                    ts,
                    activePresetRef.current
                  );

                  drawOverlay(
                    ctx,
                    w,
                    h,
                    landmarks,
                    smoothedLeftHand,
                    smoothedRightHand,
                    telemetry,
                    angles,
                    inputSource === 'webcam' && mirrorRef.current
                  );

                  onFrameRef.current({
                    timestampMs: ts,
                    landmarks,
                    worldLandmarks,
                    leftHandLandmarks: smoothedLeftHand,
                    rightHandLandmarks: smoothedRightHand,
                    angles,
                    telemetry,
                    fps: Math.round(fpsEma),
                  });
                }
              }
            }
          }
        }
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [inputSource]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (videoUrlRef.current) {
      URL.revokeObjectURL(videoUrlRef.current);
    }
    videoUrlRef.current = URL.createObjectURL(file);
    setHasUploadedVideo(true);
    if (inputSource === 'video' && videoRef.current) {
      videoRef.current.src = videoUrlRef.current;
      videoRef.current.loop = true;
      videoRef.current.playbackRate = playbackRate;
      videoRef.current.play().catch(() => undefined);
      setStatusMessage(`Tracking video: ${file.name}`);
    } else {
      onInputSourceChange('video');
    }
  };

  return (
    <section className="flex flex-col bg-[#11161F] border border-white/[0.08] rounded-xl overflow-hidden min-h-[480px]">
      {/* Header */}
      <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-white/[0.08]">
        <div>
          <h2 className="text-sm font-semibold text-slate-100">02. Live MoCap & Skeleton Overlay</h2>
          <p className="text-xs text-slate-400">
            {replayFrame ? 'Take Replay Mode' : statusMessage} · {enableHands ? '33 Body + 42 Hand Joints' : '33 Body Joints'}
          </p>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onToggleHands}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 ${
              enableHands
                ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                : 'bg-white/[0.05] border-white/[0.08] text-slate-300 hover:text-white'
            }`}
          >
            <Hand className="w-3.5 h-3.5" />
            Hands {enableHands ? 'On' : 'Off'}
          </button>
          {inputSource === 'webcam' && (
            <button
              type="button"
              onClick={() => setMirrorFeed((m) => !m)}
              title="Mirror webcam"
              className={`p-1.5 rounded-md border transition-colors ${
                mirrorFeed
                  ? 'bg-cyan-500/15 border-cyan-500/40 text-cyan-300'
                  : 'bg-white/[0.05] border-white/[0.08] text-slate-400'
              }`}
            >
              <FlipHorizontal2 className="w-3.5 h-3.5" />
            </button>
          )}
          {inputSource === 'simulator' && !replayFrame && (
            <button
              type="button"
              onClick={() => setSimPaused((p) => !p)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md bg-white/[0.06] hover:bg-white/[0.12] text-slate-200 transition-colors whitespace-nowrap shrink-0"
            >
              {simPaused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
              {simPaused ? 'Resume' : 'Pause'}
            </button>
          )}
        </div>
      </div>

      {/* Input Source Switcher */}
      <div className="px-4 py-2.5 border-b border-white/[0.08] bg-[#0E131B] flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-1 bg-[#0A0D12] p-0.5 rounded-lg border border-white/[0.08]">
          <button
            type="button"
            onClick={() => onInputSourceChange('simulator')}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              inputSource === 'simulator'
                ? 'bg-cyan-500 text-slate-950 font-semibold'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            <Cpu className="w-3.5 h-3.5" />
            Demo Simulator
          </button>
          <button
            type="button"
            onClick={() => onInputSourceChange('webcam')}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              inputSource === 'webcam'
                ? 'bg-cyan-500 text-slate-950 font-semibold'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            <Camera className="w-3.5 h-3.5" />
            Webcam
          </button>
          <button
            type="button"
            onClick={() => {
              if (!hasUploadedVideo) {
                fileInputRef.current?.click();
              } else {
                onInputSourceChange('video');
              }
            }}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              inputSource === 'video'
                ? 'bg-cyan-500 text-slate-950 font-semibold'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            <Upload className="w-3.5 h-3.5" />
            Video File
          </button>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept="video/*"
          onChange={handleFileChange}
          className="hidden"
        />
        <div className="flex items-center gap-1 bg-[#0A0D12] p-0.5 rounded-lg border border-white/[0.08]">
          {(['off', 'balanced', 'kalman'] as SmoothingMode[]).map((mode) => (
            <button
              key={mode}
              type="button"
              onClick={() => onSmoothingModeChange(mode)}
              className={`px-2 py-1 text-[11px] font-medium rounded transition-colors whitespace-nowrap ${
                smoothingMode === mode
                  ? 'bg-white/[0.14] text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {mode === 'off' ? 'Raw' : mode === 'balanced' ? 'Smooth' : 'Kalman'}
            </button>
          ))}
        </div>

        {inputSource === 'video' && (
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="text-xs text-cyan-400 hover:text-cyan-300 underline whitespace-nowrap shrink-0"
          >
            Choose another video
          </button>
        )}
      </div>

      {/* Viewport Stage */}
      <div className="relative flex-1 bg-[#0B0F17] min-h-[300px] overflow-hidden">
        <video
          ref={videoRef}
          playsInline
          muted
          className={`absolute inset-0 w-full h-full object-contain ${
            inputSource === 'simulator' || replayFrame ? 'hidden' : 'block'
          } ${inputSource === 'webcam' && mirrorFeed ? '-scale-x-100' : ''}`}
        />
        <canvas
          ref={canvasRef}
          className="absolute inset-0 w-full h-full pointer-events-none"
        />
        {visionStatus === 'error' && inputSource !== 'simulator' && (
          <div className="absolute inset-x-4 bottom-4 bg-[#161C27] border border-amber-500/40 rounded-lg p-3 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs text-amber-200">
              <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
              <span>{statusMessage}</span>
            </div>
            <button
              type="button"
              onClick={() => onInputSourceChange('simulator')}
              className="px-2.5 py-1 text-xs font-medium rounded bg-amber-500 text-slate-950 whitespace-nowrap shrink-0"
            >
              Use Demo Simulator
            </button>
          </div>
        )}
      </div>
    </section>
  );
};

function drawGrid(ctx: CanvasRenderingContext2D, w: number, h: number) {
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.04)';
  ctx.lineWidth = 1;
  const step = 36;
  for (let x = step; x < w; x += step) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
  }
  for (let y = step; y < h; y += step) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }
}
