import {
  BiomechanicalTelemetry,
  DanceStylePreset,
  GatiFrame,
  JointAngles,
  LandmarkPoint,
  MotionTake,
  TuttingState,
} from '../types/motion';

/**
 * Vasuki-Indicus MotionVerse | Trilingual Biomechanics Engine (Odia + Hindi + English)
 * Gati_Vishleshan for YouTube Creators & Xbox Rigging
 */
export const VASUKI_SUTRA_CONFIG = {
  tutting_kon_sima: 6.0, // Kon Sima: Angle tolerance in degrees for 90° lock
  janta_freeze_gati: 14.0, // Deg/s velocity threshold for robotic freeze lock
  utplavana_uchata: 0.08, // Jump / aerial inversion ratio threshold
  foot_twist_vel_threshold: 0.22, // Normalized ankle-separation velocity threshold
};

export interface TrilingualMudraResult {
  tutting_bandha: TuttingState;
  bama_kon: number;
  dahana_kon: number;
  bama_sthira: boolean;
  dahana_sthira: boolean;
}

export class Nritya_Gati_Yantra {
  public shaili: string;
  public akshi_bindu: LandmarkPoint[] = [];
  public sanchit_tathya: GatiFrame[] = [];

  private prevAngles: JointAngles | null = null;
  private prevTimestampMs: number | null = null;
  private prevAnkleDeltaX: number | null = null;
  private prevTwistSign = 0;
  private footTwistCount = 0;
  private freezeAccumMs = 0;

  constructor(shaili_naam: string) {
    this.shaili = shaili_naam;
  }

  public resetSession(shaili_naam?: string): void {
    if (shaili_naam) this.shaili = shaili_naam;
    this.sanchit_tathya = [];
    this.prevAngles = null;
    this.prevTimestampMs = null;
    this.prevAnkleDeltaX = null;
    this.prevTwistSign = 0;
    this.footTwistCount = 0;
    this.freezeAccumMs = 0;
  }

  /**
   * Kon_Mapan: Calculates planar joint angle (in degrees) across 3 anatomical points.
   */
  public kon_mapan(
    pratham_bindu: LandmarkPoint,
    madhya_bindu: LandmarkPoint,
    antim_bindu: LandmarkPoint
  ): number {
    const kiran =
      Math.atan2(antim_bindu.y - madhya_bindu.y, antim_bindu.x - madhya_bindu.x) -
      Math.atan2(pratham_bindu.y - madhya_bindu.y, pratham_bindu.x - madhya_bindu.x);
    let kon = Math.abs((kiran * 180.0) / Math.PI);
    if (kon > 180.0) kon = 360.0 - kon;
    return Number(kon.toFixed(1));
  }

  /**
   * 3D Kon_Mapan using dot product in (x, y, z) space for accurate depth flexing.
   */
  public kon_mapan_3d(a: LandmarkPoint, b: LandmarkPoint, c: LandmarkPoint): number {
    const bax = a.x - b.x;
    const bay = a.y - b.y;
    const baz = a.z - b.z;
    const bcx = c.x - b.x;
    const bcy = c.y - b.y;
    const bcz = c.z - b.z;
    const mag1 = Math.hypot(bax, bay, baz);
    const mag2 = Math.hypot(bcx, bcy, bcz);
    if (mag1 < 1e-5 || mag2 < 1e-5) return 0;
    const cosTheta = Math.max(-1, Math.min(1, (bax * bcx + bay * bcy + baz * bcz) / (mag1 * mag2)));
    return Number(((Math.acos(cosTheta) * 180) / Math.PI).toFixed(1));
  }

  /**
   * Mudra_Parikshan: Detects 90-degree Tutting & Robotic Locks.
   */
  public mudra_parikshan(bama_kehuni_kon: number, dahana_kehuni_kon: number): TrilingualMudraResult {
    const bama_sthira = Math.abs(bama_kehuni_kon - 90) <= VASUKI_SUTRA_CONFIG.tutting_kon_sima;
    const dahana_sthira = Math.abs(dahana_kehuni_kon - 90) <= VASUKI_SUTRA_CONFIG.tutting_kon_sima;

    return {
      tutting_bandha: bama_sthira || dahana_sthira ? 'STHIRA_90_LOCK' : 'CHALAYAMAN_FLOW',
      bama_kon: bama_kehuni_kon,
      dahana_kon: dahana_kehuni_kon,
      bama_sthira,
      dahana_sthira,
    };
  }

