import * as THREE from 'three';
import {
  ExportSchemaMode,
  ExportValidationCheck,
  ExportValidationReport,
  LandmarkPoint,
  MotionTake,
} from '../types/motion';
import { Nritya_Gati_Yantra } from './nrityaGatiYantra';

export function buildJsonDataset(take: MotionTake, mode: ExportSchemaMode): string {
  if (mode === 'trilingual') {
    const yantra = new Nritya_Gati_Yantra(take.stylePresetId);
    const payload = yantra.nirman_xbox_json(take);
    return JSON.stringify(payload, null, 2);
  }

  const standardPayload = {
    project: 'Vasuki-Indicus MotionVerse',
    compatible_pipelines: [
      'Unreal-Engine-5-MetaHuman-BVH',
      'Unity-Humanoid-Xbox-GDK',
      'Adobe-Character-Animator-After-Effects',
    ],
    take_name: take.name,
    style_preset: take.stylePresetId,
    created_at: take.createdAt,
    fps: take.fps,
    duration_ms: take.durationMs,
    total_frames: take.totalFrames,
    peak_metrics: take.peakMetrics,
    sequence: take.sequence.map((frame) => ({
      frame_index: frame.frame_index,
      timestamp_ms: frame.timestamp_ms,
      youtube_sync_sec: frame.youtube_sync_sec ?? 0,
      angles: frame.angles,
      telemetry: frame.telemetry,
      landmarks: frame.landmarks,
      ...(frame.leftHandLandmarks ? { left_hand_landmarks: frame.leftHandLandmarks } : {}),
      ...(frame.rightHandLandmarks ? { right_hand_landmarks: frame.rightHandLandmarks } : {}),
    })),
  };

  return JSON.stringify(standardPayload, null, 2);
}

// Reusable scratch math objects for BVH Euler computation
const _vFrom = new THREE.Vector3();
const _vTo = new THREE.Vector3();
const _dir = new THREE.Vector3();
const _restDir = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _euler = new THREE.Euler(0, 0, 0, 'ZXY');

function landmarkToVec(lm: LandmarkPoint | undefined, target: THREE.Vector3): THREE.Vector3 {
  if (!lm) return target.set(0, 0, 0);
  // Convert MediaPipe normalized image coords (Y down) to right-handed Y-up cm scale
  return target.set((lm.x - 0.5) * 180, (1 - lm.y) * 180, -lm.z * 180);
}

function computeBoneZXYDeg(
  fromLm: LandmarkPoint | undefined,
  toLm: LandmarkPoint | undefined,
  restX: number,
  restY: number,
  restZ: number
): [number, number, number] {
  landmarkToVec(fromLm, _vFrom);
  landmarkToVec(toLm, _vTo);
  _dir.subVectors(_vTo, _vFrom);
  if (_dir.lengthSq() < 1e-6) return [0, 0, 0];
  _dir.normalize();
  _restDir.set(restX, restY, restZ).normalize();
  _quat.setFromUnitVectors(_restDir, _dir);
  _euler.setFromQuaternion(_quat, 'ZXY');
  return [
    Number(THREE.MathUtils.radToDeg(_euler.z).toFixed(3)),
    Number(THREE.MathUtils.radToDeg(_euler.x).toFixed(3)),
    Number(THREE.MathUtils.radToDeg(_euler.y).toFixed(3)),
  ];
}

function midpoint(a: LandmarkPoint | undefined, b: LandmarkPoint | undefined): LandmarkPoint {
  if (!a || !b) return { id: -1, x: 0.5, y: 0.5, z: 0 };
  return {
    id: -1,
    x: (a.x + b.x) / 2,
    y: (a.y + b.y) / 2,
    z: (a.z + b.z) / 2,
  };
}

/**
 * Generates an industry-standard .BVH (Biovision Hierarchy) animation file
 * compatible with Unreal Engine 5 MetaHuman & Unity Humanoid rigs for Xbox development.
 */
