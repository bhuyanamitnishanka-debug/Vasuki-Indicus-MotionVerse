import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { Glasses, Maximize2, Minimize2, RotateCcw } from 'lucide-react';
import { CameraPreset, LandmarkPoint, RigViewMode } from '../types/motion';

interface ThreeRigViewportProps {
  landmarksRef: React.MutableRefObject<LandmarkPoint[]>;
  leftHandRef: React.MutableRefObject<LandmarkPoint[] | undefined>;
  rightHandRef: React.MutableRefObject<LandmarkPoint[] | undefined>;
  isTuttingLockedRef: React.MutableRefObject<boolean>;
  enableHands: boolean;
}

const RIG_BONE_PAIRS: Array<[number, number, number]> = [
  // [startIdx, endIdx, radius]
  [11, 12, 0.036], // Collar
  [11, 13, 0.034], // L Upper Arm
  [13, 15, 0.028], // L Forearm
  [12, 14, 0.034], // R Upper Arm
  [14, 16, 0.028], // R Forearm
  [23, 24, 0.04],  // Pelvis bar
  [11, 23, 0.042], // L Torso strut
  [12, 24, 0.042], // R Torso strut
  [23, 25, 0.044], // L Thigh
  [25, 27, 0.034], // L Shin
  [27, 31, 0.024], // L Foot
  [24, 26, 0.044], // R Thigh
  [26, 28, 0.034], // R Shin
  [28, 32, 0.024], // R Foot
];

const KEY_JOINT_INDICES = [11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28];

const CAMERA_PRESETS: Record<CameraPreset, { pos: [number, number, number]; target: [number, number, number]; label: string }> = {
  threeQuarter: { pos: [1.65, 1.45, 2.35], target: [0, 0.92, 0], label: '3/4' },
  front: { pos: [0, 1.15, 2.75], target: [0, 0.92, 0], label: 'Front' },
  side: { pos: [2.7, 1.15, 0], target: [0, 0.92, 0], label: 'Side' },
  top: { pos: [0, 3.3, 0.45], target: [0, 0.9, 0], label: 'Top' },
};

// Module-scope reusable math helpers for zero GC inside render loop
const _vecA = new THREE.Vector3();
const _vecB = new THREE.Vector3();
const _mid = new THREE.Vector3();
const _dir = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const _quat = new THREE.Quaternion();
const _mat4 = new THREE.Matrix4();
const _scale = new THREE.Vector3();
const _camGoal = new THREE.Vector3(1.65, 1.45, 2.35);
const _targetGoal = new THREE.Vector3(0, 0.92, 0);

function toWorldPos(lm: LandmarkPoint | undefined, target: THREE.Vector3): THREE.Vector3 {
  if (!lm) return target.set(0, 0.9, 0);
  return target.set((lm.x - 0.5) * 2.1, (1 - lm.y) * 2.1, -lm.z * 1.9);
}