  public computeAngles(landmarks: LandmarkPoint[]): JointAngles {
    if (landmarks.length < 29) {
      return {
        leftElbow: 180,
        rightElbow: 180,
        leftShoulder: 90,
        rightShoulder: 90,
        leftKnee: 180,
        rightKnee: 180,
        leftHip: 180,
        rightHip: 180,
      };
    }

    return {
      leftElbow: this.kon_mapan(landmarks[11], landmarks[13], landmarks[15]),
      rightElbow: this.kon_mapan(landmarks[12], landmarks[14], landmarks[16]),
      leftShoulder: this.kon_mapan(landmarks[23], landmarks[11], landmarks[13]),
      rightShoulder: this.kon_mapan(landmarks[24], landmarks[12], landmarks[14]),
      leftKnee: this.kon_mapan_3d(landmarks[23], landmarks[25], landmarks[27]),
      rightKnee: this.kon_mapan_3d(landmarks[24], landmarks[26], landmarks[28]),
      leftHip: this.kon_mapan(landmarks[11], landmarks[23], landmarks[25]),
      rightHip: this.kon_mapan(landmarks[12], landmarks[24], landmarks[26]),
    };
  }

  public analyzeFrame(
    landmarks: LandmarkPoint[],
    timestampMs: number,
    activePreset: DanceStylePreset
  ): { angles: JointAngles; telemetry: BiomechanicalTelemetry } {
    this.akshi_bindu = landmarks;
    const angles = this.computeAngles(landmarks);

    // Angular velocity across primary joints (deg/s)
    let angularVelocityDegPerSec = 0;
    const dtMs = this.prevTimestampMs !== null ? Math.max(1, timestampMs - this.prevTimestampMs) : 33.3;
    const dtSec = dtMs / 1000;

    if (this.prevAngles && this.prevTimestampMs !== null) {
      const diffs = [
        Math.abs(angles.leftElbow - this.prevAngles.leftElbow),
        Math.abs(angles.rightElbow - this.prevAngles.rightElbow),
        Math.abs(angles.leftKnee - this.prevAngles.leftKnee),
        Math.abs(angles.rightKnee - this.prevAngles.rightKnee),
        Math.abs(angles.leftShoulder - this.prevAngles.leftShoulder),
        Math.abs(angles.rightShoulder - this.prevAngles.rightShoulder),
      ];
      const avgDelta = diffs.reduce((acc, v) => acc + v, 0) / diffs.length;
      angularVelocityDegPerSec = Number((avgDelta / dtSec).toFixed(1));
    }

    // 90° Tutting Lock detector
    const mudra = this.mudra_parikshan(angles.leftElbow, angles.rightElbow);

    // Robotic freeze hold detector
    const isRoboticFreeze =
      this.prevAngles !== null && angularVelocityDegPerSec <= VASUKI_SUTRA_CONFIG.janta_freeze_gati;
    if (isRoboticFreeze) {
      this.freezeAccumMs += dtMs;
    } else {
      this.freezeAccumMs = 0;
    }

    // High-frequency foot-twist crossover & yaw oscillation counter
    if (landmarks.length >= 29) {
      const ankleDeltaX = landmarks[27].x - landmarks[28].x;
      if (this.prevAnkleDeltaX !== null) {
        const deltaVel = (ankleDeltaX - this.prevAnkleDeltaX) / Math.max(0.016, dtSec);
        const sign = Math.sign(deltaVel);
        if (Math.abs(deltaVel) > VASUKI_SUTRA_CONFIG.foot_twist_vel_threshold && sign !== 0 && sign !== this.prevTwistSign) {
          this.footTwistCount += 1;
          this.prevTwistSign = sign;
        }
      }
      this.prevAnkleDeltaX = ankleDeltaX;
    }

    // Aerial inversion & elevation ratio (utplavana_uchata):
    // In normalized screen space (y=0 top, y=1 bottom), normal hipY > shoulderY.
    // When inverted, hipY < shoulderY -> positive inversionRatio.
    let inversionRatio = 0;
    let isInverted = false;
    if (landmarks.length >= 25) {
      const shoulderMidY = (landmarks[11].y + landmarks[12].y) / 2;
      const hipMidY = (landmarks[23].y + landmarks[24].y) / 2;
      const torsoHeight = Math.max(0.08, Math.abs(hipMidY - shoulderMidY));
      // Normalized [-1..+1]: -1 upright, +1 completely upside down
      const rawInversion = (shoulderMidY - hipMidY) / torsoHeight;
      inversionRatio = Number(Math.max(0, (rawInversion + 1) * 0.5).toFixed(2));
      isInverted = hipMidY < shoulderMidY + 0.02;
    }

    // Live Posture Match Scoring (%) against active preset targetAngles
    const targets = activePreset.targetAngles;
    const keys = Object.keys(targets) as Array<keyof JointAngles>;
    let matchSum = 0;
    if (keys.length > 0) {
      for (const k of keys) {
        const targetVal = targets[k] ?? 90;
        const diff = Math.abs(angles[k] - targetVal);
        matchSum += Math.max(0, 100 - diff * 1.45);
      }
    }
    const postureMatchPct = keys.length > 0 ? Math.round(matchSum / keys.length) : 100;

    this.prevAngles = angles;
    this.prevTimestampMs = timestampMs;

    return {
      angles,
      telemetry: {
        angularVelocityDegPerSec,
        tuttingState: mudra.tutting_bandha,
        leftTuttingLock: mudra.bama_sthira,
        rightTuttingLock: mudra.dahana_sthira,
        isRoboticFreeze,
        freezeDurationMs: Math.round(this.freezeAccumMs),
        footTwistCount: this.footTwistCount,
        inversionRatio,
        isInverted,
        postureMatchPct,
      },
    };
  }