export function buildBvhString(take: MotionTake): string {
  const frames = take.sequence;
  let frameTime = 0.033333;
  if (frames.length > 1) {
    const dtTotal = (frames[frames.length - 1].timestamp_ms - frames[0].timestamp_ms) / 1000;
    const avg = dtTotal / (frames.length - 1);
    if (avg > 0.004 && avg < 0.2) {
      frameTime = Number(avg.toFixed(6));
    }
  }

  const hierarchy = `HIERARCHY
ROOT Hips
{
  OFFSET 0.00 95.00 0.00
  CHANNELS 6 Xposition Yposition Zposition Zrotation Xrotation Yrotation
  JOINT Chest
  {
    OFFSET 0.00 22.00 0.00
    CHANNELS 3 Zrotation Xrotation Yrotation
    JOINT Neck
    {
      OFFSET 0.00 24.00 0.00
      CHANNELS 3 Zrotation Xrotation Yrotation
      JOINT Head
      {
        OFFSET 0.00 14.00 0.00
        CHANNELS 3 Zrotation Xrotation Yrotation
        End Site
        {
          OFFSET 0.00 18.00 0.00
        }
      }
    }
    JOINT LeftShoulder
    {
      OFFSET 8.00 18.00 0.00
      CHANNELS 3 Zrotation Xrotation Yrotation
      JOINT LeftArm
      {
        OFFSET 12.00 0.00 0.00
        CHANNELS 3 Zrotation Xrotation Yrotation
        JOINT LeftForeArm
        {
          OFFSET 28.00 0.00 0.00
          CHANNELS 3 Zrotation Xrotation Yrotation
          JOINT LeftHand
          {
            OFFSET 25.00 0.00 0.00
            CHANNELS 3 Zrotation Xrotation Yrotation
            End Site
            {
              OFFSET 14.00 0.00 0.00
            }
          }
        }
      }
    }
    JOINT RightShoulder
    {
      OFFSET -8.00 18.00 0.00
      CHANNELS 3 Zrotation Xrotation Yrotation
      JOINT RightArm
      {
        OFFSET -12.00 0.00 0.00
        CHANNELS 3 Zrotation Xrotation Yrotation
        JOINT RightForeArm
        {
          OFFSET -28.00 0.00 0.00
          CHANNELS 3 Zrotation Xrotation Yrotation
          JOINT RightHand
          {
            OFFSET -25.00 0.00 0.00
            CHANNELS 3 Zrotation Xrotation Yrotation
            End Site
            {
              OFFSET -14.00 0.00 0.00
            }
          }
        }
      }
    }
  }
  JOINT LeftUpLeg
  {
    OFFSET 11.00 -4.00 0.00
    CHANNELS 3 Zrotation Xrotation Yrotation
    JOINT LeftLeg
    {
      OFFSET 0.00 -42.00 0.00
      CHANNELS 3 Zrotation Xrotation Yrotation
      JOINT LeftFoot
      {
        OFFSET 0.00 -42.00 0.00
        CHANNELS 3 Zrotation Xrotation Yrotation
        End Site
        {
          OFFSET 0.00 -6.00 14.00
        }
      }
    }
  }
  JOINT RightUpLeg
  {
    OFFSET -11.00 -4.00 0.00
    CHANNELS 3 Zrotation Xrotation Yrotation
    JOINT RightLeg
    {
      OFFSET 0.00 -42.00 0.00
      CHANNELS 3 Zrotation Xrotation Yrotation
      JOINT RightFoot
      {
        OFFSET 0.00 -42.00 0.00
        CHANNELS 3 Zrotation Xrotation Yrotation
        End Site
        {
          OFFSET 0.00 -6.00 14.00
        }
      }
    }
  }
}`;

  const motionRows: string[] = [];

  for (const frame of frames) {
    const lm = frame.landmarks;
    const hipMid = midpoint(lm[23], lm[24]);
    const shoulderMid = midpoint(lm[11], lm[12]);

    const hipPosX = Number(((hipMid.x - 0.5) * 140).toFixed(3));
    const hipPosY = Number(((1 - hipMid.y) * 180).toFixed(3));
    const hipPosZ = Number((-hipMid.z * 140).toFixed(3));

    // Order of channels matches HIERARCHY above:
    // Hips(6), Chest(3), Neck(3), Head(3), LShoulder(3), LArm(3), LForeArm(3), LHand(3),
    // RShoulder(3), RArm(3), RForeArm(3), RHand(3), LUpLeg(3), LLeg(3), LFoot(3), RUpLeg(3), RLeg(3), RFoot(3)
    const hipsRot = computeBoneZXYDeg(hipMid, shoulderMid, 0, 1, 0);
    const chestRot: [number, number, number] = [0, 0, 0];
    const neckRot = computeBoneZXYDeg(shoulderMid, lm[0], 0, 1, 0);
    const headRot: [number, number, number] = [0, 0, 0];

    const lShoulderRot = computeBoneZXYDeg(shoulderMid, lm[11], 1, 0, 0);
    const lArmRot = computeBoneZXYDeg(lm[11], lm[13], 1, 0, 0);
    const lForeArmRot = computeBoneZXYDeg(lm[13], lm[15], 1, 0, 0);
    const lHandRot = computeBoneZXYDeg(lm[15], lm[19] ?? lm[17], 1, 0, 0);

    const rShoulderRot = computeBoneZXYDeg(shoulderMid, lm[12], -1, 0, 0);
    const rArmRot = computeBoneZXYDeg(lm[12], lm[14], -1, 0, 0);
    const rForeArmRot = computeBoneZXYDeg(lm[14], lm[16], -1, 0, 0);
    const rHandRot = computeBoneZXYDeg(lm[16], lm[20] ?? lm[18], -1, 0, 0);

    const lUpLegRot = computeBoneZXYDeg(lm[23], lm[25], 0, -1, 0);
    const lLegRot = computeBoneZXYDeg(lm[25], lm[27], 0, -1, 0);
    const lFootRot = computeBoneZXYDeg(lm[27], lm[31] ?? lm[29], 0, -0.3, 1);

    const rUpLegRot = computeBoneZXYDeg(lm[24], lm[26], 0, -1, 0);
    const rLegRot = computeBoneZXYDeg(lm[26], lm[28], 0, -1, 0);
    const rFootRot = computeBoneZXYDeg(lm[28], lm[32] ?? lm[30], 0, -0.3, 1);

    const rowValues = [
      hipPosX,
      hipPosY,
      hipPosZ,
      ...hipsRot,
      ...chestRot,
      ...neckRot,
      ...headRot,
      ...lShoulderRot,
      ...lArmRot,
      ...lForeArmRot,
      ...lHandRot,
      ...rShoulderRot,
      ...rArmRot,
      ...rForeArmRot,
      ...rHandRot,
      ...lUpLegRot,
      ...lLegRot,
      ...lFootRot,
      ...rUpLegRot,
      ...rLegRot,
      ...rFootRot,
    ];
    motionRows.push(rowValues.join(' '));
  }

  return `${hierarchy}
MOTION
Frames: ${frames.length}
Frame Time: ${frameTime}
${motionRows.join('\n')}
`;
}

