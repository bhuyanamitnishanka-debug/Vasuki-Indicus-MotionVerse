# Vasuki-Indicus MotionVerse
**Browser-Native 75-Joint AI Motion Capture, VLC/MX-Style YouTube Sync Console & Graphics Display Research Stack**

**Architect & Founder:** Amit Nishanka Bhuyan (`@bhuyanamitnishanka-debug`)

---

## Overview & Research Positioning

MotionVerse is an experimental browser-native motion capture and visualization platform exploring the intersection of human motion intelligence, interactive digital-twin visualization, and graphics-display architectures.

The platform is designed as a low-cost browser-based foundation for pre-visualization, creator workflows, biomechanics education, and animation prototyping. It generates `.JSON` datasets and `.BVH` skeletal animations compatible with standard pipelines used by **Unreal Engine 5 (MetaHuman / IK Rig)** and **Unity Humanoid** (which can be deployed to PC and Xbox titles) alongside **Adobe Creative Cloud** workflows.

---

## Vasuki-Indicus Technology Portfolio

```text
Vasuki-Indicus Technology Portfolio
├── MotionVerse                   -> Human Motion Intelligence & Animation Pipelines
├── OCP-TwinGuard-3D              -> Digital Twin Visualization & Engineering Education
├── xbox-gpu-lcd-display-engine   -> Graphics Pipeline, Framebuffer & Tile-Map Lab
└── pandocs-fork (gbdev/pandocs)  -> Display Architecture Knowledge Base (Reference Docs)
```

### Related Research Projects

#### OCP-TwinGuard-3D
MotionVerse shares architectural patterns with **OCP-TwinGuard-3D**, a browser-native React, TypeScript, and Three.js digital-twin environment. MotionVerse applies the same multi-level documentation and verification-oriented structure:
- Beginner Explanation (How browser pose estimation recognizes motion)
- Motion Science (Biomechanical angles, 90° tutting locks, robotic freeze, inversion)
- Mathematical Models (Kalman smoothing, vector geometry, ZXY Euler decomposition)
- Interactive Visualization (Three.js PBR skeletal rig & bone hierarchy)
- Validation Notes (Camera occlusion, monocular Z-depth limits, export checks)

#### Xbox GPU LCD Display Engine & Pan Docs Reference Material
MotionVerse integrates an educational **Xbox GPU LCD Display Lab** exploring tile-map rendering, VRAM occupancy, and software framebuffer composition inspired by classic display-controller documentation (`gbdev/pandocs` as educational reference material) and DirectX/HLSL display compositors.

---

## End-to-End Ecosystem Architecture

```text
========================================================================================================
              VASUKI-INDICUS MOTIONVERSE (8-LANGUAGE PAN-INDIAN ARCHITECTURE)
   YouTube VLC Sync  |  Xbox & Game Engines  |  Adobe Audio/Visual Suite  |  AR/VR Spatial XR
========================================================================================================

  [1. INPUT & REFERENCE LAYER]
   ├── Official YouTube IFrame API (VLC/MX Console: 0.25x–1.25x, ±1 Frame Step, A–B Beat Loop)
   └── Live Webcam / Video Upload / Demo Simulator (Browser WebAssembly GPU+CPU Fallback)
                                          │
                                          ▼
  [2. PAN-INDIAN BIOMECHANICS ENGINE (75 TOTAL TRACKED JOINTS)]
   ├── MediaPipe PoseLandmarker (33 Full-Body Skeletal Landmarks + Scalar Kalman Smoothing)
   │    ├── 90° Tutting & Robotic Freeze Detector (STHIRA_90_LOCK)
   │    ├── Aerial Inversion Ratio Detector (utplavana_uchata)
   │    └── High-Frequency Foot & Leg-Twist Counter
   └── MediaPipe HandLandmarker Toggle (42 Dual-Hand Finger Landmarks — 21 Left + 21 Right)
        └── Precision Classical Mudra, Puppetry & Finger-Tutting Capture
                                          │
          ┌───────────────────────────────┼───────────────────────────────┐
          ▼                               ▼                               ▼
  [3A. DISPLAY & GAME RIGS]       [3B. ADOBE AUDIO/VISUAL SUITE]  [3C. AR/VR SPATIAL XR]
   • MotionFramebuffer (160x144)   • After Effects .JSX Nulls      • Three.js XR Hologram Stage
   • 256x256 Tile-Map VRAM           (Head, Wrists, Ankles VFX)      (Life-size Y-Up Meter Rigs)
   • In-Browser & Python .BVH      • Premiere & Audition .CSV      • WebXR BrowserVR / Meta Quest
     (src/gati_to_xbox_bvh.py)       SMPTE Beat & Lock Markers       • Unity XR / UE5 OpenXR /
   • Unreal Engine 5 & Unity         (src/adobe_xr_bridge.py &         Apple visionOS RealityKit
   • lcd_compositor.hlsl              src/premiere_marker_export.py)
========================================================================================================
```

