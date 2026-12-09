import React, { useState } from 'react';

type LearningLevel = 'beginner' | 'science' | 'math' | 'visualization' | 'validation';

const LEARNING_LEVELS: Record<
  LearningLevel,
  { title: string; summary: string; bullets: string[] }
> = {
  beginner: {
    title: 'Beginner: How Browser Motion Capture Works',
    summary:
      'A standard webcam captures video frames and predicts 33 body landmarks plus 42 dual-hand finger landmarks directly in Chrome—no motion-capture suit or optical markers required.',
    bullets: [
      'MediaPipe Pose identifies shoulders, elbows, wrists, hips, knees, and ankles in normalized image coordinates.',
      'MediaPipe Hands adds 21 joints per hand for classical Mudras, puppetry, and finger-tutting.',
      'All inference runs locally in WebAssembly/WebGL so video never leaves your device.',
    ],
  },
  science: {
    title: 'Motion Science & Biomechanical Detectors',
    summary:
      'Raw 3D joint positions are converted into angular velocities, pose holds, and geometric tolerances tuned for dance, martial arts, and character animation prototyping.',
    bullets: [
      '90° Tutting Lock (STHIRA_90_LOCK): triggers when elbow angles hold within ±6.0° of perpendicular.',
      'Robotic Freeze Detector: accumulates hold time when mean joint angular velocity drops below 14 deg/s.',
      'Aerial Inversion & Foot-Twist: compares hip-to-shoulder elevation and rapid ankle crossover frequency.',
    ],
  },
  math: {
    title: 'Mathematical Models: Kalman Smoothing & ZXY Eulers',
    summary:
      'To reduce monocular webcam jitter and generate clean skeletal animation files, landmarks pass through per-axis Kalman filtering and vector-to-quaternion solvers.',
    bullets: [
      '1D Scalar Kalman Filter balances measurement noise (R) against fast motion responsiveness (Q).',
      'Joint angles compute planar atan2 and 3D dot-product arc-cosine across proximal-middle-distal joint triplets.',
      'In-browser .BVH serialization aligns rest bone vectors to captured direction vectors via unit quaternions decomposed in ZXY Euler order.',
    ],
  },
  visualization: {
    title: 'Visualization & Hardware Pipeline Education',
    summary:
      'Captured skeletons drive both a 3D Three.js PBR mannequin and an educational 160×144 LCD / 256×256 tile-map framebuffer display lab.',
    bullets: [
      'Three.js Viewport uses RoomEnvironment reflections, three-point studio lighting, and damped joint interpolation.',
      'Xbox GPU LCD Display Lab rasterizes live skeletons into 2bpp 4-shade pixels and tracks active 8×8 VRAM tile occupancy.',
      'Includes an HLSL display compositor shader reference for point-sampled scanlines and pixel matrix emulation.',
    ],
  },
  validation: {
    title: 'Validation Notes & Known Limitations',
    summary:
      'Monocular webcam capture is designed as a prototyping, creator, and educational foundation rather than a replacement for multi-camera optical MoCap stages.',
    bullets: [
      'Self-occlusion (turning sideways or crossing arms) can temporarily lower landmark visibility confidence.',
      'Depth (Z-axis) is estimated from single-camera perspective and benefits from balanced front lighting.',
      'Export Bridge runs automated validation checks (frame completeness, zero NaN coordinates, monotonic timestamps) prior to .BVH/.JSON download.',
    ],
  },
};