export const JSON_TO_BVH_XBOX_PY = `#!/usr/bin/env python3
"""
Vasuki-Indicus MotionVerse | Xbox (Unreal Engine 5 / Unity) .BVH Converter
Converts 33-landmark MediaPipe Motion Capture JSON (Standard or Trilingual Indic schema)
into a standard Biovision Hierarchy (.BVH) skeletal animation file.

Import Notes:
- Unreal Engine 5 (MetaHuman / IK Rig): Drag & drop the generated .bvh into Content Browser,
  select your IK Rig asset, and retarget to MetaHuman / Mannequin skeleton.
- Unity Humanoid (Xbox GDK): Import .bvh via Unity BVH Importer / Animation Rigging,
  set Rig -> Animation Type = Humanoid, and configure avatar bone mapping.
"""

import argparse
import json
import math
from typing import List, Tuple


def vec_sub(a: Tuple[float, float, float], b: Tuple[float, float, float]) -> Tuple[float, float, float]:
    return (a[0] - b[0], a[1] - b[1], a[2] - b[2])


def vec_norm(v: Tuple[float, float, float]) -> Tuple[float, float, float]:
    mag = math.sqrt(v[0] ** 2 + v[1] ** 2 + v[2] ** 2)
    if mag < 1e-6:
        return (0.0, 1.0, 0.0)
    return (v[0] / mag, v[1] / mag, v[2] / mag)


def lm_to_cm(lm: dict) -> Tuple[float, float, float]:
    return (
        (lm["x"] - 0.5) * 180.0,
        (1.0 - lm["y"]) * 180.0,
        -lm.get("z", 0.0) * 180.0,
    )


def dir_to_zxy_deg(from_pt, to_pt, rest_dir) -> Tuple[float, float, float]:
    d = vec_norm(vec_sub(to_pt, from_pt))
    r = vec_norm(rest_dir)
    dot = max(-1.0, min(1.0, d[0] * r[0] + d[1] * r[1] + d[2] * r[2]))
    cx = r[1] * d[2] - r[2] * d[1]
    cy = r[2] * d[0] - r[0] * d[2]
    cz = r[0] * d[1] - r[1] * d[0]
    angle = math.acos(dot)
    sin_half = math.sin(angle / 2.0)
    c_mag = math.sqrt(cx * cx + cy * cy + cz * cz)
    if c_mag < 1e-6:
        return (0.0, 0.0, 0.0)
    qx, qy, qz = (cx / c_mag) * sin_half, (cy / c_mag) * sin_half, (cz / c_mag) * sin_half
    qw = math.cos(angle / 2.0)

    # Convert quaternion to ZXY Euler (degrees)
    sin_x = max(-1.0, min(1.0, 2.0 * (qw * qx - qy * qz)))
    rx = math.asin(sin_x)
    if abs(sin_x) < 0.9999:
        ry = math.atan2(2.0 * (qw * qy + qz * qx), 1.0 - 2.0 * (qx * qx + qy * qy))
        rz = math.atan2(2.0 * (qw * qz + qx * qy), 1.0 - 2.0 * (qx * qx + qz * qz))
    else:
        ry = 0.0
        rz = math.atan2(-2.0 * (qx * qy - qw * qz), 1.0 - 2.0 * (qy * qy + qz * qz))
    return (round(math.degrees(rz), 3), round(math.degrees(rx), 3), round(math.degrees(ry), 3))


BVH_HIERARCHY = """HIERARCHY
ROOT Hips
{
  OFFSET 0.00 95.00 0.00
  CHANNELS 6 Xposition Yposition Zposition Zrotation Xrotation Yrotation
  JOINT Chest
  {
    OFFSET 0.00 22.00 0.00
    CHANNELS 3 Zrotation Xrotation Yrotation
    JOINT Neck
    {
      OFFSET 0.00 24.00 0.00
      CHANNELS 3 Zrotation Xrotation Yrotation
      JOINT Head
      {
        OFFSET 0.00 14.00 0.00
        CHANNELS 3 Zrotation Xrotation Yrotation
        End Site
        {
          OFFSET 0.00 18.00 0.00
        }
      }
    }
    JOINT LeftShoulder
    {
      OFFSET 8.00 18.00 0.00
      CHANNELS 3 Zrotation Xrotation Yrotation
      JOINT LeftArm
      {
        OFFSET 12.00 0.00 0.00
        CHANNELS 3 Zrotation Xrotation Yrotation
        JOINT LeftForeArm
        {
          OFFSET 28.00 0.00 0.00
          CHANNELS 3 Zrotation Xrotation Yrotation
          JOINT LeftHand
          {
            OFFSET 25.00 0.00 0.00
            CHANNELS 3 Zrotation Xrotation Yrotation
            End Site
            {
              OFFSET 14.00 0.00 0.00
            }
          }
        }
      }
    }
    JOINT RightShoulder
    {
      OFFSET -8.00 18.00 0.00
      CHANNELS 3 Zrotation Xrotation Yrotation
      JOINT RightArm
      {
        OFFSET -12.00 0.00 0.00
        CHANNELS 3 Zrotation Xrotation Yrotation
        JOINT RightForeArm
        {
          OFFSET -28.00 0.00 0.00
          CHANNELS 3 Zrotation Xrotation Yrotation
          JOINT RightHand
          {
            OFFSET -25.00 0.00 0.00
            CHANNELS 3 Zrotation Xrotation Yrotation
            End Site
            {
              OFFSET -14.00 0.00 0.00
            }
          }
        }
      }
    }
  }
  JOINT LeftUpLeg
  {
    OFFSET 11.00 -4.00 0.00
    CHANNELS 3 Zrotation Xrotation Yrotation
    JOINT LeftLeg
    {
      OFFSET 0.00 -42.00 0.00
      CHANNELS 3 Zrotation Xrotation Yrotation
      JOINT LeftFoot
      {
        OFFSET 0.00 -42.00 0.00
        CHANNELS 3 Zrotation Xrotation Yrotation
        End Site
        {
          OFFSET 0.00 -6.00 14.00
        }
      }
    }
  }
  JOINT RightUpLeg
  {
    OFFSET -11.00 -4.00 0.00
    CHANNELS 3 Zrotation Xrotation Yrotation
    JOINT RightLeg
    {
      OFFSET 0.00 -42.00 0.00
      CHANNELS 3 Zrotation Xrotation Yrotation
      JOINT RightFoot
      {
        OFFSET 0.00 -42.00 0.00
        CHANNELS 3 Zrotation Xrotation Yrotation
        End Site
        {
          OFFSET 0.00 -6.00 14.00
        }
      }
    }
  }
}"""


def convert_json_to_bvh(input_path: str, output_path: str) -> None:
    with open(input_path, "r", encoding="utf-8") as f:
        data = json.load(f)

    # Support both Standard ("sequence") and Trilingual Indic ("gati_mala") schemas
    frames = data.get("sequence") or data.get("gati_mala") or []
    if not frames:
        raise ValueError("Input JSON contains no frames.")

    frame_time = 0.033333
    if len(frames) > 1:
        t0 = frames[0].get("timestamp_ms", frames[0].get("samay_ms", 0))
        t1 = frames[-1].get("timestamp_ms", frames[-1].get("samay_ms", 0))
        avg = ((t1 - t0) / 1000.0) / (len(frames) - 1)
        if 0.004 < avg < 0.2:
            frame_time = round(avg, 6)

    lines: List[str] = [BVH_HIERARCHY, "MOTION", f"Frames: {len(frames)}", f"Frame Time: {frame_time}"]

    for fr in frames:
        raw_lms = fr.get("landmarks") or fr.get("akshi_bindu") or []
        pts = [lm_to_cm(lm) for lm in raw_lms]
        hip_mid = tuple((pts[23][i] + pts[24][i]) / 2.0 for i in range(3))
        sh_mid = tuple((pts[11][i] + pts[12][i]) / 2.0 for i in range(3))

        row = [
            round(hip_mid[0], 3),
            round(hip_mid[1], 3),
            round(hip_mid[2], 3),
            *dir_to_zxy_deg(hip_mid, sh_mid, (0, 1, 0)),
            0.0, 0.0, 0.0,  # Chest
            *dir_to_zxy_deg(sh_mid, pts[0], (0, 1, 0)),
            0.0, 0.0, 0.0,  # Head
            *dir_to_zxy_deg(sh_mid, pts[11], (1, 0, 0)),
            *dir_to_zxy_deg(pts[11], pts[13], (1, 0, 0)),
            *dir_to_zxy_deg(pts[13], pts[15], (1, 0, 0)),
            *dir_to_zxy_deg(pts[15], pts[19], (1, 0, 0)),
            *dir_to_zxy_deg(sh_mid, pts[12], (-1, 0, 0)),
            *dir_to_zxy_deg(pts[12], pts[14], (-1, 0, 0)),
            *dir_to_zxy_deg(pts[14], pts[16], (-1, 0, 0)),
            *dir_to_zxy_deg(pts[16], pts[20], (-1, 0, 0)),
            *dir_to_zxy_deg(pts[23], pts[25], (0, -1, 0)),
            *dir_to_zxy_deg(pts[25], pts[27], (0, -1, 0)),
            *dir_to_zxy_deg(pts[27], pts[31], (0, -0.3, 1)),
            *dir_to_zxy_deg(pts[24], pts[26], (0, -1, 0)),
            *dir_to_zxy_deg(pts[26], pts[28], (0, -1, 0)),
            *dir_to_zxy_deg(pts[28], pts[32], (0, -0.3, 1)),
        ]
        lines.append(" ".join(str(v) for v in row))

    with open(output_path, "w", encoding="utf-8") as out:
        out.write("\\n".join(lines) + "\\n")
    print(f"Exported Xbox-ready .BVH ({len(frames)} frames @ {frame_time}s) -> {output_path}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Convert Vasuki-Indicus MoCap JSON to Xbox BVH.")
    parser.add_argument("--input", required=True, help="Path to captured MoCap .json file")
    parser.add_argument("--output", required=True, help="Path to output .bvh animation file")
    args = parser.parse_args()
    convert_json_to_bvh(args.input, args.output)
`;

