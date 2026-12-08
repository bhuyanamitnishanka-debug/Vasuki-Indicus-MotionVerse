import { DanceStylePreset, LandmarkPoint } from '../types/motion';

export const DANCE_STYLE_PRESETS: DanceStylePreset[] = [
  {
    id: 'tutting_locks',
    label: '90° Tutting & Robotic Locks',
    shortLabel: '90° Tutting Locks',
    youtubeId: 'dQw4w9WgXcQ',
    youtubeTitle: '90° Geometric Tutting & Isolation Drill',
    cueTimeSec: 0,
    focusMetric: 'STHIRA_90_LOCK Tolerance (±6°)',
    description:
      'Measures crisp 90-degree forearm geometry and zero-velocity robotic hitches across elbow and wrist axes.',
    targetAngles: {
      leftElbow: 90,
      rightElbow: 90,
      leftShoulder: 90,
      rightShoulder: 90,
    },
  },
  {
    id: 'leg_twist',
    label: 'High-Speed Footwork & Leg-Twist',
    shortLabel: 'Footwork & Leg-Twist',
    youtubeId: '5qap5aO4i9A',
    youtubeTitle: 'Rapid Foot-Twist & Pivot Cadence Lab',
    cueTimeSec: 0,
    focusMetric: 'Ankle-Twist Frequency & Knee Bend',
    description:
      'Tracks high-frequency ankle crossover pivots, knee flex stability, and lower-body angular velocity peaks.',
    targetAngles: {
      leftKnee: 148,
      rightKnee: 148,
      leftElbow: 112,
      rightElbow: 112,
    },
  },
  {
    id: 'aerial_inversion',
    label: '360° Aerial Inversion',
    shortLabel: '360° Aerial Inversion',
    youtubeId: 'jfKfPfyJRdk',
    youtubeTitle: 'Aerial Flip & Elevation Ratio Reference',
    cueTimeSec: 0,
    focusMetric: 'Utplavana Elevation & Hip Inversion',
    description:
      'Detects vertical center-of-mass launch elevation and hip-over-shoulder body inversion arcs.',
    targetAngles: {
      leftKnee: 115,
      rightKnee: 115,
      leftShoulder: 150,
      rightShoulder: 150,
    },
  },
  {
    id: 'smooth_waves',
    label: 'Smooth Waves',
    shortLabel: 'Smooth Waves',
    youtubeId: 'DWcJFNfaw9c',
    youtubeTitle: 'Sinusoidal Arm Wave & Spine Isolation',
    cueTimeSec: 0,
    focusMetric: 'Phase Continuity & Flow Velocity',
    description:
      'Monitors travelling sinusoidal phase waves from shoulder to elbow to wrist with low jerk transitions.',
    targetAngles: {
      leftElbow: 145,
      rightElbow: 145,
      leftShoulder: 85,
      rightShoulder: 85,
    },
  },
  {
    id: 'moonwalk_glides',
    label: 'Moonwalk Glides',
    shortLabel: 'Moonwalk Glides',
    youtubeId: '4xDzrJKXOOY',
    youtubeTitle: 'Heel-Toe Glide & Torso Counter-Lean',
    cueTimeSec: 0,
    focusMetric: 'Plantar-Dorsal Isolation & Balance',
    description:
      'Captures alternating knee lock/release cycles and steady upper-body counter-balance during floor glides.',
    targetAngles: {
      leftKnee: 170,
      rightKnee: 132,
      leftElbow: 120,
      rightElbow: 120,
    },
  },
  {
    id: 'classical_mudra',
    label: 'Classical Mudra & Puppetry (42-Hand)',
    shortLabel: 'Classical Mudra (42-Hand)',
    youtubeId: 'M7lc1UVf-VE',
    youtubeTitle: 'Classical Mudra & Finger-Tutting 75-Joint Lab',
    cueTimeSec: 0,
    focusMetric: '75-Joint Body + Dual-Hand Mudra Vectors',
    description:
      'Tracks 33 body landmarks plus 42 dual-hand finger joints for classical Mudras, puppetry, and finger-tutting.',
    targetAngles: {
      leftElbow: 95,
      rightElbow: 95,
      leftShoulder: 72,
      rightShoulder: 72,
    },
  },
];