export const ThreeRigViewport: React.FC<ThreeRigViewportProps> = ({
  landmarksRef,
  leftHandRef,
  rightHandRef,
  isTuttingLockedRef,
  enableHands,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [rigMode, setRigMode] = useState<RigViewMode>('mannequin');
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('threeQuarter');
  const [isExpanded, setIsExpanded] = useState(false);
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [contextLost, setContextLost] = useState(false);
  const [xrSupported, setXrSupported] = useState(false);
  const [xrActive, setXrActive] = useState(false);
  const [xrNotice, setXrNotice] = useState<string | null>(null);

  const rigModeRef = useRef(rigMode);
  const enableHandsRef = useRef(enableHands);
  const transitionActiveRef = useRef(false);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const activeXrSessionRef = useRef<XRSession | null>(null);
  const xrTickRef = useRef<(() => void) | null>(null);
  const resumeStandardLoopRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    rigModeRef.current = rigMode;
  }, [rigMode]);

  useEffect(() => {
    enableHandsRef.current = enableHands;
  }, [enableHands]);

  useEffect(() => {
    let cancelled = false;
    const xr = navigator.xr;
    if (xr && typeof xr.isSessionSupported === 'function') {
      xr.isSessionSupported('immersive-vr')
        .then((supported) => {
          if (!cancelled) setXrSupported(Boolean(supported));
        })
        .catch(() => {
          if (!cancelled) setXrSupported(false);
        });
    }
    return () => {
      cancelled = true;
    };
  }, []);

  const handleToggleVr = async () => {
    setXrNotice(null);
    const renderer = rendererRef.current;
    const xr = navigator.xr;

    if (activeXrSessionRef.current) {
      try {
        await activeXrSessionRef.current.end();
      } catch {
        // Ignore end errors
      }
      return;
    }

    if (!xr || !renderer) {
      setRigMode('hologram');
      setXrNotice('WebXR headset unavailable in this browser — switched to 3D Hologram Stage.');
      return;
    }

    try {
      const supported = await xr.isSessionSupported('immersive-vr');
      if (!supported) {
        setRigMode('hologram');
        setXrNotice('No VR headset detected — switched to 3D Hologram Stage preview.');
        return;
      }

      const session = await xr.requestSession('immersive-vr', {
        optionalFeatures: ['local-floor', 'bounded-floor'],
      });
      activeXrSessionRef.current = session;
      setRigMode('hologram');
      setXrActive(true);

      const onSessionEnd = () => {
        activeXrSessionRef.current = null;
        setXrActive(false);
        renderer.setAnimationLoop(null);
        resumeStandardLoopRef.current?.();
      };
      session.addEventListener('end', onSessionEnd);

      await renderer.xr.setSession(session);
      if (xrTickRef.current) {
        renderer.setAnimationLoop(xrTickRef.current);
      }
    } catch {
      setRigMode('hologram');
      setXrNotice('WebXR session could not start — using browser 3D Hologram Stage.');
    }
  };

  const applyCameraPreset = (preset: CameraPreset) => {
    setCameraPreset(preset);
    const cfg = CAMERA_PRESETS[preset];
    _camGoal.set(...cfg.pos);
    _targetGoal.set(...cfg.target);
    transitionActiveRef.current = true;
  };

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    // Software WebGL guard
    const isSoftwareGl = (() => {
      const gl = document.createElement('canvas').getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#0A0D12');
    scene.fog = new THREE.FogExp2('#0A0D12', 0.085);

    const width = Math.max(300, container.clientWidth);
    const height = Math.max(260, container.clientHeight);
    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 40);
    camera.position.set(1.65, 1.45, 2.35);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.xr.enabled = true;
    rendererRef.current = renderer;
    container.appendChild(renderer.domElement);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setContextLost(true);
    };
    const onContextRestored = () => {
      setContextLost(false);
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    // Mandatory studio environment reflection
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTexture = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTexture;
    pmremGenerator.dispose();

    // 3-point warm/cool studio lighting
    const hemiLight = new THREE.HemisphereLight('#7DD3FC', '#0F172A', 0.75);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight('#FFF5E6', 2.1);
    keyLight.position.set(2.5, 4.5, 3.0);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.left = -2.2;
    keyLight.shadow.camera.right = 2.2;
    keyLight.shadow.camera.top = 2.5;
    keyLight.shadow.camera.bottom = -0.5;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight('#06B6D4', 1.25);
    rimLight.position.set(-2.5, 2.2, -2.5);
    scene.add(rimLight);

    // Stage floor & calibration grid
    const floorGeo = new THREE.CircleGeometry(3.4, 64);
    const floorMat = new THREE.MeshStandardMaterial({
      color: '#11161F',
      roughness: 0.78,
      metalness: 0.15,
    });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);

    const grid = new THREE.GridHelper(6, 24, 0x06b6d4, 0x1e293b);
    grid.position.y = 0.02;
    const gridMat = grid.material as THREE.Material;
    gridMat.polygonOffset = true;
    gridMat.polygonOffsetFactor = -1;
    gridMat.polygonOffsetUnits = -1;
    gridMat.transparent = true;
    gridMat.opacity = 0.45;
    scene.add(grid);

    // Soft radial contact grounding plane
    const shadowCanvas = document.createElement('canvas');
    shadowCanvas.width = 128;
    shadowCanvas.height = 128;
    const sCtx = shadowCanvas.getContext('2d');
    if (sCtx) {
      const grad = sCtx.createRadialGradient(64, 64, 6, 64, 64, 60);
      grad.addColorStop(0, 'rgba(0,0,0,0.65)');
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      sCtx.fillStyle = grad;
      sCtx.fillRect(0, 0, 128, 128);
    }
    const shadowTex = new THREE.CanvasTexture(shadowCanvas);
    shadowTex.colorSpace = THREE.SRGBColorSpace;
    const contactPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(1.1, 1.1),
      new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false })
    );
    contactPlane.rotation.x = -Math.PI / 2;
    contactPlane.position.y = 0.025;
    scene.add(contactPlane);

    // Multi-part articulated humanoid rig (THREE.Group)
    const rigGroup = new THREE.Group();
    scene.add(rigGroup);

    const limbMat = new THREE.MeshStandardMaterial({
      color: '#38BDF8',
      roughness: 0.35,
      metalness: 0.65,
    });
    const jointMat = new THREE.MeshStandardMaterial({
      color: '#E2E8F0',
      roughness: 0.22,
      metalness: 0.88,
    });
    const ringMat = new THREE.MeshStandardMaterial({
      color: '#06B6D4',
      emissive: '#0891B2',
      emissiveIntensity: 0.35,
      roughness: 0.2,
      metalness: 0.85,
    });
    const armorMat = new THREE.MeshStandardMaterial({
      color: '#1E293B',
      roughness: 0.52,
      metalness: 0.42,
    });

    // Composite Head Assembly (3-part: cranium, jaw bevel, cyan visor)
    const headGroup = new THREE.Group();
    const cranium = new THREE.Mesh(new THREE.OctahedronGeometry(0.105, 1), armorMat);
    cranium.castShadow = true;
    const visor = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 0.032, 0.055),
      new THREE.MeshStandardMaterial({
        color: '#06B6D4',
        emissive: '#06B6D4',
        emissiveIntensity: 0.8,
        roughness: 0.15,
        metalness: 0.9,
      })
    );
    visor.position.set(0, 0.012, 0.082);
    const crest = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.075, 0.12), jointMat);
    crest.position.set(0, 0.07, -0.01);
    headGroup.add(cranium, visor, crest);
    rigGroup.add(headGroup);

    // Composite Chest / Torso Core Assembly (3-part: chest shell, sternum plate, spine bar)
    const chestGroup = new THREE.Group();
    const chestPlate = new THREE.Mesh(new THREE.CylinderGeometry(0.155, 0.115, 0.28, 8), armorMat);
    chestPlate.castShadow = true;
    const sternum = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.16, 0.05), ringMat);
    sternum.position.set(0, 0.02, 0.11);
    const backSpine = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.26, 0.045), jointMat);
    backSpine.position.set(0, 0, -0.11);
    chestGroup.add(chestPlate, sternum, backSpine);
    rigGroup.add(chestGroup);

    // Composite Pelvis Assembly
    const pelvisGroup = new THREE.Group();
    const pelvisCore = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.095, 0.12, 8), armorMat);
    pelvisCore.castShadow = true;
    const beltRing = new THREE.Mesh(new THREE.TorusGeometry(0.115, 0.012, 8, 24), ringMat);
    beltRing.rotation.x = Math.PI / 2;
    pelvisGroup.add(pelvisCore, beltRing);
    rigGroup.add(pelvisGroup);

    // Bone segment cylinders + joint assemblies (sphere + machined collar ring)
    const unitCylGeo = new THREE.CylinderGeometry(1, 0.82, 1, 12);
    const boneMeshes: THREE.Mesh[] = RIG_BONE_PAIRS.map(() => {
      const m = new THREE.Mesh(unitCylGeo, limbMat);
      m.castShadow = true;
      rigGroup.add(m);
      return m;
    });

    const jointGroups: Array<{ group: THREE.Group; sphere: THREE.Mesh; ring: THREE.Mesh }> =
      KEY_JOINT_INDICES.map(() => {
        const g = new THREE.Group();
        const sphere = new THREE.Mesh(new THREE.SphereGeometry(0.042, 14, 14), jointMat);
        sphere.castShadow = true;
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.052, 0.008, 8, 20), ringMat);
        ring.rotation.x = Math.PI / 2;
        g.add(sphere, ring);
        rigGroup.add(g);
        return { group: g, sphere, ring };
      });

    // InstancedMesh for 42 hand joints (21 left + 21 right)
    const handDotGeo = new THREE.SphereGeometry(0.011, 8, 8);
    const handDotMat = new THREE.MeshStandardMaterial({
      color: '#34D399',
      emissive: '#10B981',
      emissiveIntensity: 0.45,
      roughness: 0.3,
      metalness: 0.5,
    });
    const handInstances = new THREE.InstancedMesh(handDotGeo, handDotMat, 42);
    handInstances.frustumCulled = false;
    rigGroup.add(handInstances);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.07;
    controls.target.set(0, 0.92, 0);
    controls.minDistance = 1.1;
    controls.maxDistance = 6.0;
    controls.maxPolarAngle = Math.PI * 0.49;

    const onControlStart = () => {
      transitionActiveRef.current = false;
    };
    controls.addEventListener('start', onControlStart);

    // Pre-warm shaders on GPU
    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // ResizeObserver for crisp container fitting
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.max(200, Math.round(entry.contentRect.width));
        const h = Math.max(200, Math.round(entry.contentRect.height));
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
      }
    });
    ro.observe(container);

    // Smoothed world coordinates buffer (33 points)
    const smoothedPts: THREE.Vector3[] = Array.from({ length: 33 }, () => new THREE.Vector3(0, 1, 0));
    let hasInitialPose = false;

    let frameId = 0;
    let disposed = false;
    const clock = new THREE.Clock();

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    const updateRigFromLandmarks = (delta: number) => {
      const lms = landmarksRef.current;
      if (!lms || lms.length < 29) return;

      const lambda = 18;
      for (let i = 0; i < 33; i++) {
        toWorldPos(lms[i], _vecA);
        if (!hasInitialPose) {
          smoothedPts[i].copy(_vecA);
        } else {
          smoothedPts[i].x = THREE.MathUtils.damp(smoothedPts[i].x, _vecA.x, lambda, delta);
          smoothedPts[i].y = THREE.MathUtils.damp(smoothedPts[i].y, _vecA.y, lambda, delta);
          smoothedPts[i].z = THREE.MathUtils.damp(smoothedPts[i].z, _vecA.z, lambda, delta);
        }
      }
      hasInitialPose = true;

      // Ground rig so lowest ankle/foot touches y=0.05
      let minY = Infinity;
      for (const idx of [27, 28, 29, 30, 31, 32]) {
        if (smoothedPts[idx].y < minY) minY = smoothedPts[idx].y;
      }
      const yOffset = Number.isFinite(minY) ? 0.05 - Math.min(minY, 0.25) : 0;

      // Update bone cylinders & visual style (Mannequin | Bones | Hologram)
      const mode = rigModeRef.current;
      const isMannequin = mode === 'mannequin';
      const isHologram = mode === 'hologram';

      chestGroup.visible = isMannequin;
      pelvisGroup.visible = isMannequin;
      headGroup.scale.setScalar(isMannequin ? 1 : isHologram ? 0.82 : 0.72);

      if (isHologram) {
        limbMat.color.set('#00F0FF');
        limbMat.emissive.set('#0891B2');
        limbMat.emissiveIntensity = 0.9;
        limbMat.roughness = 0.15;
        limbMat.metalness = 0.35;
        limbMat.wireframe = true;

        jointMat.color.set('#FF6B00');
        jointMat.emissive.set('#EA580C');
        jointMat.emissiveIntensity = 0.85;
        gridMat.opacity = 0.78;
      } else {
        limbMat.color.set('#38BDF8');
        limbMat.emissive.set('#000000');
        limbMat.emissiveIntensity = 0;
        limbMat.roughness = 0.35;
        limbMat.metalness = 0.65;
        limbMat.wireframe = false;

        jointMat.color.set('#E2E8F0');
        jointMat.emissive.set('#000000');
        jointMat.emissiveIntensity = 0;
        gridMat.opacity = 0.45;
      }

      // Tint ring accent amber when 90-degree tutting lock engages (or orange-cyan in hologram)
      ringMat.color.set(isTuttingLockedRef.current ? '#F59E0B' : isHologram ? '#FF6B00' : '#06B6D4');
      ringMat.emissive.set(isTuttingLockedRef.current ? '#D97706' : isHologram ? '#EA580C' : '#0891B2');

      for (let i = 0; i < RIG_BONE_PAIRS.length; i++) {
        const [a, b, r] = RIG_BONE_PAIRS[i];
        _vecA.copy(smoothedPts[a]);
        _vecA.y += yOffset;
        _vecB.copy(smoothedPts[b]);
        _vecB.y += yOffset;

        _mid.addVectors(_vecA, _vecB).multiplyScalar(0.5);
        _dir.subVectors(_vecB, _vecA);
        const len = Math.max(0.01, _dir.length());
        _dir.divideScalar(len);
        _quat.setFromUnitVectors(_up, _dir);

        const mesh = boneMeshes[i];
        mesh.position.copy(_mid);
        mesh.quaternion.copy(_quat);
        const radiusScale = isMannequin ? r : isHologram ? r * 0.58 : r * 0.45;
        mesh.scale.set(radiusScale, len, radiusScale);
      }

      // Key joints
      for (let i = 0; i < KEY_JOINT_INDICES.length; i++) {
        const idx = KEY_JOINT_INDICES[i];
        _vecA.copy(smoothedPts[idx]);
        _vecA.y += yOffset;
        jointGroups[i].group.position.copy(_vecA);
        jointGroups[i].group.scale.setScalar(isMannequin ? 1 : isHologram ? 0.78 : 0.65);
      }

      // Head, Chest, Pelvis orientation & placement
      _vecA.copy(smoothedPts[0]);
      _vecA.y += yOffset + 0.03;
      headGroup.position.copy(_vecA);

      _vecA.addVectors(smoothedPts[11], smoothedPts[12]).multiplyScalar(0.5);
      _vecB.addVectors(smoothedPts[23], smoothedPts[24]).multiplyScalar(0.5);
      _mid.lerpVectors(_vecB, _vecA, 0.56);
      _mid.y += yOffset;
      chestGroup.position.copy(_mid);
      _dir.subVectors(_vecA, _vecB).normalize();
      chestGroup.quaternion.setFromUnitVectors(_up, _dir);

      _vecB.y += yOffset;
      pelvisGroup.position.copy(_vecB);
      contactPlane.position.set(_vecB.x, 0.025, _vecB.z);

      // Update 42 hand joint instances
      const showHands = enableHandsRef.current;
      handInstances.visible = showHands;
      if (showHands) {
        const lHand = leftHandRef.current;
        const rHand = rightHandRef.current;
        _scale.set(1, 1, 1);
        for (let i = 0; i < 21; i++) {
          if (lHand && lHand[i]) {
            toWorldPos(lHand[i], _vecA);
            _vecA.y += yOffset;
            _mat4.compose(_vecA, _quat.identity(), _scale);
          } else {
            _mat4.makeScale(0, 0, 0);
          }
          handInstances.setMatrixAt(i, _mat4);

          if (rHand && rHand[i]) {
            toWorldPos(rHand[i], _vecA);
            _vecA.y += yOffset;
            _mat4.compose(_vecA, _quat.identity(), _scale);
          } else {
            _mat4.makeScale(0, 0, 0);
          }
          handInstances.setMatrixAt(21 + i, _mat4);
        }
        handInstances.instanceMatrix.needsUpdate = true;
      }
    };

    const xrTick = () => {
      if (disposed) return;
      const delta = Math.min(0.05, clock.getDelta());
      updateRigFromLandmarks(delta);
      renderer.render(scene, camera);
    };
    xrTickRef.current = xrTick;

    const tick = () => {
      if (disposed || activeXrSessionRef.current) return;
      const delta = Math.min(0.05, clock.getDelta());

      updateRigFromLandmarks(delta);

      if (transitionActiveRef.current) {
        camera.position.x = THREE.MathUtils.damp(camera.position.x, _camGoal.x, 8, delta);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, _camGoal.y, 8, delta);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, _camGoal.z, 8, delta);
        controls.target.x = THREE.MathUtils.damp(controls.target.x, _targetGoal.x, 8, delta);
        controls.target.y = THREE.MathUtils.damp(controls.target.y, _targetGoal.y, 8, delta);
        controls.target.z = THREE.MathUtils.damp(controls.target.z, _targetGoal.z, 8, delta);
        if (camera.position.distanceTo(_camGoal) < 0.02) {
          transitionActiveRef.current = false;
        }
      }

      controls.update();
      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };

    const scheduleNextStandardFrame = () => {
      if (disposed || activeXrSessionRef.current) return;
      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };
    resumeStandardLoopRef.current = scheduleNextStandardFrame;

    scheduleNextStandardFrame();

    return () => {
      disposed = true;
      xrTickRef.current = null;
      resumeStandardLoopRef.current = null;
      rendererRef.current = null;
      renderer.setAnimationLoop(null);
      if (activeXrSessionRef.current) {
        activeXrSessionRef.current.end().catch(() => {});
        activeXrSessionRef.current = null;
      }
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      ro.disconnect();
      controls.removeEventListener('start', onControlStart);
      controls.dispose();
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);

      scene.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const m = obj as THREE.Mesh;
          m.geometry.dispose();
          if (Array.isArray(m.material)) {
            m.material.forEach((mat) => mat.dispose());
          } else {
            m.material.dispose();
          }
        }
      });
      envTexture.dispose();
      shadowTex.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [landmarksRef, leftHandRef, rightHandRef, isTuttingLockedRef]);

  return (
    <section
      className={`flex flex-col bg-[#11161F] border border-white/[0.08] rounded-xl overflow-hidden ${
        isExpanded ? 'fixed inset-4 z-40 min-h-[85vh]' : 'min-h-[480px]'
      }`}
    >
      {/* Top Minimal Viewport Header */}
      <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-white/[0.08]">
        <div>
          <h2 className="text-sm font-semibold text-slate-100">03. 3D Skeletal Rig Viewport</h2>
          <p className="text-xs text-slate-400">
            WebGL Studio ·{' '}
            {rigMode === 'mannequin'
              ? 'Articulated Mannequin'
              : rigMode === 'skeleton'
              ? 'Wireframe Bones'
              : 'XR Hologram Stage'}
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleToggleVr}
            title={xrSupported ? 'Launch WebXR VR session' : 'Preview 3D Hologram / WebXR stage'}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              xrActive
                ? 'bg-amber-500 text-slate-950 font-semibold'
                : 'bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-300 border border-cyan-500/30'
            }`}
          >
            <Glasses className="w-3.5 h-3.5" />
            {xrActive ? 'Exit VR' : xrSupported ? 'Enter VR' : 'XR Hologram'}
          </button>
          <button
            type="button"
            onClick={() => setIsExpanded((v) => !v)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md bg-white/[0.06] hover:bg-white/[0.12] text-slate-200 transition-colors whitespace-nowrap shrink-0"
          >
            {isExpanded ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
            {isExpanded ? 'Exit Expand' : 'Expand 3D'}
          </button>
        </div>
      </div>

      {xrNotice && (
        <div className="flex items-center justify-between gap-2 px-4 py-1.5 bg-[#0E1520] border-b border-white/[0.08] text-xs text-cyan-300">
          <span>{xrNotice}</span>
          <button
            type="button"
            onClick={() => setXrNotice(null)}
            className="text-slate-400 hover:text-white text-[11px] whitespace-nowrap"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Unobstructed 3D Canvas Stage + Collapsible Bottom Dock */}
      <div className="relative flex-1 min-h-[340px] bg-[#0A0D12]">
        {/* Isolated empty mount container for WebGL */}
        <div ref={mountRef} className="w-full h-full min-h-[340px]" />

        {contextLost && (
          <div className="absolute inset-0 bg-[#0A0D12]/95 flex flex-col items-center justify-center p-6 text-center">
            <p className="text-sm font-medium text-slate-200 mb-1">WebGL Context Interrupted</p>
            <p className="text-xs text-slate-400">Restoring 3D viewport hardware context...</p>
          </div>
        )}

        {/* Collapsible Bottom Control Dock (solid dark surface, zero backdrop-blur over WebGL) */}
        <div className="absolute bottom-3 left-1/2 -translate-x-1/2 flex flex-col items-center max-w-[94%] z-10">
          <button
            type="button"
            onClick={() => setDockCollapsed((c) => !c)}
            className="px-3 py-1 text-[11px] font-medium bg-[#161C27] border border-white/[0.12] border-b-0 rounded-t-md text-slate-300 hover:text-white transition-colors whitespace-nowrap"
          >
            {dockCollapsed ? 'Show Rig Controls' : 'Hide Controls'}
          </button>

          {!dockCollapsed && (
            <div className="flex flex-wrap items-center justify-center gap-2 px-3 py-2 bg-[#161C27] border border-white/[0.12] rounded-lg shadow-lg">
              {/* Camera Presets */}
              <div className="flex items-center gap-1 bg-[#0A0D12] p-0.5 rounded border border-white/[0.08]">
                {(Object.keys(CAMERA_PRESETS) as CameraPreset[]).map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => applyCameraPreset(preset)}
                    className={`px-2 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                      cameraPreset === preset
                        ? 'bg-cyan-500 text-slate-950 font-semibold'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    {CAMERA_PRESETS[preset].label}
                  </button>
                ))}
              </div>

              {/* Rig Style */}
              <div className="flex items-center gap-1 bg-[#0A0D12] p-0.5 rounded border border-white/[0.08]">
                <button
                  type="button"
                  onClick={() => setRigMode('mannequin')}
                  className={`px-2 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                    rigMode === 'mannequin'
                      ? 'bg-white/[0.14] text-white'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  Mannequin
                </button>
                <button
                  type="button"
                  onClick={() => setRigMode('skeleton')}
                  className={`px-2 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                    rigMode === 'skeleton'
                      ? 'bg-white/[0.14] text-white'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  Bones
                </button>
                <button
                  type="button"
                  onClick={() => setRigMode('hologram')}
                  className={`px-2 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                    rigMode === 'hologram'
                      ? 'bg-cyan-500 text-slate-950 font-semibold'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  Hologram
                </button>
              </div>

              <button
                type="button"
                onClick={() => applyCameraPreset('threeQuarter')}
                title="Reset camera"
                className="p-1.5 rounded bg-white/[0.06] hover:bg-white/[0.12] text-slate-300 transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