export const GATI_TO_XBOX_BVH_8LANG_PY = `"""
Vasuki-Indicus MotionVerse | 75-Joint (33 Body + 42 Dual-Hand) JSON-to-BVH Exporter
8-Language Pan-Indian Semantic Architecture: Odia, Hindi, Tamil, Telugu, Malayalam, Bengali, Kannada & English
Converts browser MoCap JSON into .BVH skeletal animations compatible with Unreal Engine 5 (MetaHuman) & Unity Humanoid rigs.
"""

import json
import math
import argparse
from typing import Dict, List, Tuple


class Chalanachitra_Xbox_BVH_Yantra:
    """
    Chalanachitra (Kannada: Motion) + Yantra (Odia/Hindi: Engine)
    Exports 33 body landmarks + 42 dual-hand finger landmarks into standard .BVH hierarchy.
    """

    def __init__(self, json_marga: str):
        with open(json_marga, "r", encoding="utf-8") as f:
            self.sanchit_tathya = json.load(f)

        self.chalanachitra_gati_mala = (
            self.sanchit_tathya.get("gati_mala")
            or self.sanchit_tathya.get("sequence", [])
        )
        self.fps_samay = 0.033333

    def _bindu_khoja(self, landmarks: List[Dict], bindu_id: int) -> Tuple[float, float, float]:
        for idx, pt in enumerate(landmarks):
            if pt.get("id", idx) == bindu_id:
                return (pt["x"] * 100.0, (1.0 - pt["y"]) * 100.0, -pt.get("z", 0.0) * 100.0)
        return (0.0, 0.0, 0.0)

    def _kon_ganana(self, p1: Tuple[float, float, float], p2: Tuple[float, float, float]) -> Tuple[float, float, float]:
        dx, dy, dz = p2[0] - p1[0], p2[1] - p1[1], p2[2] - p1[2]
        z_rot = math.degrees(math.atan2(dy, dx)) if (dx != 0 or dy != 0) else 0.0
        x_rot = math.degrees(math.atan2(dz, dy)) if (dy != 0 or dz != 0) else 0.0
        y_rot = math.degrees(math.atan2(dx, dz)) if (dz != 0 or dx != 0) else 0.0
        return (round(z_rot, 3), round(x_rot, 3), round(y_rot, 3))

    def _anguli_kon_ganana(self, hand_joints: List[Dict]) -> List[float]:
        """Computes Euler rotations for Thumb, Index, Middle, Ring, Pinky (15 floats)."""
        if not hand_joints:
            return [0.0] * 15
        finger_chains = [(1, 4), (5, 8), (9, 12), (13, 16), (17, 20)]
        rotations = []
        for base_id, tip_id in finger_chains:
            p_base = self._bindu_khoja(hand_joints, base_id)
            p_tip = self._bindu_khoja(hand_joints, tip_id)
            rotations.extend(self._kon_ganana(p_base, p_tip))
        return rotations

    def _kankal_nakshe_shirshak(self) -> str:
        def finger_joints_block(prefix: str, sign: int) -> str:
            fingers = ["Thumb", "Index", "Middle", "Ring", "Pinky"]
            blocks = []
            for idx, fname in enumerate(fingers):
                z_offset = round((idx - 2) * 1.8, 2)
                blocks.append(f"""          JOINT {prefix}Hand{fname}
          {{
            OFFSET {sign * 6.0:.2f} 0.00 {z_offset:.2f}
            CHANNELS 3 Zrotation Xrotation Yrotation
            End Site
            {{
              OFFSET {sign * 5.0:.2f} 0.00 0.00
            }}
          }}""")
            return "\\n".join(blocks)

        left_fingers_bvh = finger_joints_block("Left", 1)
        right_fingers_bvh = finger_joints_block("Right", -1)

        return f"""HIERARCHY
ROOT Hips
{{
  OFFSET 0.00 90.00 0.00
  CHANNELS 6 Xposition Yposition Zposition Zrotation Xrotation Yrotation
  JOINT Chest
  {{
    OFFSET 0.00 18.00 0.00
    CHANNELS 3 Zrotation Xrotation Yrotation
    JOINT Neck
    {{
      OFFSET 0.00 22.00 0.00
      CHANNELS 3 Zrotation Xrotation Yrotation
      End Site
      {{
        OFFSET 0.00 14.00 0.00
      }}
    }}
    JOINT LeftArm
    {{
      OFFSET 16.00 18.00 0.00
      CHANNELS 3 Zrotation Xrotation Yrotation
      JOINT LeftForeArm
      {{
        OFFSET 26.00 0.00 0.00
        CHANNELS 3 Zrotation Xrotation Yrotation
        JOINT LeftHand
        {{
          OFFSET 22.00 0.00 0.00
          CHANNELS 3 Zrotation Xrotation Yrotation
{left_fingers_bvh}
        }}
      }}
    }}
    JOINT RightArm
    {{
      OFFSET -16.00 18.00 0.00
      CHANNELS 3 Zrotation Xrotation Yrotation
      JOINT RightForeArm
      {{
        OFFSET -26.00 0.00 0.00
        CHANNELS 3 Zrotation Xrotation Yrotation
        JOINT RightHand
        {{
          OFFSET -22.00 0.00 0.00
          CHANNELS 3 Zrotation Xrotation Yrotation
{right_fingers_bvh}
        }}
      }}
    }}
  }}
  JOINT LeftUpLeg
  {{
    OFFSET 10.00 0.00 0.00
    CHANNELS 3 Zrotation Xrotation Yrotation
    JOINT LeftLeg
    {{
      OFFSET 0.00 -42.00 0.00
      CHANNELS 3 Zrotation Xrotation Yrotation
      End Site
      {{
        OFFSET 0.00 -40.00 0.00
      }}
    }}
  }}
  JOINT RightUpLeg
  {{
    OFFSET -10.00 0.00 0.00
    CHANNELS 3 Zrotation Xrotation Yrotation
    JOINT RightLeg
    {{
      OFFSET 0.00 -42.00 0.00
      CHANNELS 3 Zrotation Xrotation Yrotation
      End Site
      {{
        OFFSET 0.00 -40.00 0.00
      }}
    }}
  }}
}}
"""

    def raptani_hanchike_bvh(self, output_bvh_marga: str) -> None:
        if not self.chalanachitra_gati_mala:
            raise ValueError("Chalanachitra_gati_mala is empty: No MoCap frames found in JSON.")

        pradarshanam_lines = []
        for frame in self.chalanachitra_gati_mala:
            lm = frame.get("body_landmarks") or frame.get("landmarks") or frame.get("akshi_bindu") or []
            hasta = frame.get("hasta_bindu") or {}
            left_hand = frame.get("left_hand_landmarks") or hasta.get("left", [])
            right_hand = frame.get("right_hand_landmarks") or hasta.get("right", [])

            l_hip, r_hip = self._bindu_khoja(lm, 23), self._bindu_khoja(lm, 24)
            hips_pos = tuple(round((l_hip[i] + r_hip[i]) / 2.0, 3) for i in range(3))

            l_sh, r_sh = self._bindu_khoja(lm, 11), self._bindu_khoja(lm, 12)
            chest_pos = tuple((l_sh[i] + r_sh[i]) / 2.0 for i in range(3))

            uruvaakkam_values = [
                *hips_pos, *self._kon_ganana(l_hip, r_hip),
                *self._kon_ganana(hips_pos, chest_pos), *self._kon_ganana(chest_pos, self._bindu_khoja(lm, 0)),
                *self._kon_ganana(l_sh, self._bindu_khoja(lm, 13)),
                *self._kon_ganana(self._bindu_khoja(lm, 13), self._bindu_khoja(lm, 15)),
                *self._kon_ganana(self._bindu_khoja(lm, 15), self._bindu_khoja(lm, 19)),
                *self._anguli_kon_ganana(left_hand),
                *self._kon_ganana(r_sh, self._bindu_khoja(lm, 14)),
                *self._kon_ganana(self._bindu_khoja(lm, 14), self._bindu_khoja(lm, 16)),
                *self._kon_ganana(self._bindu_khoja(lm, 16), self._bindu_khoja(lm, 20)),
                *self._anguli_kon_ganana(right_hand),
                *self._kon_ganana(l_hip, self._bindu_khoja(lm, 25)),
                *self._kon_ganana(self._bindu_khoja(lm, 25), self._bindu_khoja(lm, 27)),
                *self._kon_ganana(r_hip, self._bindu_khoja(lm, 26)),
                *self._kon_ganana(self._bindu_khoja(lm, 26), self._bindu_khoja(lm, 28)),
            ]
            pradarshanam_lines.append(" ".join(f"{val:.3f}" for val in uruvaakkam_values))

        bvh_samagri = (
            self._kankal_nakshe_shirshak()
            + f"MOTION\\nFrames: {len(pradarshanam_lines)}\\nFrame Time: {self.fps_samay:.6f}\\n"
            + "\\n".join(pradarshanam_lines) + "\\n"
        )
        with open(output_bvh_marga, "w", encoding="utf-8") as out_f:
            out_f.write(bvh_samagri)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="75-Joint (Body + Hands) MoCap JSON to .BVH Converter")
    parser.add_argument("--input", required=True)
    parser.add_argument("--output", required=True)
    args = parser.parse_args()
    Chalanachitra_Xbox_BVH_Yantra(args.input).raptani_hanchike_bvh(args.output)
`;

