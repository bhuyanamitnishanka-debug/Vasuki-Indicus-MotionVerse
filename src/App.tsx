import { useCallback, useEffect, useRef, useState } from 'react';
import { Circle, Square, Play, X } from 'lucide-react';
import { BiomechanicalTelemetryStrip } from './components/BiomechanicalTelemetryStrip';
import { CaptureTrackingPanel } from './components/CaptureTrackingPanel';
import { ExportBridgeView } from './components/ExportBridgeView';
import { PipelineGuideView } from './components/PipelineGuideView';
import { TakesLibraryView } from './components/TakesLibraryView';
import { ThreeRigViewport } from './components/ThreeRigViewport';
import { XboxDisplayLabView } from './components/XboxDisplayLabView';
import { YouTubeReferencePanel } from './components/YouTubeReferencePanel';
import { DANCE_STYLE_PRESETS, generateProceduralPose } from './data/presets';
import { createSampleTake, loadSavedTakes, saveTakesToStorage } from './engine/takeStorage';
import {
  BiomechanicalTelemetry,
  DanceStylePreset,
  ExportSchemaMode,
  GatiFrame,
  InputSourceMode,
  JointAngles,
  LandmarkPoint,
  MotionTake,
  SmoothingMode,
  WorkspaceTab,
} from './types/motion';

const INITIAL_ANGLES: JointAngles = {
  leftElbow: 90,
  rightElbow: 90,
  leftShoulder: 90,
  rightShoulder: 90,
  leftKnee: 175,
  rightKnee: 175,
  leftHip: 175,
  rightHip: 175,
};

const INITIAL_TELEMETRY: BiomechanicalTelemetry = {
  angularVelocityDegPerSec: 0,
  tuttingState: 'STHIRA_90_LOCK',
  leftTuttingLock: true,
  rightTuttingLock: true,
  isRoboticFreeze: false,
  freezeDurationMs: 0,
  footTwistCount: 0,
  inversionRatio: 0,
  isInverted: false,
  postureMatchPct: 96,
};