### Audio/Visual Editing & AR/VR Spatial Simulation Stack

| Layer | Software & SDK Stack | Role in Vasuki-Indicus MotionVerse |
| :--- | :--- | :--- |
| **Audio/Visual Editing & VFX** | Adobe Premiere Pro, Adobe After Effects, Adobe Audition, DaVinci Resolve | Syncs `youtube_sync_sec` timestamps to SMPTE beat markers (`.CSV`), overlays 75-joint HUD telemetry, and exports After Effects `.JSX` keyframe null trackers. |
| **Browser-Native AR / VR** | WebXR Device API, Three.js XR, A-Frame, 8th Wall | Projects a life-size 3D Holographic Dance Rig directly in Chrome (`Hologram` stage + WebXR `Right-Handed-Meters-Y-Up` JSON) with zero app install required. |
| **Console & Headset XR Engines** | Unity XR Interaction Toolkit, Unreal Engine 5 (OpenXR), Meta Quest SDK, Apple visionOS (RealityKit) | Imports `.BVH` skeletal animations onto MetaHumans or stylized avatars for immersive VR choreography coaching and spatial stage pre-viz. |

---

## Sample Motion Data → Framebuffer Workflow

1. **Capture Movement**: Webcam / Demo Simulator -> MediaPipe Pose -> 33 body + 42 hand landmarks.
2. **Motion Dataset**: Biomechanical engine calculates joint angles (`leftElbow`, `rightElbow`, knees, hips) and state labels.
3. **Skeleton Projection**: Landmarks convert into anatomical bone segments (`Shoulder -> Elbow -> Wrist`, `Hip -> Knee -> Ankle`).
4. **Framebuffer Generation**: `MotionFramebuffer` (`src/framebuffer/MotionFramebuffer.ts`) rasterizes joints and bones onto a virtual `256×256` tile-map canvas clipped to a `160×144` hardware viewport.
5. **Canvas & RGB565 Display**: `CanvasPresenter` (`src/framebuffer/CanvasPresenter.ts`) validates dimensions, auto-resizes the `<canvas>`, and unpacks `0xAARRGGBB` words via unsigned bit-shifts (`>>>`) into RGBA8888 `ImageData`, verified by automated Vitest + jsdom integration tests (`tests/framebuffer/`).

---

## Prioritized 8-Sprint Engineering Roadmap

- **Sprint 1 — Framebuffer Foundation (P0)**: `MotionFramebuffer`, `CanvasPresenter`, zero-modification out-of-bounds protection, `>=90%` V8 test coverage gate (`npm run coverage`), and GitHub Actions CI (`.github/workflows/ci.yml`).
- **Sprint 2 — Motion Capture Foundation**: MediaPipe Pose (33 landmarks) + optional Hands (42 landmarks), Kalman smoothing, webcam/file manager, `youtube_sync_sec` tracking, `.JSON` export.
- **Sprint 3 — Motion Visualization**: Skeleton joint & bone rasterizer (`drawLine`, `drawJoint`), `160×144` LCD & `256×256` tile-map VRAM preview, session replay.
- **Sprint 4 — Motion Analytics**: `Kon_Mapan` joint angles, angular velocity engine, robotic freeze scoring.
- **Sprint 5 — Three.js Motion Digital Twin**: Interactive 3D mannequin/wireframe rig, orbit controls, timeline scrubber, VLC/MX-style YouTube A–B sync.
- **Sprint 6 — Biomechanics Lab**: `STHIRA_90_LOCK` tutting detection, leg-twist counter, aerial inversion ratio, verification notes.
- **Sprint 7 — Animation Export Pipeline**: In-browser `.BVH` + 75-joint Python converter (`src/gati_to_xbox_bvh.py`), export validation checks, Unreal Engine 5 & Unity Humanoid sample import verification.
- **Sprint 8 — Portfolio Integration**: Cross-linked repositories uniting **MotionVerse**, **OCP-TwinGuard-3D**, **xbox-gpu-lcd-display-engine**, and **pandocs** reference material.