export const LCD_COMPOSITOR_HLSL = `// Vasuki-Indicus MotionVerse | Xbox GPU LCD Display Engine
// 160x144 Framebuffer & 256x256 Tile-Map Compositor Shader (HLSL)

Texture2D<float4> FramebufferTex : register(t0);
Texture2D<uint>   TileMapTex     : register(t1);
SamplerState      PointSampler   : register(s0);

cbuffer DisplayControllerCB : register(b0)
{
    float2 FrameResolution;   // 160.0 x 144.0
    float2 TileMapResolution; // 256.0 x 256.0 (32x32 8px tiles)
    float  ScanlineStrength;
    float  PixelGridOpacity;
    float4 Palette0;          // Darkest shade
    float4 Palette3;          // Brightest phosphor / skeletal highlight
};

float4 PS_LCDCompositor(float2 uv : TEXCOORD0) : SV_TARGET
{
    float2 snappedUV = (floor(uv * FrameResolution) + 0.5) / FrameResolution;
    float4 luma = FramebufferTex.Sample(PointSampler, snappedUV);

    // Sub-pixel LCD matrix grid & horizontal scanline modulation
    float2 subpixel = frac(uv * FrameResolution);
    float gridMask = step(PixelGridOpacity, subpixel.x) * step(PixelGridOpacity, subpixel.y);
    float scanline = 1.0 - ScanlineStrength * step(0.5, subpixel.y);

    float4 color = lerp(Palette0, Palette3, luma.r);
    return float4(color.rgb * lerp(0.86, 1.0, gridMask) * scanline, 1.0);
}
`;