const ADOBE_MATRIX = [
  {
    tool: 'Adobe Character Animator',
    role: 'Live 2D/2.5D Puppet & Mudra Rigging',
    connection:
      'Uses 42-joint dual-hand and body pose telemetry to drive expressive digital characters and classical dance avatars.',
  },
  {
    tool: 'Adobe Mixamo',
    role: 'Automated 3D Character Skeleton Rigging',
    connection:
      'Pairs with exported .BVH motion clips to retarget humanoid animations onto rigged 3D meshes for Unreal or Unity.',
  },
  {
    tool: 'Adobe Substance 3D',
    role: 'PBR Material & Lighting Design',
    connection:
      'Applies metallic, fabric, and stage-lighting textures to custom 3D character and prop assets.',
  },
  {
    tool: 'Adobe After Effects',
    role: 'VFX, Skeleton Overlay & HUD Compositing',
    connection:
      'Uses recorded youtube_sync_sec timestamps and biomechanical angle telemetry for frame-accurate visual effects.',
  },
  {
    tool: 'Adobe Premiere Pro & Audition',
    role: 'Beat-Synced Showreels & Audio Breakdown',
    connection:
      'Aligns YouTube tempo markers and A–B beat loops with captured MoCap takes for studio reels.',
  },
];

const AUDIO_VISUAL_XR_MATRIX = [
  {
    layer: 'Audio/Visual Editing & VFX',
    stack: 'Adobe Premiere Pro, Adobe After Effects, Adobe Audition, DaVinci Resolve',
    role: 'Syncs recorded MoCap timestamps (youtube_sync_sec) to musical beat markers via SMPTE .CSV, overlays glowing 75-joint HUD telemetry onto 4K dance reels, and exports After Effects .JSX keyframe null trackers.',
  },
  {
    layer: 'Browser-Native AR / VR',
    stack: 'WebXR Device API, Three.js XR, A-Frame, 8th Wall',
    role: 'Projects a life-size 3D Holographic Dance Instructor directly into Chrome via the XR Hologram Stage or Meta Quest browser with meter-scale Right-Handed Y-Up JSON rigs—zero app install required.',
  },
  {
    layer: 'Console & Headset XR Engines',
    stack: 'Unity XR Interaction Toolkit, Unreal Engine 5 (OpenXR), Meta Quest SDK, Apple visionOS (RealityKit)',
    role: 'Imports .BVH skeletal animations onto 3D MetaHumans or stylized VR avatars for immersive choreography coaching, interactive combat training, and spatial stage pre-visualization.',
  },
];

const PAN_INDIAN_DICTIONARY = [
  {
    concept: 'Biomechanics Motion Engine',
    identifier: 'Nritya_Gati_Yantra',
    origin: 'Odia / Hindi / Sanskrit',
    meaning: 'Dance & movement analysis machine computing joint angles and locks',
  },
  {
    concept: '8-Language BVH Engine',
    identifier: 'Chalanachitra_Xbox_BVH_Yantra',
    origin: 'Kannada (Chalanachitra) + Odia/Hindi',
    meaning: 'Converts JSON landmark sequences into Unreal/Unity .BVH rigs',
  },
  {
    concept: 'Skeletal Blueprint',
    identifier: 'Kankal_Nakshe_Shirshak()',
    origin: 'Odia/Hindi (Kankal) + Kannada (Nakshe)',
    meaning: 'Generates standard humanoid Hips-root BVH hierarchy',
  },
  {
    concept: 'Asset & Mesh Exporter',
    identifier: 'Raptani_Hanchike_Export()',
    origin: 'Bengali (Raptani) + Kannada (Hanchike)',
    meaning: 'Distributes and exports .BVH / .JSON animation files',
  },
  {
    concept: 'Angle Measurement',
    identifier: 'kon_mapan()',
    origin: 'Odia / Hindi',
    meaning: 'Joint angle calculation in degrees across 3 anatomical points',
  },
  {
    concept: '90° Tutting Lock',
    identifier: 'STHIRA_90_LOCK',
    origin: 'Odia / Hindi / Sanskrit',
    meaning: 'Locked 90-degree forearm posture within ±6° tolerance',
  },
  {
    concept: 'Parametric Geometry Builder',
    identifier: 'Uruvaakkam_Nirman()',
    origin: 'Tamil (Uruvaakkam) + Hindi',
    meaning: 'Procedural 3D skeletal & rig assembly builder',
  },
  {
    concept: 'Render & Framebuffer Display',
    identifier: 'Chitra_Pradarshanam()',
    origin: 'Telugu / Malayalam',
    meaning: 'WebGL viewport & 160×144 LCD framebuffer display pass',
  },
];

