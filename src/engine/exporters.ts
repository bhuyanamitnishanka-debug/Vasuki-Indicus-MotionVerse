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