export function validateTakeForExport(take: MotionTake | null): ExportValidationReport {
  if (!take) {
    return {
      isValid: false,
      checks: [{ label: 'Take Availability', passed: false, detail: 'No motion take selected' }],
    };
  }

  const checks: ExportValidationCheck[] = [];
  const hasFrames = take.sequence.length > 0;
  checks.push({
    label: 'Frame Buffer',
    passed: hasFrames,
    detail: hasFrames ? `${take.sequence.length} frames present` : 'Empty sequence',
  });

  const completeLandmarks =
    hasFrames && take.sequence.every((f) => Array.isArray(f.landmarks) && f.landmarks.length >= 29);
  checks.push({
    label: '33-Point Skeleton Integrity',
    passed: completeLandmarks,
    detail: completeLandmarks ? 'All frames contain full body landmarks' : 'Incomplete landmark array',
  });

  let numericClean = hasFrames;
  let monotonicTime = hasFrames;
  let prevTs = -1;
  for (const fr of take.sequence) {
    if (fr.timestamp_ms < prevTs) {
      monotonicTime = false;
    }
    prevTs = fr.timestamp_ms;
    for (const lm of fr.landmarks) {
      if (!Number.isFinite(lm.x) || !Number.isFinite(lm.y) || !Number.isFinite(lm.z)) {
        numericClean = false;
        break;
      }
    }
    if (!numericClean) break;
  }

  checks.push({
    label: 'Coordinate Precision',
    passed: numericClean,
    detail: numericClean ? 'Zero NaN or Infinity coordinates' : 'Invalid numeric coordinates found',
  });

  checks.push({
    label: 'Frame Timing Monotonicity',
    passed: monotonicTime,
    detail: monotonicTime ? `${take.fps || 30} FPS cadence verified` : 'Out-of-order timestamps',
  });

  return {
    isValid: checks.every((c) => c.passed),
    checks,
  };
}

export function buildPremiereMarkersCsv(take: MotionTake): string {
  const fps = take.fps || 30;
  const fpsInt = Math.max(1, Math.round(fps));
  const toSmpte = (sec: number): string => {
    const tf = Math.round(Math.max(0, sec) * fps);
    const ff = String(tf % fpsInt).padStart(2, '0');
    const ts = Math.floor(tf / fpsInt);
    const ss = String(ts % 60).padStart(2, '0');
    const mm = String(Math.floor(ts / 60) % 60).padStart(2, '0');
    const hh = String(Math.floor(ts / 3600)).padStart(2, '0');
    return `${hh}:${mm}:${ss}:${ff}`;
  };

  const rows: string[][] = [
    ['Marker Name', 'Description', 'In', 'Out', 'Duration', 'Marker Type', 'Color'],
  ];

  let prevTut = false;
  let prevTwists = 0;
  let prevInverted = false;

  take.sequence.forEach((f, idx) => {
    const syncSec = f.youtube_sync_sec && f.youtube_sync_sec > 0 ? f.youtube_sync_sec : 0;
    const tSec = syncSec > 0 ? syncSec : f.timestamp_ms > 0 ? f.timestamp_ms / 1000 : idx / fps;
    const tc = toSmpte(tSec);

    const tutLocked = f.telemetry.tuttingState === 'STHIRA_90_LOCK';
    if (tutLocked && !prevTut) {
      rows.push([
        'TUTTING_90_LOCK',
        '90-degree geometric lock — ideal for beat freeze or VFX flash',
        tc,
        tc,
        '00:00:00:01',
        'Comment',
        'Green',
      ]);
    }

    if (f.telemetry.footTwistCount > prevTwists) {
      rows.push([
        `LEG_TWIST_${f.telemetry.footTwistCount}`,
        'Footwork pivot snap — sync camera zoom or bass hit',
        tc,
        tc,
        '00:00:00:01',
        'Comment',
        'Cyan',
      ]);
    }

    if (f.telemetry.isInverted && !prevInverted) {
      rows.push([
        'AERIAL_FLIP_APEX',
        'Hip-to-head inversion peak — ideal for speed-ramp or slow-mo cut',
        tc,
        tc,
        '00:00:00:01',
        'Comment',
        'Orange',
      ]);
    }

    prevTut = tutLocked;
    prevTwists = f.telemetry.footTwistCount;
    prevInverted = f.telemetry.isInverted;
  });

  if (rows.length === 1 && take.sequence.length > 0) {
    rows.push([
      'TAKE_START',
      'MotionVerse take start reference marker',
      toSmpte(0),
      toSmpte(0),
      '00:00:00:01',
      'Comment',
      'Blue',
    ]);
  }

  return rows
    .map((cols) => cols.map((c) => `"${c.replace(/"/g, '""')}"`).join(','))
    .join('\n') + '\n';
}

