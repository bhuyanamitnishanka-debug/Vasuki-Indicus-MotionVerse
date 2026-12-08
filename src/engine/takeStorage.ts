import { generateProceduralPose } from '../data/presets';
import { GatiFrame, MotionTake } from '../types/motion';
import { Nritya_Gati_Yantra } from './nrityaGatiYantra';
import { DANCE_STYLE_PRESETS } from '../data/presets';

const STORAGE_KEY = 'vasuki_motionverse_takes_v1';

export function loadSavedTakes(): MotionTake[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveTakesToStorage(takes: MotionTake[]): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(takes.slice(0, 12)));
  } catch {
    // Gracefully handle quota limits if user records very long sequences
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(takes.slice(0, 3)));
    } catch {
      // No-op
    }
  }
}

export function createSampleTake(presetId = 'tutting_locks'): MotionTake {
  const preset = DANCE_STYLE_PRESETS.find((p) => p.id === presetId) ?? DANCE_STYLE_PRESETS[0];
  const yantra = new Nritya_Gati_Yantra(preset.id);
  const fps = 30;
  const totalFrames = 90; // 3 seconds clean sample
  const sequence: GatiFrame[] = [];

  let maxVel = 0;
  let lockFrames = 0;
  let freezeCount = 0;
  let wasFrozen = false;
  let inversionEvents = 0;
  let wasInverted = false;
  let matchSum = 0;

  for (let i = 0; i < totalFrames; i++) {
    const timestampMs = Math.round((i / fps) * 1000);
    const sim = generateProceduralPose(preset.id, i / fps);
    const { angles, telemetry } = yantra.analyzeFrame(sim.landmarks, timestampMs, preset);

    if (telemetry.angularVelocityDegPerSec > maxVel) maxVel = telemetry.angularVelocityDegPerSec;
    if (telemetry.tuttingState === 'STHIRA_90_LOCK') lockFrames++;
    if (telemetry.isRoboticFreeze && !wasFrozen) freezeCount++;
    wasFrozen = telemetry.isRoboticFreeze;
    if (telemetry.isInverted && !wasInverted) inversionEvents++;
    wasInverted = telemetry.isInverted;
    matchSum += telemetry.postureMatchPct;

    sequence.push({
      frame_index: i,
      timestamp_ms: timestampMs,
      angles,
      telemetry,
      landmarks: sim.landmarks,
      leftHandLandmarks: sim.leftHand,
      rightHandLandmarks: sim.rightHand,
    });
  }

  const last = sequence[sequence.length - 1];

  return {
    id: `take_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    name: `${preset.shortLabel} Reference Sample`,
    stylePresetId: preset.id,
    createdAt: new Date().toISOString(),
    fps,
    durationMs: Math.round((totalFrames / fps) * 1000),
    totalFrames,
    peakMetrics: {
      maxAngularVelocity: Number(maxVel.toFixed(1)),
      tuttingLockFrames: lockFrames,
      roboticFreezeCount: freezeCount,
      totalFootTwists: last?.telemetry.footTwistCount ?? 0,
      inversionEvents,
      avgPostureMatchPct: Math.round(matchSum / totalFrames),
    },
    sequence,
  };
}
