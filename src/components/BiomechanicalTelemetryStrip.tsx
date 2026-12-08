import React from 'react';
import { RotateCcw } from 'lucide-react';
import { BiomechanicalTelemetry, JointAngles } from '../types/motion';

interface BiomechanicalTelemetryStripProps {
  angles: JointAngles;
  telemetry: BiomechanicalTelemetry;
  fps: number;
  isRecording: boolean;
  recordedFrameCount: number;
  recordedDurationMs: number;
  onResetTwistCounter: () => void;
}

export const BiomechanicalTelemetryStrip: React.FC<BiomechanicalTelemetryStripProps> = ({
  angles,
  telemetry,
  fps,
  isRecording,
  recordedFrameCount,
  recordedDurationMs,
  onResetTwistCounter,
}) => {
  const isLocked = telemetry.tuttingState === 'STHIRA_90_LOCK';

  return (
    <section className="bg-[#11161F] border border-white/[0.08] rounded-xl px-4 py-3">
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4 divide-y md:divide-y-0 md:divide-x divide-white/[0.08]">
        {/* 1. Posture Match */}
        <div className="flex flex-col justify-between pt-1 md:pt-0">
          <span className="text-xs text-slate-400">Posture Match</span>
          <div className="flex items-baseline gap-2 mt-1">
            <span className="text-xl font-semibold font-mono tabular-nums text-cyan-300">
              {telemetry.postureMatchPct}%
            </span>
            <span className="text-xs text-slate-400 font-mono tabular-nums">{fps} fps</span>
          </div>
        </div>

        {/* 2. 90° Tutting Lock */}
        <div className="flex flex-col justify-between pt-2 md:pt-0 md:pl-4">
          <span className="text-xs text-slate-400">Tutting Geometry</span>
          <div className="flex items-center justify-between gap-2 mt-1">
            <span
              className={`text-xs font-mono font-semibold ${
                isLocked ? 'text-amber-400' : 'text-slate-200'
              }`}
            >
              {telemetry.tuttingState}
            </span>
          </div>
          <span className="text-xs text-slate-400 font-mono tabular-nums mt-0.5">
            L {angles.leftElbow.toFixed(0)}° · R {angles.rightElbow.toFixed(0)}°
          </span>
        </div>

        {/* 3. Angular Velocity & Robotic Freeze */}
        <div className="flex flex-col justify-between pt-2 md:pt-0 md:pl-4">
          <span className="text-xs text-slate-400">Angular Velocity</span>
          <div className="flex items-baseline gap-2 mt-1">
            <span className="text-xl font-semibold font-mono tabular-nums text-slate-100">
              {telemetry.angularVelocityDegPerSec.toFixed(0)}
            </span>
            <span className="text-xs text-slate-400">deg/s</span>
          </div>
          <span
            className={`text-xs mt-0.5 ${
              telemetry.isRoboticFreeze ? 'text-amber-400 font-medium' : 'text-slate-400'
            }`}
          >
            {telemetry.isRoboticFreeze
              ? `Freeze Lock (${(telemetry.freezeDurationMs / 1000).toFixed(1)}s)`
              : 'Active Motion'}
          </span>
        </div>

        {/* 4. Foot-Twist Counter */}
        <div className="flex flex-col justify-between pt-2 md:pt-0 md:pl-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs text-slate-400">Foot-Twists</span>
            <button
              type="button"
              onClick={onResetTwistCounter}
              title="Reset foot-twist counter"
              className="text-slate-400 hover:text-cyan-300 transition-colors"
            >
              <RotateCcw className="w-3 h-3" />
            </button>
          </div>
          <div className="flex items-baseline gap-2 mt-1">
            <span className="text-xl font-semibold font-mono tabular-nums text-slate-100">
              {telemetry.footTwistCount}
            </span>
            <span className="text-xs text-slate-400 font-mono tabular-nums">
              Knees {angles.leftKnee.toFixed(0)}°/{angles.rightKnee.toFixed(0)}°
            </span>
          </div>
        </div>

        {/* 5. Aerial Inversion */}
        <div className="flex flex-col justify-between pt-2 md:pt-0 md:pl-4">
          <span className="text-xs text-slate-400">Aerial Inversion</span>
          <div className="flex items-baseline gap-2 mt-1">
            <span
              className={`text-xl font-semibold font-mono tabular-nums ${
                telemetry.isInverted ? 'text-amber-400' : 'text-slate-100'
              }`}
            >
              {telemetry.inversionRatio.toFixed(2)}
            </span>
            <span className="text-xs text-slate-400">
              {telemetry.isInverted ? 'Inverted Arc' : 'Grounded'}
            </span>
          </div>
        </div>

        {/* 6. Capture Buffer */}
        <div className="flex flex-col justify-between pt-2 md:pt-0 md:pl-4">
          <span className="text-xs text-slate-400">Capture Buffer</span>
          <div className="flex items-baseline gap-2 mt-1">
            <span
              className={`text-xl font-semibold font-mono tabular-nums ${
                isRecording ? 'text-amber-400' : 'text-slate-100'
              }`}
            >
              {recordedFrameCount}
            </span>
            <span className="text-xs text-slate-400 font-mono tabular-nums">
              frames · {(recordedDurationMs / 1000).toFixed(1)}s
            </span>
          </div>
          <span className="text-xs text-slate-400">
            {isRecording ? 'Recording active' : 'Ready to capture'}
          </span>
        </div>
      </div>
    </section>
  );
};