export function extractYouTubeId(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (/^[a-zA-Z0-9_-]{11}$/.test(trimmed)) {
    return trimmed;
  }
  try {
    const url = new URL(trimmed.startsWith('http') ? trimmed : `https://${trimmed}`);
    if (url.hostname.includes('youtu.be')) {
      const id = url.pathname.replace('/', '').slice(0, 11);
      return /^[a-zA-Z0-9_-]{11}$/.test(id) ? id : null;
    }
    if (url.searchParams.has('v')) {
      const id = url.searchParams.get('v')?.slice(0, 11) ?? '';
      return /^[a-zA-Z0-9_-]{11}$/.test(id) ? id : null;
    }
    const parts = url.pathname.split('/').filter(Boolean);
    const embedIdx = parts.findIndex((p) => p === 'embed' || p === 'shorts' || p === 'live');
    if (embedIdx !== -1 && parts[embedIdx + 1]) {
      const id = parts[embedIdx + 1].slice(0, 11);
      return /^[a-zA-Z0-9_-]{11}$/.test(id) ? id : null;
    }
  } catch {
    return null;
  }
  return null;
}

function makePoint(id: number, x: number, y: number, z: number): LandmarkPoint {
  return {
    id,
    x: Number(x.toFixed(4)),
    y: Number(y.toFixed(4)),
    z: Number(z.toFixed(4)),
    visibility: 0.99,
  };
}

/**
 * Generates anatomically plausible 33 MediaPipe Pose landmarks (plus 21+21 hand landmarks)
 * in normalized [0..1] image coordinates for immediate interactive simulation and testing.
 */
