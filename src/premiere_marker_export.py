"""
Vasuki-Indicus MotionVerse | Adobe Premiere Pro & Audition Beat-Marker CSV Exporter
8-Language Pan-Indian Architecture: Odia, Hindi, Tamil, Telugu, Malayalam, Bengali, Kannada & English
Converts recorded MoCap events (90-degree Tutting Locks, Leg-Twists, Aerial Flips) into timeline cut-markers.
"""

import argparse
import csv
import json
from typing import Dict, List


class Tala_Chinha_Premiere_Yantra:
    """
    Tala-Chinha (Odia/Hindi: Beat Marker) + Premiere Export Engine
    Generates frame-accurate SMPTE timecode markers for Adobe Premiere Pro & Adobe Audition.
    """

    def __init__(self, json_marga: str, fps: float = 30.0):
        with open(json_marga, "r", encoding="utf-8") as f:
            self.sanchit_tathya = json.load(f)

        self.gati_mala: List[Dict] = (
            self.sanchit_tathya.get("gati_mala")
            or self.sanchit_tathya.get("sequence", [])
        )
        self.fps = fps

    def _sec_to_smpte(self, seconds: float) -> str:
        """Converts floating-point seconds into standard HH:MM:SS:FF timecode."""
        fps_int = max(1, int(round(self.fps)))
        total_frames = int(round(seconds * self.fps))
        ff = total_frames % fps_int
        total_sec = total_frames // fps_int
        ss = total_sec % 60
        mm = (total_sec // 60) % 60
        hh = total_sec // 3600
        return f"{hh:02d}:{mm:02d}:{ss:02d}:{ff:02d}"

    def raptani_premiere_csv(self, output_csv_path: str) -> None:
        """Writes Adobe Premiere Pro & Audition compatible Marker CSV."""
        if not self.gati_mala:
            raise ValueError("No motion frames found in input JSON.")

        markers = []
        prev_tut_lock = False
        prev_twist_count = 0
        prev_aerial = "GROUNDED"

        for idx, frame in enumerate(self.gati_mala):
            t_sec = float(frame.get("youtube_sync_sec", 0.0) or 0.0)
            if t_sec <= 0.0:
                t_sec = float(
                    frame.get("timestamp_ms", frame.get("samay_ms", 0)) or 0
                ) / 1000.0
            if t_sec <= 0.0:
                t_sec = idx / self.fps

            timecode = self._sec_to_smpte(t_sec)
            telemetry = frame.get("telemetry") or {}

            tut_lock = bool(
                frame.get("tutting_90_lock")
                or frame.get("mudra_sthiti") == "STHIRA_90_LOCK"
                or telemetry.get("tuttingState") == "STHIRA_90_LOCK"
            )
            twist_count = int(
                frame.get("leg_twist_count")
                or telemetry.get("footTwistCount", 0)
            )
            is_inverted = bool(
                frame.get("aerial_state") == "MID_AIR_INVERSION"
                or telemetry.get("isInverted")
            )
            aerial_state = "MID_AIR_INVERSION" if is_inverted else "GROUNDED"

            if tut_lock and not prev_tut_lock:
                markers.append(
                    {
                        "Marker Name": "TUTTING_90_LOCK",
                        "Description": "90-degree elbow/wrist geometric lock — Ideal for beat freeze or VFX flash",
                        "In": timecode,
                        "Out": timecode,
                        "Duration": "00:00:00:01",
                        "Marker Type": "Comment",
                        "Color": "Green",
                    }
                )

            if twist_count > prev_twist_count:
                markers.append(
                    {
                        "Marker Name": f"LEG_TWIST_#{twist_count}",
                        "Description": "High-frequency ankle/foot pivot snap — Sync camera zoom or bass hit",
                        "In": timecode,
                        "Out": timecode,
                        "Duration": "00:00:00:01",
                        "Marker Type": "Comment",
                        "Color": "Cyan",
                    }
                )

            if (
                aerial_state == "MID_AIR_INVERSION"
                and prev_aerial != "MID_AIR_INVERSION"
            ):
                markers.append(
                    {
                        "Marker Name": "AERIAL_FLIP_APEX",
                        "Description": "360-degree hip-to-nose inversion peak — Ideal for speed-ramp / slow-mo cut",
                        "In": timecode,
                        "Out": timecode,
                        "Duration": "00:00:00:01",
                        "Marker Type": "Comment",
                        "Color": "Orange",
                    }
                )

            prev_tut_lock = tut_lock
            prev_twist_count = twist_count
            prev_aerial = aerial_state

        fieldnames = [
            "Marker Name",
            "Description",
            "In",
            "Out",
            "Duration",
            "Marker Type",
            "Color",
        ]
        with open(output_csv_path, "w", newline="", encoding="utf-8") as csv_f:
            writer = csv.DictWriter(csv_f, fieldnames=fieldnames)
            writer.writeheader()
            writer.writerows(markers)

        print(
            f"[Adobe Premiere/Audition Bridge] Exported {len(markers)} beat-cut markers -> {output_csv_path}"
        )


if __name__ == "__main__":
    parser = argparse.ArgumentParser(
        description="Export Vasuki MoCap peaks to Adobe Premiere Pro Beat-Marker CSV"
    )
    parser.add_argument(
        "--input", required=True, help="Path to recorded 75-joint MoCap JSON file"
    )
    parser.add_argument(
        "--output",
        default="vasuki_premiere_beat_markers.csv",
        help="Output CSV path",
    )
    parser.add_argument(
        "--fps",
        type=float,
        default=30.0,
        help="Timeline frame rate (default: 30.0)",
    )
    args = parser.parse_args()

    yantra = Tala_Chinha_Premiere_Yantra(args.input, fps=args.fps)
    yantra.raptani_premiere_csv(args.output)