export default function App() {
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('studio');
  const [activePreset, setActivePreset] = useState<DanceStylePreset>(DANCE_STYLE_PRESETS[0]);
  const [playbackRate, setPlaybackRate] = useState<number>(1.0);
  const [inputSource, setInputSource] = useState<InputSourceMode>('simulator');
  const [smoothingMode, setSmoothingMode] = useState<SmoothingMode>('kalman');
  const [enableHands, setEnableHands] = useState<boolean>(true);
  const [exportSchema, setExportSchema] = useState<ExportSchemaMode>('trilingual');

  // Saved Takes in localStorage (seed with one ready-to-export sample if empty)
  const [takes, setTakes] = useState<MotionTake[]>(() => {
    const existing = loadSavedTakes();
    if (existing.length > 0) return existing;
    const initialSample = createSampleTake('tutting_locks');
    saveTakesToStorage([initialSample]);
    return [initialSample];
  });
  const [selectedExportTakeId, setSelectedExportTakeId] = useState<string | null>(
    () => takes[0]?.id ?? null
  );

  // Live Telemetry UI State (throttled updates so React never bottlenecks 60fps Three.js)
  const [angles, setAngles] = useState<JointAngles>(INITIAL_ANGLES);
  const [telemetry, setTelemetry] = useState<BiomechanicalTelemetry>(INITIAL_TELEMETRY);
  const [fps, setFps] = useState<number>(30);

  // Recording state
  const [isRecording, setIsRecording] = useState<boolean>(false);
  const [recordedCount, setRecordedCount] = useState<number>(0);
  const [recordedDurationMs, setRecordedDurationMs] = useState<number>(0);
  const isRecordingRef = useRef<boolean>(false);
  const recordBufferRef = useRef<GatiFrame[]>([]);
  const recordStartMsRef = useRef<number | null>(null);
  const twistOffsetRef = useRef<number>(0);
  const lastTwistRawRef = useRef<number>(0);

  // Replay state
  const [replayingTake, setReplayingTake] = useState<MotionTake | null>(null);
  const [replayIndex, setReplayIndex] = useState<number>(0);
  const [replayPlaying, setReplayPlaying] = useState<boolean>(true);

  // High-frequency refs shared directly with ThreeRigViewport (no React re-render required)
  const initialSim = generateProceduralPose(DANCE_STYLE_PRESETS[0].id, 0);
  const landmarksRef = useRef<LandmarkPoint[]>(initialSim.landmarks);
  const leftHandRef = useRef<LandmarkPoint[] | undefined>(initialSim.leftHand);
  const rightHandRef = useRef<LandmarkPoint[] | undefined>(initialSim.rightHand);
  const isTuttingLockedRef = useRef<boolean>(true);
  const lastUiSyncRef = useRef<number>(0);
  const youtubeTimeSecRef = useRef<number>(0);

  // Persist takes when updated
  useEffect(() => {
    saveTakesToStorage(takes);
  }, [takes]);

  // Replay loop when a saved take is loaded into Studio
  useEffect(() => {
    if (!replayingTake || !replayPlaying || replayingTake.sequence.length === 0) return;
    const intervalMs = Math.max(16, Math.round(1000 / (replayingTake.fps || 30)));
    const timer = window.setInterval(() => {
      setReplayIndex((prev) => {
        const next = (prev + 1) % replayingTake.sequence.length;
        const fr = replayingTake.sequence[next];
        landmarksRef.current = fr.landmarks;
        leftHandRef.current = fr.leftHandLandmarks;
        rightHandRef.current = fr.rightHandLandmarks;
        isTuttingLockedRef.current = fr.telemetry.tuttingState === 'STHIRA_90_LOCK';
        setAngles(fr.angles);
        setTelemetry(fr.telemetry);
        return next;
      });
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [replayingTake, replayPlaying]);

  const handleFrameProcessed = useCallback(
    (payload: {
      timestampMs: number;
      landmarks: LandmarkPoint[];
      worldLandmarks?: LandmarkPoint[];
      leftHandLandmarks?: LandmarkPoint[];
      rightHandLandmarks?: LandmarkPoint[];
      angles: JointAngles;
      telemetry: BiomechanicalTelemetry;
      fps: number;
    }) => {
      if (replayingTake) return;

      landmarksRef.current = payload.landmarks;
      leftHandRef.current = payload.leftHandLandmarks;
      rightHandRef.current = payload.rightHandLandmarks;
      isTuttingLockedRef.current = payload.telemetry.tuttingState === 'STHIRA_90_LOCK';
      lastTwistRawRef.current = payload.telemetry.footTwistCount;

      const adjustedTwist = Math.max(0, payload.telemetry.footTwistCount - twistOffsetRef.current);
      const adjustedTelemetry: BiomechanicalTelemetry = {
        ...payload.telemetry,
        footTwistCount: adjustedTwist,
      };

      // Append to recording buffer if active
      if (isRecordingRef.current) {
        if (recordStartMsRef.current === null) {
          recordStartMsRef.current = payload.timestampMs;
        }
        const relTs = Math.max(0, payload.timestampMs - recordStartMsRef.current);
        recordBufferRef.current.push({
          frame_index: recordBufferRef.current.length,
          timestamp_ms: relTs,
          youtube_sync_sec: youtubeTimeSecRef.current,
          angles: payload.angles,
          telemetry: adjustedTelemetry,
          landmarks: payload.landmarks,
          worldLandmarks: payload.worldLandmarks,
          leftHandLandmarks: payload.leftHandLandmarks,
          rightHandLandmarks: payload.rightHandLandmarks,
        });
      }

      // Throttle React HUD state updates to ~15Hz
      const now = performance.now();
      if (now - lastUiSyncRef.current >= 66) {
        lastUiSyncRef.current = now;
        setAngles(payload.angles);
        setTelemetry(adjustedTelemetry);
        setFps(payload.fps);
        if (isRecordingRef.current) {
          const buf = recordBufferRef.current;
          setRecordedCount(buf.length);
          setRecordedDurationMs(buf.length > 0 ? buf[buf.length - 1].timestamp_ms : 0);
        }
      }
    },
    [replayingTake]
  );

  const toggleRecording = () => {
    if (replayingTake) {
      setReplayingTake(null);
    }

    if (!isRecordingRef.current) {
      // Start Recording
      recordBufferRef.current = [];
      recordStartMsRef.current = null;
      setRecordedCount(0);
      setRecordedDurationMs(0);
      isRecordingRef.current = true;
      setIsRecording(true);
      setActiveTab('studio');
    } else {
      // Stop & Save Take
      isRecordingRef.current = false;
      setIsRecording(false);
      const seq = recordBufferRef.current;
      if (seq.length > 0) {
        let maxVel = 0;
        let lockFrames = 0;
        let freezeCount = 0;
        let wasFrozen = false;
        let inversionEvents = 0;
        let wasInverted = false;
        let matchSum = 0;

        for (const f of seq) {
          if (f.telemetry.angularVelocityDegPerSec > maxVel) {
            maxVel = f.telemetry.angularVelocityDegPerSec;
          }
          if (f.telemetry.tuttingState === 'STHIRA_90_LOCK') lockFrames++;
          if (f.telemetry.isRoboticFreeze && !wasFrozen) freezeCount++;
          wasFrozen = f.telemetry.isRoboticFreeze;
          if (f.telemetry.isInverted && !wasInverted) inversionEvents++;
          wasInverted = f.telemetry.isInverted;
          matchSum += f.telemetry.postureMatchPct;
        }

        const durationMs = seq[seq.length - 1].timestamp_ms || seq.length * 33;
        const computedFps =
          durationMs > 100 ? Math.max(10, Math.round((seq.length / durationMs) * 1000)) : 30;

        const newTake: MotionTake = {
          id: `take_${Date.now()}`,
          name: `${activePreset.shortLabel} Take ${takes.length + 1}`,
          stylePresetId: activePreset.id,
          createdAt: new Date().toISOString(),
          fps: computedFps,
          durationMs,
          totalFrames: seq.length,
          peakMetrics: {
            maxAngularVelocity: Number(maxVel.toFixed(1)),
            tuttingLockFrames: lockFrames,
            roboticFreezeCount: freezeCount,
            totalFootTwists: seq[seq.length - 1].telemetry.footTwistCount,
            inversionEvents,
            avgPostureMatchPct: Math.round(matchSum / seq.length),
          },
          sequence: seq,
        };

        setTakes((prev) => [newTake, ...prev]);
        setSelectedExportTakeId(newTake.id);
      }
    }
  };

  const handleCreateSampleTake = (presetId: string) => {
    const sample = createSampleTake(presetId);
    setTakes((prev) => [sample, ...prev]);
    setSelectedExportTakeId(sample.id);
  };

  const handleReplayTake = (take: MotionTake) => {
    setReplayingTake(take);
    setReplayIndex(0);
    setReplayPlaying(true);
    setActiveTab('studio');
    if (take.sequence[0]) {
      landmarksRef.current = take.sequence[0].landmarks;
      leftHandRef.current = take.sequence[0].leftHandLandmarks;
      rightHandRef.current = take.sequence[0].rightHandLandmarks;
      setAngles(take.sequence[0].angles);
      setTelemetry(take.sequence[0].telemetry);
    }
  };

  const currentReplayFrame = replayingTake ? replayingTake.sequence[replayIndex] ?? null : null;

  return (
    <div className="min-h-screen bg-[#0A0D12] text-slate-100 flex flex-col">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="border-b border-white/[0.08] bg-[#0A0D12] sticky top-0 z-30">
        <div className="max-w-[1600px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single-line Brand Wordmark */}
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              setActiveTab('studio');
            }}
            className="font-display text-lg font-bold tracking-tight text-slate-100 whitespace-nowrap shrink-0"
          >
            Vasuki-Indicus MotionVerse
          </a>

          {/* Zone 2: 5 Single-line Navigation Links */}
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium">
            {(
              [
                ['studio', 'Studio'],
                ['display', 'Display Lab'],
                ['library', `Takes Library (${takes.length})`],
                ['export', 'Export Bridge'],
                ['guide', 'Pipeline Guide'],
              ] as Array<[WorkspaceTab, string]>
            ).map(([tabId, label]) => (
              <button
                key={tabId}
                type="button"
                onClick={() => setActiveTab(tabId)}
                className={`py-1 transition-colors border-b-2 whitespace-nowrap shrink-0 ${
                  activeTab === tabId
                    ? 'text-cyan-300 border-cyan-400'
                    : 'text-slate-400 border-transparent hover:text-slate-100'
                }`}
              >
                {label}
              </button>
            ))}
          </nav>

          {/* Zone 3: 1 Primary CTA */}
          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={toggleRecording}
              className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                isRecording
                  ? 'bg-amber-500 hover:bg-amber-400 text-slate-950'
                  : 'bg-cyan-500 hover:bg-cyan-400 text-slate-950'
              }`}
            >
              {isRecording ? (
                <>
                  <Square className="w-3.5 h-3.5 fill-current" />
                  Stop Recording
                </>
              ) : (
                <>
                  <Circle className="w-3.5 h-3.5 fill-current" />
                  Record Take
                </>
              )}
            </button>
          </div>
        </div>

        {/* Mobile Tab Strip (only below md breakpoint) */}
        <div className="flex md:hidden border-t border-white/[0.06] px-4 py-2 gap-4 overflow-x-auto text-xs font-medium">
          {(
            [
              ['studio', 'Studio'],
              ['display', 'Display Lab'],
              ['library', `Takes (${takes.length})`],
              ['export', 'Export'],
              ['guide', 'Guide'],
            ] as Array<[WorkspaceTab, string]>
          ).map(([tabId, label]) => (
            <button
              key={tabId}
              type="button"
              onClick={() => setActiveTab(tabId)}
              className={`whitespace-nowrap shrink-0 ${
                activeTab === tabId ? 'text-cyan-300' : 'text-slate-400'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </header>

      {/* Main Content Workspace */}
      <main className="flex-1 max-w-[1600px] w-full mx-auto px-4 sm:px-6 py-5 flex flex-col gap-5">
        {/* Replay Scrubber Banner when replaying a saved take */}
        {replayingTake && activeTab === 'studio' && (
          <div className="bg-[#161C27] border border-cyan-500/30 rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setReplayPlaying((p) => !p)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded bg-cyan-500 text-slate-950"
              >
                <Play className="w-3 h-3" />
                {replayPlaying ? 'Pause Replay' : 'Resume Replay'}
              </button>
              <span className="text-xs font-medium text-slate-200">
                Replaying: {replayingTake.name}
              </span>
              <span className="text-xs font-mono tabular-nums text-slate-400">
                Frame {replayIndex + 1} / {replayingTake.totalFrames}
              </span>
            </div>

            <div className="flex items-center gap-3 flex-1 max-w-md">
              <input
                type="range"
                min={0}
                max={Math.max(0, replayingTake.sequence.length - 1)}
                value={replayIndex}
                onChange={(e) => {
                  const idx = Number(e.target.value);
                  setReplayPlaying(false);
                  setReplayIndex(idx);
                  const fr = replayingTake.sequence[idx];
                  if (fr) {
                    landmarksRef.current = fr.landmarks;
                    leftHandRef.current = fr.leftHandLandmarks;
                    rightHandRef.current = fr.rightHandLandmarks;
                    setAngles(fr.angles);
                    setTelemetry(fr.telemetry);
                  }
                }}
                className="w-full accent-cyan-400"
              />
              <button
                type="button"
                onClick={() => setReplayingTake(null)}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded bg-white/[0.08] hover:bg-white/[0.14] text-slate-200 whitespace-nowrap"
              >
                <X className="w-3.5 h-3.5" />
                Exit Replay
              </button>
            </div>
          </div>
        )}

        {/* Studio Workspace (kept mounted or rendered cleanly when activeTab === 'studio') */}
        {activeTab === 'studio' && (
          <>
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
              <div className="lg:col-span-4 flex flex-col">
                <YouTubeReferencePanel
                  activePreset={activePreset}
                  onSelectPreset={(preset) => {
                    setActivePreset(preset);
                    twistOffsetRef.current = lastTwistRawRef.current;
                  }}
                  playbackRate={playbackRate}
                  onPlaybackRateChange={setPlaybackRate}
                  youtubeTimeSecRef={youtubeTimeSecRef}
                />
              </div>

              <div className="lg:col-span-4 flex flex-col">
                <CaptureTrackingPanel
                  activePreset={activePreset}
                  playbackRate={playbackRate}
                  inputSource={inputSource}
                  onInputSourceChange={(mode) => {
                    setReplayingTake(null);
                    setInputSource(mode);
                  }}
                  enableHands={enableHands}
                  onToggleHands={() => setEnableHands((h) => !h)}
                  smoothingMode={smoothingMode}
                  onSmoothingModeChange={setSmoothingMode}
                  replayFrame={
                    currentReplayFrame
                      ? {
                          landmarks: currentReplayFrame.landmarks,
                          leftHand: currentReplayFrame.leftHandLandmarks,
                          rightHand: currentReplayFrame.rightHandLandmarks,
                          angles: currentReplayFrame.angles,
                          telemetry: currentReplayFrame.telemetry,
                        }
                      : null
                  }
                  onFrameProcessed={handleFrameProcessed}
                />
              </div>

              <div className="lg:col-span-4 flex flex-col">
                <ThreeRigViewport
                  landmarksRef={landmarksRef}
                  leftHandRef={leftHandRef}
                  rightHandRef={rightHandRef}
                  isTuttingLockedRef={isTuttingLockedRef}
                  enableHands={enableHands}
                />
              </div>
            </div>

            <BiomechanicalTelemetryStrip
              angles={angles}
              telemetry={telemetry}
              fps={fps}
              isRecording={isRecording}
              recordedFrameCount={recordedCount}
              recordedDurationMs={recordedDurationMs}
              onResetTwistCounter={() => {
                twistOffsetRef.current = lastTwistRawRef.current;
              }}
            />
          </>
        )}

        {activeTab === 'library' && (
          <TakesLibraryView
            takes={takes}
            exportSchema={exportSchema}
            onReplayTake={handleReplayTake}
            onDeleteTake={(id) => {
              setTakes((prev) => prev.filter((t) => t.id !== id));
              if (selectedExportTakeId === id) {
                setSelectedExportTakeId(null);
              }
            }}
            onRenameTake={(id, newName) => {
              setTakes((prev) => prev.map((t) => (t.id === id ? { ...t, name: newName } : t)));
            }}
            onCreateSampleTake={handleCreateSampleTake}
            onSelectForExport={(id) => {
              setSelectedExportTakeId(id);
              setActiveTab('export');
            }}
          />
        )}

        {activeTab === 'export' && (
          <ExportBridgeView
            takes={takes}
            selectedTakeId={selectedExportTakeId}
            onSelectTakeId={setSelectedExportTakeId}
            exportSchema={exportSchema}
            onExportSchemaChange={setExportSchema}
            onImportTake={(imported) => {
              setTakes((prev) => [imported, ...prev]);
              setSelectedExportTakeId(imported.id);
            }}
            onCreateSampleTake={handleCreateSampleTake}
          />
        )}

        {activeTab === 'display' && (
          <XboxDisplayLabView
            landmarksRef={landmarksRef}
            activePreset={activePreset}
            telemetry={telemetry}
          />
        )}

        {activeTab === 'guide' && <PipelineGuideView />}
      </main>

      {/* Quiet Minimal Footer */}
      <footer className="border-t border-white/[0.06] py-3 px-4 sm:px-6 text-xs text-slate-500">
        <div className="max-w-[1600px] mx-auto flex flex-wrap items-center justify-between gap-2">
          <span>Vasuki-Indicus MotionVerse · Browser-Native MoCap & Graphics Pipeline Research Studio</span>
          <span>Compatible with Unreal Engine 5 & Unity Animation Workflows</span>
        </div>
      </footer>
    </div>
  );
}