---

## Project KPIs

### Sprint 1 Rendering Core
- [x] `MotionFramebuffer` Renderer (`160×144` Uint32Array + RGB565)
- [x] `CanvasPresenter` Decoupled Scanout & Dimension Validation
- [x] Out-of-Bounds Pixel Immutability (`0` modified pixels verified)
- [x] Automated Vitest + jsdom Suite & Coverage Thresholds (`npm run coverage`)
- [x] GitHub Actions CI Workflow (`.github/workflows/ci.yml`)

### Motion Tracking & Visualization
- [x] 33 Body Landmark Tracking + Scalar Kalman Jitter Smoothing
- [x] 42 Dual-Hand Finger Tracking (MediaPipe Hands + Mudra Preset)
- [x] `256×256` Tile-Map VRAM Canvas Preview & Three.js 3D Skeleton Viewport

### Analytics & Export
- [x] Joint Angles, Velocity, 90° Tutting Lock, Freeze & Inversion Detectors
- [x] VLC/MX-Style YouTube Sync (`0.25x–1.25x`, `±1 Frame`, `A–B` Loop)
- [x] Trilingual Indic & Standard `.JSON` Export + `.BVH` & 75-Joint Python Converter
- [ ] Unreal Engine 5 Sample Project Import Verification
- [ ] Unity Humanoid Sample Project Import Verification

---

## Global Venture & Visa Pitch Outline (SelectUSA & Netherlands RVO Startup Visa)

1. **The Problem**: Traditional optical MoCap requires $15,000–$100,000+ hardware stages; indie game developers, video editors, and creators lack a zero-install browser workflow for body and finger capture.
2. **The Solution**: Vasuki-Indicus MotionVerse delivers browser-native 75-joint capture paired with a VLC/MX-grade YouTube sync console and cross-engine `.BVH`/`.JSON` export.
3. **Proprietary Architecture**: Modular 8-Language Pan-Indian semantic architecture uniting Odia, Hindi, Tamil, Telugu, Malayalam, Bengali, Kannada, and English identifiers.
4. **Target Markets**: Prosumer SaaS for YouTube creators/choreographers and B2B pre-visualization pipelines for game studios, ad agencies, and creative teams.
5. **International Expansion**: SelectUSA (ecosystem proximity to Microsoft, Google, Adobe, Epic Games) and Netherlands RVO Startup Visa (European creative-tech R&D hub).

---

## Research Status & Disclaimer

MotionVerse is an experimental research and educational platform. No claims are made regarding commercial optical-stage accuracy, production hardware certification, or direct proprietary Xbox SDK execution.

## Repository Structure

```text
├── .github/workflows/
│   └── ci.yml                          # Automated typecheck, lint, test, coverage & build CI
├── src/
│   ├── framebuffer/
│   │   ├── MotionFramebuffer.ts        # 160x144 ARGB32 & RGB565 Framebuffer Renderer
│   │   └── CanvasPresenter.ts          # Dimension-validated HTML5 Canvas Presenter
│   ├── engine/
│   │   ├── nrityaGatiYantra.ts         # Biomechanics & Trilingual Indic Dataset Engine
│   │   ├── smoothingEngine.ts          # 1D Scalar Kalman Filter
│   │   └── exporters.ts                # .BVH / .JSON / .JSX / .CSV / Python / HLSL Exporters
│   ├── components/                     # Studio, Three.js Rig, Display Lab, Takes & Docs Views
│   ├── gati_to_xbox_bvh.py             # 75-Joint (Body + Dual-Hand) Python BVH Converter
│   ├── adobe_xr_bridge.py              # After Effects .JSX Null Trackers & WebXR Hologram JSON
│   └── premiere_marker_export.py       # Premiere Pro & Audition SMPTE Timecode Marker CSV
├── tests/
│   └── framebuffer/
│       ├── MotionFramebuffer.test.ts   # Bounds, projection & RGB565 unit tests
│       └── CanvasPresenter.test.ts     # Dimension, context & ARGB->RGBA integration tests
├── vitest.config.ts                    # jsdom environment & >=90% V8 coverage gates
├── README.md
└── package.json
```

## License
MIT License (Public UI & Documentation) | Core AI Biomechanical Datasets & Proprietary Weights protected under **Vasuki-Indicus-AI**.