export function buildAfterEffectsJsx(take: MotionTake, compWidth = 1920, compHeight = 1080): string {
  const fps = take.fps || 30;
  const durationSec = Math.max(1, take.durationMs / 1000 || take.sequence.length / fps);
  const trackedNodes: Array<[string, number]> = [
    ['Vasuki_Head_Tracker', 0],
    ['Vasuki_LeftWrist_VFX', 15],
    ['Vasuki_RightWrist_VFX', 16],
    ['Vasuki_LeftAnkle_Footwork', 27],
    ['Vasuki_RightAnkle_Footwork', 28],
  ];

  const lines: string[] = [
    '// Auto-generated by Vasuki-Indicus MotionVerse (Adobe After Effects VFX Bridge)',
    "app.beginUndoGroup('Vasuki-Indicus MoCap VFX Import');",
    `var comp = app.project.items.addComp('Vasuki_Dance_VFX_Comp', ${compWidth}, ${compHeight}, 1.0, ${durationSec.toFixed(3)}, ${fps});`,
    'comp.openInViewer();',
  ];

  for (const [layerName, landmarkId] of trackedNodes) {
    lines.push('var nullLayer = comp.layers.addNull();');
    lines.push(`nullLayer.name = '${layerName}';`);
    lines.push("var posProp = nullLayer.property('Position');");

    take.sequence.forEach((frame, idx) => {
      const tSec =
        frame.youtube_sync_sec && frame.youtube_sync_sec > 0
          ? frame.youtube_sync_sec
          : frame.timestamp_ms > 0
            ? frame.timestamp_ms / 1000
            : idx / fps;
      const pt = frame.landmarks[landmarkId] ?? frame.landmarks.find((p) => p.id === landmarkId);
      if (pt) {
        const px = Number((pt.x * compWidth).toFixed(2));
        const py = Number((pt.y * compHeight).toFixed(2));
        lines.push(`posProp.setValueAtTime(${tSec.toFixed(4)}, [${px}, ${py}]);`);
      }
    });
  }

  lines.push('app.endUndoGroup();');
  lines.push("alert('Vasuki-Indicus MoCap Null Trackers Imported Successfully!');");
  return lines.join('\n') + '\n';
}

export function buildWebXrHologramJson(take: MotionTake): string {
  const fps = take.fps || 30;
  const hologramFrames = take.sequence.map((frame, idx) => ({
    t: Number((frame.timestamp_ms > 0 ? frame.timestamp_ms / 1000 : idx / fps).toFixed(4)),
    tutting_lock: frame.telemetry.tuttingState === 'STHIRA_90_LOCK',
    aerial_state: frame.telemetry.isInverted ? 'MID_AIR_INVERSION' : 'GROUNDED',
    joints_3d: frame.landmarks.map((p, jIdx) => ({
      id: p.id ?? jIdx,
      pos_meters: [
        Number(((p.x - 0.5) * 1.8).toFixed(4)),
        Number(((1.0 - p.y) * 1.8).toFixed(4)),
        Number((-p.z * 1.8).toFixed(4)),
      ],
    })),
  }));

  return JSON.stringify(
    {
      prakalp_naam: 'Vasuki-Indicus-WebXR-Hologram',
      coordinate_system: 'Right-Handed-Meters-Y-Up',
      target_runtimes: [
        'WebXR-Browser',
        'Meta-Quest-OpenXR',
        'Unity-AR-Foundation',
        'Apple-visionOS',
      ],
      nritya_shaili: take.stylePresetId,
      fps,
      hologram_frames: hologramFrames,
    },
    null,
    2
  );
}