  /**
   * Nirman_Xbox_JSON: Formats clean dataset for Vasuki-Indicus-AI & Xbox BVH.
   */
  public nirman_xbox_json(take?: MotionTake) {
    const frames = take ? take.sequence : this.sanchit_tathya;
    return {
      prakalp_naam: 'Vasuki-Indicus-MotionVerse',
      architecture: '8-Language-Pan-Indian-75-Joint-MoCap',
      compatible_pipelines: [
        'Xbox-BVH-Unreal-Unity',
        'Adobe-Character-Animator-Mixamo',
        'Vasuki-Indicus-AI',
      ],
      nritya_shaili: take ? take.stylePresetId : this.shaili,
      kul_chitra_sankhya: frames.length,
      vasuki_sutra_config: VASUKI_SUTRA_CONFIG,
      gati_mala: frames.map((f) => ({
        chitra_kramank: f.frame_index,
        samay_ms: f.timestamp_ms,
        youtube_sync_sec: f.youtube_sync_sec ?? 0,
        kon_ank: {
          bama_kehuni: f.angles.leftElbow,
          dahana_kehuni: f.angles.rightElbow,
          bama_skandha: f.angles.leftShoulder,
          dahana_skandha: f.angles.rightShoulder,
          bama_janu: f.angles.leftKnee,
          dahana_janu: f.angles.rightKnee,
        },
        mudra_sthiti: f.telemetry.tuttingState,
        janta_freeze: f.telemetry.isRoboticFreeze,
        utplavana_ratio: f.telemetry.inversionRatio,
        akshi_bindu: f.landmarks,
        ...(f.leftHandLandmarks || f.rightHandLandmarks
          ? {
              hasta_bindu: {
                left: f.leftHandLandmarks ?? [],
                right: f.rightHandLandmarks ?? [],
              },
            }
          : {}),
      })),
    };
  }
}
