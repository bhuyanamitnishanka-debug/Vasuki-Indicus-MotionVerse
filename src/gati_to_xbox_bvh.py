"""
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
        self.fps_samay = 0.033333  # 30 FPS default

        if len(self.chalanachitra_gati_mala) > 1:
            t0 = self.chalanachitra_gati_mala[0].get(
                "timestamp_ms", self.chalanachitra_gati_mala[0].get("samay_ms", 0)
            )
            t1 = self.chalanachitra_gati_mala[-1].get(
                "timestamp_ms", self.chalanachitra_gati_mala[-1].get("samay_ms", 0)
            )
            avg = ((t1 - t0) / 1000.0) / (len(self.chalanachitra_gati_mala) - 1)
            if 0.004 < avg < 0.2:
                self.fps_samay = round(avg, 6)

    def _bindu_khoja(self, landmarks: List[Dict], bindu_id: int) -> Tuple[float, float, float]:
        for idx, pt in enumerate(landmarks):
            pt_id = pt.get("id", idx)
            if pt_id == bindu_id:
                return (
                    pt["x"] * 100.0,
                    (1.0 - pt["y"]) * 100.0,
                    -pt.get("z", 0.0) * 100.0,
                )
        return (0.0, 0.0, 0.0)

    def _kon_ganana(
        self, p1: Tuple[float, float, float], p2: Tuple[float, float, float]
    ) -> Tuple[float, float, float]:
        dx = p2[0] - p1[0]
        dy = p2[1] - p1[1]
        dz = p2[2] - p1[2]

        z_rot = math.degrees(math.atan2(dy, dx)) if (dx != 0 or dy != 0) else 0.0
        x_rot = math.degrees(math.atan2(dz, dy)) if (dy != 0 or dz != 0) else 0.0
        y_rot = math.degrees(math.atan2(dx, dz)) if (dz != 0 or dx != 0) else 0.0
        return (round(z_rot, 3), round(x_rot, 3), round(y_rot, 3))

    def _anguli_kon_ganana(self, hand_joints: List[Dict]) -> List[float]:
        """
        Anguli_Kon_Ganana (Odia/Hindi: Finger Joint Rotation Calculator)
        Computes Euler rotations for Thumb (1->4), Index (5->8), Middle (9->12), Ring (13->16), Pinky (17->20).
        Returns 15 float values (5 fingers x 3 Euler angles). Default neutral (0,0,0) if hand not detected.
        """
        if not hand_joints:
            return [0.0] * 15

        finger_chains = [
            (1, 4),    # Thumb MCP -> Tip
            (5, 8),    # Index MCP -> Tip
            (9, 12),   # Middle MCP -> Tip
            (13, 16),  # Ring MCP -> Tip
            (17, 20),  # Pinky MCP -> Tip
        ]
        rotations: List[float] = []
        for base_id, tip_id in finger_chains:
            p_base = self._bindu_khoja(hand_joints, base_id)
            p_tip = self._bindu_khoja(hand_joints, tip_id)
            rotations.extend(self._kon_ganana(p_base, p_tip))
        return rotations

    def _kankal_nakshe_shirshak(self) -> str:
        """Generates full-body + 10-finger HIERARCHY block for Unreal MetaHuman & Unity Humanoid rigs."""

        def finger_joints_block(prefix: str, sign: int) -> str:
            fingers = ["Thumb", "Index", "Middle", "Ring", "Pinky"]
            blocks = []
            for idx, fname in enumerate(fingers):
                z_offset = round((idx - 2) * 1.8, 2)
                blocks.append(
                    f"""          JOINT {prefix}Hand{fname}
          {{
            OFFSET {sign * 6.0:.2f} 0.00 {z_offset:.2f}
            CHANNELS 3 Zrotation Xrotation Yrotation
            End Site
            {{
              OFFSET {sign * 5.0:.2f} 0.00 0.00
            }}
          }}"""
                )
            return "\n".join(blocks)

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

    def _extract_hand_joints(self, frame: Dict) -> Tuple[List[Dict], List[Dict]]:
        # Supports hand_landmarks array, hasta_bindu object, and left_hand_landmarks/right_hand_landmarks
        left_joints: List[Dict] = frame.get("left_hand_landmarks") or []
        right_joints: List[Dict] = frame.get("right_hand_landmarks") or []

        hasta = frame.get("hasta_bindu")
        if isinstance(hasta, dict):
            left_joints = left_joints or hasta.get("left", [])
            right_joints = right_joints or hasta.get("right", [])

        hands = frame.get("hand_landmarks", [])
        if isinstance(hands, list):
            for h in hands:
                handedness = str(h.get("handedness", "")).lower()
                if handedness == "left" and not left_joints:
                    left_joints = h.get("finger_joints", [])
                elif handedness == "right" and not right_joints:
                    right_joints = h.get("finger_joints", [])

        return left_joints, right_joints

    def raptani_hanchike_bvh(self, output_bvh_marga: str) -> None:
        if not self.chalanachitra_gati_mala:
            raise ValueError("No motion frames found in input JSON.")

        pradarshanam_lines = []
        for frame in self.chalanachitra_gati_mala:
            # Support body_landmarks (75-joint), landmarks (Standard), and akshi_bindu (Trilingual Indic)
            lm = (
                frame.get("body_landmarks")
                or frame.get("landmarks")
                or frame.get("akshi_bindu")
                or []
            )
            left_hand_joints, right_hand_joints = self._extract_hand_joints(frame)

            l_hip = self._bindu_khoja(lm, 23)
            r_hip = self._bindu_khoja(lm, 24)
            hips_pos = (
                round((l_hip[0] + r_hip[0]) / 2.0, 3),
                round((l_hip[1] + r_hip[1]) / 2.0, 3),
                round((l_hip[2] + r_hip[2]) / 2.0, 3),
            )

            l_shoulder = self._bindu_khoja(lm, 11)
            r_shoulder = self._bindu_khoja(lm, 12)
            l_elbow = self._bindu_khoja(lm, 13)
            r_elbow = self._bindu_khoja(lm, 14)
            l_wrist = self._bindu_khoja(lm, 15)
            r_wrist = self._bindu_khoja(lm, 16)
            l_index = self._bindu_khoja(lm, 19)
            r_index = self._bindu_khoja(lm, 20)
            l_knee = self._bindu_khoja(lm, 25)
            r_knee = self._bindu_khoja(lm, 26)
            l_ankle = self._bindu_khoja(lm, 27)
            r_ankle = self._bindu_khoja(lm, 28)
            nose = self._bindu_khoja(lm, 0)

            chest_pos = (
                (l_shoulder[0] + r_shoulder[0]) / 2.0,
                (l_shoulder[1] + r_shoulder[1]) / 2.0,
                (l_shoulder[2] + r_shoulder[2]) / 2.0,
            )

            hips_rot = self._kon_ganana(l_hip, r_hip)
            chest_rot = self._kon_ganana(hips_pos, chest_pos)
            neck_rot = self._kon_ganana(chest_pos, nose)

            l_arm_rot = self._kon_ganana(l_shoulder, l_elbow)
            l_forearm_rot = self._kon_ganana(l_elbow, l_wrist)
            l_hand_rot = self._kon_ganana(l_wrist, l_index)
            l_fingers_rot = self._anguli_kon_ganana(left_hand_joints)

            r_arm_rot = self._kon_ganana(r_shoulder, r_elbow)
            r_forearm_rot = self._kon_ganana(r_elbow, r_wrist)
            r_hand_rot = self._kon_ganana(r_wrist, r_index)
            r_fingers_rot = self._anguli_kon_ganana(right_hand_joints)

            l_upleg_rot = self._kon_ganana(l_hip, l_knee)
            l_leg_rot = self._kon_ganana(l_knee, l_ankle)
            r_upleg_rot = self._kon_ganana(r_hip, r_knee)
            r_leg_rot = self._kon_ganana(r_knee, r_ankle)

            uruvaakkam_values = [
                *hips_pos,
                *hips_rot,
                *chest_rot,
                *neck_rot,
                *l_arm_rot,
                *l_forearm_rot,
                *l_hand_rot,
                *l_fingers_rot,
                *r_arm_rot,
                *r_forearm_rot,
                *r_hand_rot,
                *r_fingers_rot,
                *l_upleg_rot,
                *l_leg_rot,
                *r_upleg_rot,
                *r_leg_rot,
            ]
            pradarshanam_lines.append(" ".join(f"{val:.3f}" for val in uruvaakkam_values))

        bvh_samagri = (
            self._kankal_nakshe_shirshak()
            + f"MOTION\nFrames: {len(pradarshanam_lines)}\nFrame Time: {self.fps_samay:.6f}\n"
            + "\n".join(pradarshanam_lines)
            + "\n"
        )

        with open(output_bvh_marga, "w", encoding="utf-8") as out_f:
            out_f.write(bvh_samagri)

        print(
            f"[Vasuki-Indicus 75-Joint Bridge] Exported {len(pradarshanam_lines)} frames -> {output_bvh_marga}"
        )


if __name__ == "__main__":
    parser = argparse.ArgumentParser(
        description="75-Joint (Body + Hands) MoCap JSON to Unreal/Unity .BVH Converter"
    )
    parser.add_argument("--input", required=True, help="Path to recorded 75-joint MoCap JSON file")
    parser.add_argument("--output", required=True, help="Output .BVH file path for Unreal Engine 5 / Unity")
    args = parser.parse_args()

    yantra = Chalanachitra_Xbox_BVH_Yantra(args.input)
    yantra.raptani_hanchike_bvh(args.output)