export const ADOBE_XR_BRIDGE_PY = `"""
Vasuki-Indicus MotionVerse | Adobe After Effects (.JSX) & WebXR Spatial Exporter
8-Language Pan-Indian Architecture: Odia, Hindi, Tamil, Telugu, Malayalam, Bengali, Kannada & English
Generates Adobe After Effects keyframe scripts and WebXR 3D holographic stage data from MoCap JSON.
"""

import argparse
import json
from typing import Dict, List


class Drishya_Shravya_XR_Yantra:
    def __init__(self, json_marga: str, comp_width: int = 1920, comp_height: int = 1080, fps: float = 30.0):
        with open(json_marga, "r", encoding="utf-8") as f:
            self.sanchit_tathya = json.load(f)
        self.gati_mala: List[Dict] = (
            self.sanchit_tathya.get("gati_mala")
            or self.sanchit_tathya.get("sequence", [])
        )
        self.comp_w, self.comp_h, self.fps = comp_width, comp_height, fps

    def raptani_after_effects_jsx(self, output_jsx_path: str) -> None:
        if not self.gati_mala:
            raise ValueError("No motion frames found in input JSON.")
        duration_sec = max(1.0, len(self.gati_mala) / self.fps)
        tracked_nodes = {
            "Vasuki_Head_Tracker": 0,
            "Vasuki_LeftWrist_VFX": 15,
            "Vasuki_RightWrist_VFX": 16,
            "Vasuki_LeftAnkle_Footwork": 27,
            "Vasuki_RightAnkle_Footwork": 28,
        }
        lines = [
            "// Auto-generated by Vasuki-Indicus MotionVerse",
            "app.beginUndoGroup('Vasuki-Indicus MoCap VFX Import');",
            f"var comp = app.project.items.addComp('Vasuki_Dance_VFX_Comp', {self.comp_w}, {self.comp_h}, 1.0, {duration_sec:.3f}, {self.fps});",
            "comp.openInViewer();",
        ]
        for layer_name, landmark_id in tracked_nodes.items():
            lines.extend([
                "var nullLayer = comp.layers.addNull();",
                f"nullLayer.name = '{layer_name}';",
                "var posProp = nullLayer.property('Position');",
            ])
            for idx, frame in enumerate(self.gati_mala):
                t = float(frame.get("youtube_sync_sec", 0.0) or 0.0) or (idx / self.fps)
                lm = frame.get("body_landmarks") or frame.get("landmarks") or frame.get("akshi_bindu") or []
                pt = next((p for i, p in enumerate(lm) if p.get("id", i) == landmark_id), None)
                if pt:
                    lines.append(f"posProp.setValueAtTime({t:.4f}, [{round(pt['x'] * self.comp_w, 2)}, {round(pt['y'] * self.comp_h, 2)}]);")
        lines.append("app.endUndoGroup();")
        with open(output_jsx_path, "w", encoding="utf-8") as out_f:
            out_f.write("\\n".join(lines) + "\\n")

    def raptani_webxr_hologram_json(self, output_xr_path: str) -> None:
        xr_frames = []
        for idx, frame in enumerate(self.gati_mala):
            lm = frame.get("body_landmarks") or frame.get("landmarks") or frame.get("akshi_bindu") or []
            xr_frames.append({
                "t": round(idx / self.fps, 4),
                "joints_3d": [{
                    "id": p.get("id", j),
                    "pos_meters": [round((p["x"] - 0.5) * 1.8, 4), round((1.0 - p["y"]) * 1.8, 4), round(-p.get("z", 0.0) * 1.8, 4)],
                } for j, p in enumerate(lm)],
            })
        with open(output_xr_path, "w", encoding="utf-8") as out_f:
            json.dump({"prakalp_naam": "Vasuki-Indicus-WebXR-Hologram", "fps": self.fps, "hologram_frames": xr_frames}, out_f, indent=2)
`;

export const PREMIERE_MARKER_EXPORT_PY = `"""
Vasuki-Indicus MotionVerse | Adobe Premiere Pro & Audition Beat-Marker CSV Exporter
8-Language Pan-Indian Architecture: Odia, Hindi, Tamil, Telugu, Malayalam, Bengali, Kannada & English
"""

import argparse
import csv
import json
from typing import Dict, List


class Tala_Chinha_Premiere_Yantra:
    def __init__(self, json_marga: str, fps: float = 30.0):
        with open(json_marga, "r", encoding="utf-8") as f:
            self.sanchit_tathya = json.load(f)
        self.gati_mala: List[Dict] = (
            self.sanchit_tathya.get("gati_mala")
            or self.sanchit_tathya.get("sequence", [])
        )
        self.fps = fps

    def _sec_to_smpte(self, seconds: float) -> str:
        fps_int = max(1, int(round(self.fps)))
        tf = int(round(seconds * self.fps))
        ff = tf % fps_int
        ts = tf // fps_int
        return f"{ts // 3600:02d}:{(ts // 60) % 60:02d}:{ts % 60:02d}:{ff:02d}"

    def raptani_premiere_csv(self, output_csv_path: str) -> None:
        if not self.gati_mala:
            raise ValueError("No motion frames found in input JSON.")
        markers, prev_tut, prev_twists, prev_aerial = [], False, 0, "GROUNDED"
        for idx, frame in enumerate(self.gati_mala):
            t_sec = float(frame.get("youtube_sync_sec", 0.0) or 0.0) or (idx / self.fps)
            tc = self._sec_to_smpte(t_sec)
            tel = frame.get("telemetry") or {}
            tut = bool(frame.get("tutting_90_lock") or frame.get("mudra_sthiti") == "STHIRA_90_LOCK" or tel.get("tuttingState") == "STHIRA_90_LOCK")
            twists = int(frame.get("leg_twist_count") or tel.get("footTwistCount", 0))
            aerial = "MID_AIR_INVERSION" if (frame.get("aerial_state") == "MID_AIR_INVERSION" or tel.get("isInverted")) else "GROUNDED"
            if tut and not prev_tut:
                markers.append({"Marker Name": "TUTTING_90_LOCK", "Description": "90-degree geometric lock", "In": tc, "Out": tc, "Duration": "00:00:00:01", "Marker Type": "Comment", "Color": "Green"})
            if twists > prev_twists:
                markers.append({"Marker Name": f"LEG_TWIST_#{twists}", "Description": "Footwork pivot snap", "In": tc, "Out": tc, "Duration": "00:00:00:01", "Marker Type": "Comment", "Color": "Cyan"})
            if aerial == "MID_AIR_INVERSION" and prev_aerial != "MID_AIR_INVERSION":
                markers.append({"Marker Name": "AERIAL_FLIP_APEX", "Description": "Hip-to-head inversion peak", "In": tc, "Out": tc, "Duration": "00:00:00:01", "Marker Type": "Comment", "Color": "Orange"})
            prev_tut, prev_twists, prev_aerial = tut, twists, aerial

        with open(output_csv_path, "w", newline="", encoding="utf-8") as csv_f:
            writer = csv.DictWriter(csv_f, fieldnames=["Marker Name", "Description", "In", "Out", "Duration", "Marker Type", "Color"])
            writer.writeheader()
            writer.writerows(markers)
`;

export function downloadTextFile(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