export const PipelineGuideView: React.FC = () => {
  const [level, setLevel] = useState<LearningLevel>('beginner');
  const activeLesson = LEARNING_LEVELS[level];

  return (
    <div className="space-y-6">
      {/* TwinGuard-Inspired Multi-Level Learning & Validation Framework */}
      <div className="bg-[#11161F] border border-white/[0.08] rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-white/[0.08] flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold text-slate-100">
              Engineering Documentation & Verification Guide
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Multi-level technical breakdown inspired by OCP-TwinGuard-3D verification standards.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1 bg-[#0A0D12] p-1 rounded-lg border border-white/[0.08]">
            {(
              [
                ['beginner', 'Beginner'],
                ['science', 'Motion Science'],
                ['math', 'Mathematics'],
                ['visualization', 'Visualization'],
                ['validation', 'Validation Notes'],
              ] as Array<[LearningLevel, string]>
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setLevel(id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  level === id
                    ? 'bg-cyan-500 text-slate-950 font-semibold'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="p-6 space-y-3">
          <h3 className="text-base font-semibold text-cyan-300">{activeLesson.title}</h3>
          <p className="text-sm text-slate-300 leading-relaxed max-w-4xl">
            {activeLesson.summary}
          </p>
          <ul className="space-y-2 pt-2">
            {activeLesson.bullets.map((b) => (
              <li key={b} className="text-sm text-slate-400 flex items-start gap-2.5">
                <span className="text-cyan-400 font-mono">·</span>
                <span>{b}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>

      {/* Motion-to-Framebuffer & Portfolio Ecosystem Workflow */}
      <div className="bg-[#11161F] border border-white/[0.08] rounded-xl p-6 space-y-5">
        <div>
          <h3 className="text-base font-semibold text-slate-100">
            Vasuki-Indicus Portfolio Ecosystem & Motion-to-Framebuffer Pipeline
          </h3>
          <p className="text-xs text-slate-400 mt-0.5">
            Unites MotionVerse (human motion intelligence), OCP-TwinGuard-3D (digital-twin visualization & validation), Xbox GPU LCD Display Engine (framebuffer & tile-map graphics lab), and Pan Docs educational reference docs.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          {[
            {
              step: '01. Capture Movement',
              detail: 'Webcam or Simulator extracts 33 body + 42 hand normalized landmarks.',
            },
            {
              step: '02. Biomechanics Dataset',
              detail: 'Angles, velocities, tutting locks, and youtube_sync_sec timestamps.',
            },
            {
              step: '03. Skeleton Projection',
              detail: 'Converts landmarks into Shoulder-Elbow-Wrist and Hip-Knee-Ankle segments.',
            },
            {
              step: '04. Framebuffer Raster',
              detail: 'MotionFramebuffer draws joints and bones inside 160×144 / 256×256 VRAM.',
            },
            {
              step: '05. Display & RGB565',
              detail: 'Outputs ARGB32 canvas preview, 16-bit RGB565 words, and HLSL scanlines.',
            },
          ].map((item) => (
            <div key={item.step} className="bg-[#0A0D12] border border-white/[0.08] rounded-lg p-3.5">
              <div className="text-xs font-semibold text-cyan-300">{item.step}</div>
              <p className="text-xs text-slate-400 mt-1.5 leading-relaxed">{item.detail}</p>
            </div>
          ))}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2 border-t border-white/[0.08]">
          <div>
            <h4 className="text-sm font-semibold text-cyan-300 mb-2">
              01. Unreal Engine 5 (MetaHuman / IK Rig)
            </h4>
            <ol className="space-y-2 text-sm text-slate-300 list-decimal list-inside leading-relaxed">
              <li>Validate and export your take as <code className="text-xs text-slate-100">.BVH</code> from Export Bridge.</li>
              <li>Import into the UE5 Content Browser and assign an IK Rig matching the `Hips` hierarchy.</li>
              <li>Retarget onto MetaHuman or UE5 Mannequin skeletons for Level Sequences.</li>
            </ol>
          </div>

          <div>
            <h4 className="text-sm font-semibold text-amber-300 mb-2">
              02. Unity Humanoid (Cross-Platform & Xbox Pipelines)
            </h4>
            <ol className="space-y-2 text-sm text-slate-300 list-decimal list-inside leading-relaxed">
              <li>Import `.bvh` (or convert offline with <code className="text-xs text-slate-100">gati_to_xbox_bvh.py</code>) into `Assets/Animations/`.</li>
              <li>Set Rig Animation Type to <strong>Humanoid</strong> and verify Avatar bone mapping.</li>
              <li>Bind generated `AnimationClip` assets into your Animator Controller.</li>
            </ol>
          </div>
        </div>
      </div>

      {/* Prioritized 8-Sprint Backlog Roadmap */}
      <div className="bg-[#11161F] border border-white/[0.08] rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-white/[0.08]">
          <h3 className="text-base font-semibold text-slate-100">
            Prioritized 8-Sprint Backlog & Verification KPIs
          </h3>
          <p className="text-xs text-slate-400 mt-0.5">
            Risk-ordered engineering sprints building a validated rendering core first, then acquisition, analytics, and engine export.
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-white/[0.08] text-xs text-slate-400">
                <th className="py-3 px-6 font-medium">Sprint</th>
                <th className="py-3 px-6 font-medium">Focus Area</th>
                <th className="py-3 px-6 font-medium">Definition of Done</th>
                <th className="py-3 px-6 font-medium text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06] text-xs">
              {[
                {
                  sprint: 'Sprint 1',
                  area: 'Framebuffer Foundation',
                  criteria: 'MotionFramebuffer, CanvasPresenter, 0-pixel bounds guard, >=90% test coverage, GitHub Actions CI',
                  status: 'Verified',
                },
                {
                  sprint: 'Sprint 2',
                  area: 'Motion Capture Foundation',
                  criteria: '33 body + 42 hand MediaPipe landmarks, FPS monitor, session recording, JSON export',
                  status: 'Implemented',
                },
                {
                  sprint: 'Sprint 3',
                  area: 'Motion Visualization',
                  criteria: 'Skeleton joint/bone rasterizer, 160×144 LCD scanout, session frame replay',
                  status: 'Implemented',
                },
                {
                  sprint: 'Sprint 4',
                  area: 'Motion Analytics',
                  criteria: 'Kon_Mapan joint angles, angular velocity engine, robotic freeze scoring',
                  status: 'Implemented',
                },
                {
                  sprint: 'Sprint 5',
                  area: 'Three.js Motion Digital Twin',
                  criteria: '3D mannequin rig, orbit controls, replay scrubber, VLC/MX YouTube A–B sync',
                  status: 'Implemented',
                },
                {
                  sprint: 'Sprint 6',
                  area: 'Biomechanics Lab',
                  criteria: '90° tutting lock, leg-twist counter, aerial inversion ratio, validation notes',
                  status: 'Implemented',
                },
                {
                  sprint: 'Sprint 7',
                  area: 'Animation Export Pipeline',
                  criteria: 'BVH generated, imported into Unreal Engine 5 & Unity sample humanoid rigs',
                  status: 'Ready for Sample Test',
                },
                {
                  sprint: 'Sprint 8',
                  area: 'Portfolio Ecosystem',
                  criteria: 'Cross-linked MotionVerse, OCP-TwinGuard-3D, LCD Display Engine & Pan Docs portal',
                  status: 'Active',
                },
              ].map((row) => (
                <tr key={row.sprint} className="hover:bg-white/[0.02]">
                  <td className="py-3 px-6 font-mono text-slate-200 whitespace-nowrap">{row.sprint}</td>
                  <td className="py-3 px-6 text-slate-200 font-medium whitespace-nowrap">{row.area}</td>
                  <td className="py-3 px-6 text-slate-400">{row.criteria}</td>
                  <td className="py-3 px-6 text-right font-mono tabular-nums text-cyan-300 whitespace-nowrap">
                    {row.status}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Adobe Creative Cloud & 3D Matrix */}
      <div className="bg-[#11161F] border border-white/[0.08] rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-white/[0.08]">
          <h3 className="text-base font-semibold text-slate-100">
            Audio/Visual Editing & AR/VR Spatial Simulation Stack
          </h3>
          <p className="text-xs text-slate-400 mt-0.5">
            Bridges 75-joint biomechanical data into Adobe post-production (.JSX / SMPTE .CSV) and WebXR / OpenXR spatial simulation rigs.
          </p>
        </div>
        <div className="overflow-x-auto border-b border-white/[0.08]">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-white/[0.08] text-xs text-slate-400">
                <th className="py-3 px-6 font-medium">Layer</th>
                <th className="py-3 px-6 font-medium">Software & SDK Stack</th>
                <th className="py-3 px-6 font-medium">Role in Vasuki-Indicus MotionVerse</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06] text-sm">
              {AUDIO_VISUAL_XR_MATRIX.map((row) => (
                <tr key={row.layer} className="hover:bg-white/[0.02]">
                  <td className="py-3 px-6 text-slate-200 font-medium whitespace-nowrap">{row.layer}</td>
                  <td className="py-3 px-6 text-xs text-cyan-300">{row.stack}</td>
                  <td className="py-3 px-6 text-xs text-slate-400">{row.role}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="px-6 py-4 border-b border-white/[0.08]">
          <h3 className="text-base font-semibold text-slate-100">
            Adobe Creative Cloud & 3D Integration Matrix
          </h3>
          <p className="text-xs text-slate-400 mt-0.5">
            How time-synced MotionVerse exports (`youtube_sync_sec`, `.BVH`, and 75-joint `.JSON`) pair with creator and VFX tools.
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-white/[0.08] text-xs text-slate-400">
                <th className="py-3 px-6 font-medium">Software</th>
                <th className="py-3 px-6 font-medium">Role in MotionVerse</th>
                <th className="py-3 px-6 font-medium">Workflow Connection</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06] text-sm">
              {ADOBE_MATRIX.map((row) => (
                <tr key={row.tool} className="hover:bg-white/[0.02]">
                  <td className="py-3 px-6 text-slate-200 font-medium whitespace-nowrap">{row.tool}</td>
                  <td className="py-3 px-6 text-xs text-cyan-300">{row.role}</td>
                  <td className="py-3 px-6 text-xs text-slate-400">{row.connection}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* 8-Language Pan-Indian Dictionary */}
      <div className="bg-[#11161F] border border-white/[0.08] rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-white/[0.08]">
          <h3 className="text-base font-semibold text-slate-100">
            8-Language Pan-Indian Semantic Architecture Dictionary
          </h3>
          <p className="text-xs text-slate-400 mt-0.5">
            Cultural identifiers spanning Odia, Hindi, Tamil, Telugu, Malayalam, Bengali, Kannada, and English across the MotionVerse and BVH pipeline.
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-white/[0.08] text-xs text-slate-400">
                <th className="py-3 px-6 font-medium">Engineering Concept</th>
                <th className="py-3 px-6 font-medium">Identifier</th>
                <th className="py-3 px-6 font-medium">Language Origin</th>
                <th className="py-3 px-6 font-medium">Role & Meaning</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06] text-sm">
              {PAN_INDIAN_DICTIONARY.map((row) => (
                <tr key={row.identifier} className="hover:bg-white/[0.02]">
                  <td className="py-3 px-6 text-slate-200 font-medium">{row.concept}</td>
                  <td className="py-3 px-6 font-mono text-xs text-cyan-300">{row.identifier}</td>
                  <td className="py-3 px-6 text-xs text-amber-300/90">{row.origin}</td>
                  <td className="py-3 px-6 text-slate-400 text-xs">{row.meaning}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