export function generateProceduralPose(
  presetId: string,
  timeSec: number
): {
  landmarks: LandmarkPoint[];
  leftHand: LandmarkPoint[];
  rightHand: LandmarkPoint[];
} {
  // Base neutral standing pose centered at x=0.5, hip y=0.53
  let hipX = 0.5;
  let hipY = 0.54;
  let hipZ = 0.0;
  let torsoLeanX = 0;
  let bodySpin = 0;
  let flipAngle = 0;

  // Joint offset deltas
  let lShoulderX = 0.59;
  let lShoulderY = 0.31;
  let rShoulderX = 0.41;
  let rShoulderY = 0.31;

  let lElbowX = 0.67;
  let lElbowY = 0.42;
  let lElbowZ = -0.04;
  let rElbowX = 0.33;
  let rElbowY = 0.42;
  let rElbowZ = -0.04;

  let lWristX = 0.69;
  let lWristY = 0.52;
  let lWristZ = -0.08;
  let rWristX = 0.31;
  let rWristY = 0.52;
  let rWristZ = -0.08;

  let lHipX = 0.555;
  let lHipY = 0.54;
  let rHipX = 0.445;
  let rHipY = 0.54;

  let lKneeX = 0.565;
  let lKneeY = 0.72;
  let lKneeZ = -0.02;
  let rKneeX = 0.435;
  let rKneeY = 0.72;
  let rKneeZ = -0.02;

  let lAnkleX = 0.57;
  let lAnkleY = 0.89;
  let lAnkleZ = 0.0;
  let rAnkleX = 0.43;
  let rAnkleY = 0.89;
  let rAnkleZ = 0.0;

  if (presetId === 'tutting_locks') {
    // Alternating robotic 90-degree tutting frames with crisp stepped holds
    const stepPhase = Math.floor(timeSec * 1.4) % 4;
    const smoothStep = Math.sin(timeSec * Math.PI * 1.4);
    const isLocked = Math.abs(smoothStep) < 0.82;

    if (stepPhase === 0) {
      // Classic 90-deg box frame: upper arms horizontal, forearms straight up
      lElbowX = 0.69;
      lElbowY = 0.31;
      lWristX = 0.69;
      lWristY = 0.21;
      rElbowX = 0.31;
      rElbowY = 0.31;
      rWristX = 0.31;
      rWristY = 0.21;
    } else if (stepPhase === 1) {
      // Asymmetric 90-deg L-lock
      lElbowX = 0.69;
      lElbowY = 0.31;
      lWristX = 0.69;
      lWristY = 0.41;
      rElbowX = 0.31;
      rElbowY = 0.31;
      rWristX = 0.31;
      rWristY = 0.21;
    } else if (stepPhase === 2) {
      // Forearms forward Z-lock at 90 degrees
      lElbowX = 0.67;
      lElbowY = 0.31;
      lWristX = 0.59;
      lWristY = 0.31;
      lWristZ = -0.16;
      rElbowX = 0.33;
      rElbowY = 0.31;
      rWristX = 0.41;
      rWristY = 0.31;
      rWristZ = -0.16;
    } else {
      // Diagonal lock with 90-deg elbow hold
      lElbowX = 0.68;
      lElbowY = 0.32;
      lWristX = 0.68;
      lWristY = 0.22;
      rElbowX = 0.32;
      rElbowY = 0.32;
      rWristX = 0.32;
      rWristY = 0.42;
    }
    if (!isLocked) {
      hipX += Math.sin(timeSec * 9) * 0.006;
    }
    lKneeX = 0.57;
    rKneeX = 0.43;
  } else if (presetId === 'leg_twist') {
    // High-speed footwork & leg twist cadence
    const twist = Math.sin(timeSec * 7.5);
    const bounce = Math.abs(Math.sin(timeSec * 7.5)) * 0.025;
    hipY = 0.54 - bounce;
    hipX = 0.5 + Math.sin(timeSec * 3.75) * 0.035;
    lHipX = hipX + 0.055;
    rHipX = hipX - 0.055;

    lKneeX = hipX + 0.06 + twist * 0.055;
    rKneeX = hipX - 0.06 + twist * 0.055;
    lKneeY = 0.71 - Math.max(0, twist) * 0.04;
    rKneeY = 0.71 - Math.max(0, -twist) * 0.04;

    // Cross-over rapid foot-twists
    lAnkleX = hipX + 0.04 + twist * 0.095;
    rAnkleX = hipX - 0.04 - twist * 0.095;
    lAnkleZ = twist * 0.08;
    rAnkleZ = -twist * 0.08;
    lAnkleY = 0.88 - Math.abs(twist) * 0.04;
    rAnkleY = 0.88 - Math.abs(-twist) * 0.04;

    // Counter-swing arms
    lElbowX = hipX + 0.16 - twist * 0.03;
    lElbowY = 0.4 - bounce;
    lWristX = hipX + 0.14 - twist * 0.06;
    lWristY = 0.32 - bounce;
    rElbowX = hipX - 0.16 - twist * 0.03;
    rElbowY = 0.4 - bounce;
    rWristX = hipX - 0.14 - twist * 0.06;
    rWristY = 0.32 - bounce;
  } else if (presetId === 'aerial_inversion') {
    // Periodic 360-degree aerial tuck & inversion cycle every 3.2s
    const cycle = (timeSec % 3.2) / 3.2;
    if (cycle > 0.25 && cycle < 0.75) {
      const airT = (cycle - 0.25) / 0.5;
      const lift = Math.sin(airT * Math.PI) * 0.19;
      hipY = 0.54 - lift;
      flipAngle = airT * Math.PI * 2;
    } else {
      // Preparation crouch / landing absorb
      const prep = Math.sin(cycle * Math.PI * 4) * 0.03;
      hipY = 0.56 + Math.max(0, prep);
    }
    // Dynamic arms tucked/extended
    lElbowX = 0.65;
    lElbowY = hipY - 0.18;
    lWristX = 0.62;
    lWristY = hipY - 0.28;
    rElbowX = 0.35;
    rElbowY = hipY - 0.18;
    rWristX = 0.38;
    rWristY = hipY - 0.28;
    lKneeY = hipY + 0.15;
    rKneeY = hipY + 0.15;
    lAnkleY = hipY + 0.31;
    rAnkleY = hipY + 0.31;
  } else if (presetId === 'smooth_waves') {
    // Travelling sinusoidal wave from left hand -> shoulder -> spine -> right hand
    const w = timeSec * 3.0;
    torsoLeanX = Math.sin(w - 1.5) * 0.025;
    lShoulderY = 0.31 + Math.sin(w - 0.8) * 0.035;
    rShoulderY = 0.31 + Math.sin(w - 2.2) * 0.035;
    lElbowX = 0.68;
    lElbowY = 0.32 + Math.sin(w - 0.4) * 0.065;
    lWristX = 0.77;
    lWristY = 0.32 + Math.sin(w) * 0.085;
    rElbowX = 0.32;
    rElbowY = 0.32 + Math.sin(w - 2.6) * 0.065;
    rWristX = 0.23;
    rWristY = 0.32 + Math.sin(w - 3.0) * 0.085;
    hipX = 0.5 + Math.sin(w - 1.5) * 0.02;
  } else if (presetId === 'moonwalk_glides') {
    // Alternating plantar/dorsal glide cycle with counter-lean
    const g = timeSec * 2.6;
    const stride = Math.sin(g);
    const liftL = Math.max(0, Math.cos(g));
    const liftR = Math.max(0, -Math.cos(g));
    hipX = 0.5 + Math.sin(g * 0.5) * 0.05;
    torsoLeanX = -0.025;

    lKneeX = hipX + 0.055 + stride * 0.04;
    lKneeY = 0.71 - liftL * 0.045;
    lAnkleX = hipX + 0.05 + stride * 0.08;
    lAnkleY = 0.89 - liftL * 0.03;
    lAnkleZ = stride * 0.1;

    rKneeX = hipX - 0.055 - stride * 0.04;
    rKneeY = 0.71 - liftR * 0.045;
    rAnkleX = hipX - 0.05 - stride * 0.08;
    rAnkleY = 0.89 - liftR * 0.03;
    rAnkleZ = -stride * 0.1;

    lElbowX = hipX + 0.15;
    lElbowY = 0.41 + stride * 0.02;
    lWristX = hipX + 0.12;
    lWristY = 0.47 + stride * 0.04;
    lWristZ = -0.1;

    rElbowX = hipX - 0.15;
    rElbowY = 0.41 - stride * 0.02;
    rWristX = hipX - 0.12;
    rWristY = 0.47 - stride * 0.04;
    rWristZ = -0.1;
  } else if (presetId === 'classical_mudra') {
    const m = timeSec * 1.8;
    const sway = Math.sin(m) * 0.025;
    hipX = 0.5 + sway * 0.5;
    lShoulderX = 0.59 + sway * 0.4;
    rShoulderX = 0.41 + sway * 0.4;
    lElbowX = 0.67 + sway * 0.5;
    lElbowY = 0.38 + Math.sin(m) * 0.02;
    lWristX = 0.61 + Math.cos(m) * 0.04;
    lWristY = 0.30 + Math.sin(m * 2) * 0.02;
    lWristZ = -0.12;
    rElbowX = 0.33 + sway * 0.5;
    rElbowY = 0.38 - Math.sin(m) * 0.02;
    rWristX = 0.39 - Math.cos(m) * 0.04;
    rWristY = 0.30 - Math.sin(m * 2) * 0.02;
    rWristZ = -0.12;
    lKneeX = 0.59;
    rKneeX = 0.41;
    lKneeY = 0.72;
    rKneeY = 0.72;
  }

  // Head & torso base coordinates
  const shoulderCenterX = hipX + torsoLeanX;
  const shoulderCenterY = hipY - 0.23;
  const headX = shoulderCenterX + torsoLeanX * 0.4;
  const headY = shoulderCenterY - 0.11;

  // Build 33 MediaPipe Pose landmarks
  const raw: Array<[number, number, number]> = new Array(33).fill(null).map(() => [hipX, hipY, 0]);
  // Face (0-10)
  raw[0] = [headX, headY, -0.05];
  raw[1] = [headX + 0.015, headY - 0.015, -0.045];
  raw[2] = [headX + 0.022, headY - 0.015, -0.045];
  raw[3] = [headX + 0.03, headY - 0.014, -0.035];
  raw[4] = [headX - 0.015, headY - 0.015, -0.045];
  raw[5] = [headX - 0.022, headY - 0.015, -0.045];
  raw[6] = [headX - 0.03, headY - 0.014, -0.035];
  raw[7] = [headX + 0.042, headY - 0.005, 0.0];
  raw[8] = [headX - 0.042, headY - 0.005, 0.0];
  raw[9] = [headX + 0.016, headY + 0.02, -0.04];
  raw[10] = [headX - 0.016, headY + 0.02, -0.04];

  // Upper body (11-22) — Note MediaPipe convention: 11=left shoulder, 12=right shoulder
  raw[11] = [lShoulderX + torsoLeanX, lShoulderY, 0];
  raw[12] = [rShoulderX + torsoLeanX, rShoulderY, 0];
  raw[13] = [lElbowX, lElbowY, lElbowZ];
  raw[14] = [rElbowX, rElbowY, rElbowZ];
  raw[15] = [lWristX, lWristY, lWristZ];
  raw[16] = [rWristX, rWristY, rWristZ];
  raw[17] = [lWristX + 0.015, lWristY + 0.025, lWristZ - 0.01];
  raw[18] = [rWristX - 0.015, rWristY + 0.025, rWristZ - 0.01];
  raw[19] = [lWristX + 0.01, lWristY + 0.028, lWristZ - 0.015];
  raw[20] = [rWristX - 0.01, rWristY + 0.028, rWristZ - 0.015];
  raw[21] = [lWristX - 0.008, lWristY + 0.02, lWristZ - 0.02];
  raw[22] = [rWristX + 0.008, rWristY + 0.02, rWristZ - 0.02];

  // Lower body (23-32)
  raw[23] = [lHipX, lHipY, hipZ];
  raw[24] = [rHipX, rHipY, hipZ];
  raw[25] = [lKneeX, lKneeY, lKneeZ];
  raw[26] = [rKneeX, rKneeY, rKneeZ];
  raw[27] = [lAnkleX, lAnkleY, lAnkleZ];
  raw[28] = [rAnkleX, rAnkleY, rAnkleZ];
  raw[29] = [lAnkleX + 0.005, lAnkleY + 0.028, lAnkleZ + 0.03];
  raw[30] = [rAnkleX - 0.005, rAnkleY + 0.028, rAnkleZ + 0.03];
  raw[31] = [lAnkleX + 0.012, lAnkleY + 0.032, lAnkleZ - 0.05];
  raw[32] = [rAnkleX - 0.012, rAnkleY + 0.032, rAnkleZ - 0.05];

  // Apply aerial pitch inversion around hip center when in flip mode
  if (flipAngle !== 0) {
    const cosF = Math.cos(flipAngle);
    const sinF = Math.sin(flipAngle);
    for (let i = 0; i < raw.length; i++) {
      const dy = raw[i][1] - hipY;
      const dz = raw[i][2] - hipZ;
      raw[i][1] = hipY + dy * cosF - dz * sinF;
      raw[i][2] = hipZ + dy * sinF + dz * cosF;
    }
  }

  // Optional subtle Y-axis yaw
  if (bodySpin !== 0) {
    const cosY = Math.cos(bodySpin);
    const sinY = Math.sin(bodySpin);
    for (let i = 0; i < raw.length; i++) {
      const dx = raw[i][0] - hipX;
      const dz = raw[i][2] - hipZ;
      raw[i][0] = hipX + dx * cosY + dz * sinY;
      raw[i][2] = hipZ - dx * sinY + dz * cosY;
    }
  }

  const landmarks = raw.map(([x, y, z], idx) => makePoint(idx, x, y, z));

  const buildHand = (wrist: LandmarkPoint, sideSign: number): LandmarkPoint[] => {
    const pts: LandmarkPoint[] = [];
    for (let i = 0; i < 21; i++) {
      if (i === 0) {
        pts.push(makePoint(0, wrist.x, wrist.y, wrist.z));
      } else {
        const fingerIdx = Math.floor((i - 1) / 4); // 0..4
        const segIdx = ((i - 1) % 4) + 1; // 1..4
        const mudraWave =
          presetId === 'classical_mudra'
            ? Math.sin(timeSec * 3.2 + fingerIdx * 0.75) * 0.004 * segIdx
            : 0;
        const spread = (fingerIdx - 2) * 0.008 * sideSign + mudraWave * sideSign;
        const reach = segIdx * 0.011;
        pts.push(
          makePoint(
            i,
            wrist.x + spread,
            wrist.y - reach * (presetId === 'tutting_locks' || presetId === 'classical_mudra' ? 1 : -0.8) + mudraWave,
            wrist.z - 0.005 * segIdx
          )
        );
      }
    }
    return pts;
  };

  return {
    landmarks,
    leftHand: buildHand(landmarks[15], 1),
    rightHand: buildHand(landmarks[16], -1),
  };
}
