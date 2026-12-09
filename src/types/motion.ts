export interface LandmarkPoint {
  id: number;
  x: number;
  y: number;
  z: number;
  visibility?: number;
}

export interface JointAngles {
  leftElbow: number;
  rightElbow: number;
  leftShoulder: number;
  rightShoulder: number;
  leftKnee: number;
  rightKnee: number;
  leftHip: number;
  rightHip: number;
}

export type TuttingState = 'STHIRA_90_LOCK' | 'CHALAYAMAN_FLOW';

export interface BiomechanicalTelemetry {
  angularVelocityDegPerSec: number;
  tuttingState: TuttingState;
  leftTuttingLock: boolean;
  rightTuttingLock: boolean;
  isRoboticFreeze: boolean;
  freezeDurationMs: number;
  footTwistCount: number;
  inversionRatio: number;
  isInverted: boolean;
  postureMatchPct: number;
}

export interface GatiFrame {
  frame_index: number;
  timestamp_ms: number;
  youtube_sync_sec?: number;
  angles: JointAngles;
  telemetry: BiomechanicalTelemetry;
  landmarks: LandmarkPoint[];
  worldLandmarks?: LandmarkPoint[];
  leftHandLandmarks?: LandmarkPoint[];
  rightHandLandmarks?: LandmarkPoint[];
}

export interface MotionTakePeakMetrics {
  maxAngularVelocity: number;
  tuttingLockFrames: number;
  roboticFreezeCount: number;
  totalFootTwists: number;
  inversionEvents: number;
  avgPostureMatchPct: number;
}

export interface MotionTake {
  id: string;
  name: string;
  stylePresetId: string;
  createdAt: string;
  fps: number;
  durationMs: number;
  totalFrames: number;
  peakMetrics: MotionTakePeakMetrics;
  sequence: GatiFrame[];
}

export interface DanceStylePreset {
  id: string;
  label: string;
  shortLabel: string;
  youtubeId: string;
  youtubeTitle: string;
  cueTimeSec: number;
  focusMetric: string;
  description: string;
  targetAngles: Partial<JointAngles>;
}

export type ExportSchemaMode = 'trilingual' | 'standard';
export type InputSourceMode = 'simulator' | 'webcam' | 'video';
export type SmoothingMode = 'off' | 'balanced' | 'kalman';
export type RigViewMode = 'mannequin' | 'skeleton' | 'hologram';
export type CameraPreset = 'threeQuarter' | 'front' | 'side' | 'top';
export type WorkspaceTab = 'studio' | 'display' | 'library' | 'export' | 'guide';

export interface ExportValidationCheck {
  label: string;
  passed: boolean;
  detail: string;
}

export interface ExportValidationReport {
  isValid: boolean;
  checks: ExportValidationCheck[];
}
