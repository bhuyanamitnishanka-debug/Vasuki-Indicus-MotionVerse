import { LandmarkPoint, SmoothingMode } from '../types/motion';

interface KalmanChannel {
  x: number;
  p: number;
  initialized: boolean;
}

/**
 * 1D Scalar Kalman Filter per coordinate axis for joint jitter reduction
 * while preserving crisp high-velocity movements like 90° tutting snaps.
 */
export class LandmarkSmoothingEngine {
  private bodyChannels: Array<[KalmanChannel, KalmanChannel, KalmanChannel]> = [];
  private leftHandChannels: Array<[KalmanChannel, KalmanChannel, KalmanChannel]> = [];
  private rightHandChannels: Array<[KalmanChannel, KalmanChannel, KalmanChannel]> = [];

  private ensureChannels(
    pool: Array<[KalmanChannel, KalmanChannel, KalmanChannel]>,
    count: number
  ) {
    while (pool.length < count) {
      pool.push([
        { x: 0, p: 1, initialized: false },
        { x: 0, p: 1, initialized: false },
        { x: 0, p: 1, initialized: false },
      ]);
    }
  }

  public reset(): void {
    this.bodyChannels = [];
    this.leftHandChannels = [];
    this.rightHandChannels = [];
  }

  private stepKalman(ch: KalmanChannel, measurement: number, q: number, r: number): number {
    if (!ch.initialized) {
      ch.x = measurement;
      ch.p = 1.0;
      ch.initialized = true;
      return measurement;
    }
    // Predict
    const pPred = ch.p + q;
    // Update
    const k = pPred / (pPred + r);
    ch.x = ch.x + k * (measurement - ch.x);
    ch.p = (1 - k) * pPred;
    return ch.x;
  }

  private filterList(
    points: LandmarkPoint[],
    pool: Array<[KalmanChannel, KalmanChannel, KalmanChannel]>,
    mode: SmoothingMode
  ): LandmarkPoint[] {
    if (mode === 'off' || points.length === 0) return points;

    // Process noise (Q) & measurement noise (R)
    const q = mode === 'kalman' ? 0.018 : 0.065;
    const r = mode === 'kalman' ? 0.14 : 0.045;

    this.ensureChannels(pool, points.length);
    return points.map((pt, idx) => {
      const ch = pool[idx];
      return {
        id: pt.id,
        x: Number(this.stepKalman(ch[0], pt.x, q, r).toFixed(4)),
        y: Number(this.stepKalman(ch[1], pt.y, q, r).toFixed(4)),
        z: Number(this.stepKalman(ch[2], pt.z, q, r).toFixed(4)),
        visibility: pt.visibility,
      };
    });
  }

  public smoothPose(points: LandmarkPoint[], mode: SmoothingMode): LandmarkPoint[] {
    return this.filterList(points, this.bodyChannels, mode);
  }

  public smoothLeftHand(points: LandmarkPoint[] | undefined, mode: SmoothingMode): LandmarkPoint[] | undefined {
    if (!points) return undefined;
    return this.filterList(points, this.leftHandChannels, mode);
  }

  public smoothRightHand(points: LandmarkPoint[] | undefined, mode: SmoothingMode): LandmarkPoint[] | undefined {
    if (!points) return undefined;
    return this.filterList(points, this.rightHandChannels, mode);
  }
}
