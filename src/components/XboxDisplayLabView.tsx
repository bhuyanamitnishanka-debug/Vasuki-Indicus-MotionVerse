import React, { useEffect, useRef, useState } from 'react';
import { Download, Copy, Check, ShieldCheck, Play } from 'lucide-react';
import { generateProceduralPose } from '../data/presets';
import { downloadTextFile, LCD_COMPOSITOR_HLSL } from '../engine/exporters';
import { CanvasPresenter } from '../framebuffer/CanvasPresenter';
import { FramebufferTestResult, MotionFramebuffer } from '../framebuffer/MotionFramebuffer';
import { BiomechanicalTelemetry, DanceStylePreset, LandmarkPoint } from '../types/motion';

interface XboxDisplayLabViewProps {
  landmarksRef: React.MutableRefObject<LandmarkPoint[]>;
  activePreset: DanceStylePreset;
  telemetry: BiomechanicalTelemetry;
}

type LcdPaletteId = 'dmg' | 'cyan' | 'amber' | 'mono';

const LCD_PALETTES: Record<
  LcdPaletteId,
  { name: string; shades: [string, string, string, string]; rgb: Array<[number, number, number]> }
> = {
  dmg: {
    name: 'DMG Olive Matrix',
    shades: ['#0F380F', '#306230', '#8BAC0F', '#9BBC0F'],
    rgb: [
      [15, 56, 15],
      [48, 98, 48],
      [139, 172, 15],
      [155, 188, 15],
    ],
  },
  cyan: {
    name: 'Cyan Phosphor',
    shades: ['#07131A', '#0E3A4D', '#06B6D4', '#A5F3FC'],
    rgb: [
      [7, 19, 26],
      [14, 58, 77],
      [6, 182, 212],
      [165, 243, 252],
    ],
  },
  amber: {
    name: 'DirectX Amber Debug',
    shades: ['#160E04', '#5C3408', '#F59E0B', '#FDE68A'],
    rgb: [
      [22, 14, 4],
      [92, 52, 8],
      [245, 158, 11],
      [253, 230, 138],
    ],
  },
  mono: {
    name: 'Monochrome Studio',
    shades: ['#0A0D12', '#334155', '#94A3B8', '#F8FAFC'],
    rgb: [
      [10, 13, 18],
      [51, 65, 85],
      [148, 163, 184],
      [248, 250, 252],
    ],
  },
};

const SKELETON_EDGES: Array<[number, number]> = [
  [11, 12], [11, 13], [13, 15], [12, 14], [14, 16],
  [11, 23], [12, 24], [23, 24], [23, 25], [25, 27],
  [27, 31], [24, 26], [26, 28], [28, 32], [0, 11], [0, 12],
];

const FB_W = 160;
const FB_H = 144;
const TILE_SIZE = 8;
const TILE_COLS = 32; // 256 / 8
const TILE_ROWS = 32; // 256 / 8

function packArgb(rgb: [number, number, number]): number {
  return (0xff000000 | (rgb[0] << 16) | (rgb[1] << 8) | rgb[2]) >>> 0;
}

export const XboxDisplayLabView: React.FC<XboxDisplayLabViewProps> = ({
  landmarksRef,
  activePreset,
  telemetry,
}) => {
  const lcdCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const tileCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const [paletteId, setPaletteId] = useState<LcdPaletteId>('cyan');
  const [showPixelGrid, setShowPixelGrid] = useState(true);
  const [showScanlines, setShowScanlines] = useState(true);
  const [animateStandalone, setAnimateStandalone] = useState(true);
  const [activeTileCount, setActiveTileCount] = useState(0);
  const [copiedShader, setCopiedShader] = useState(false);
  const [fbTests, setFbTests] = useState<FramebufferTestResult[]>(() =>
    MotionFramebuffer.runVerificationSuite()
  );

  const paletteRef = useRef(paletteId);
  const gridRef = useRef(showPixelGrid);
  const scanlineRef = useRef(showScanlines);
  const standaloneRef = useRef(animateStandalone);
  const presetRef = useRef(activePreset);

  useEffect(() => {
    paletteRef.current = paletteId;
  }, [paletteId]);

  useEffect(() => {
    gridRef.current = showPixelGrid;
  }, [showPixelGrid]);

  useEffect(() => {
    scanlineRef.current = showScanlines;
  }, [showScanlines]);

  useEffect(() => {
    standaloneRef.current = animateStandalone;
  }, [animateStandalone]);

  useEffect(() => {
    presetRef.current = activePreset;
  }, [activePreset]);

  useEffect(() => {
    const fb = new MotionFramebuffer();
    let presenter: CanvasPresenter | null = null;
    let presenterCanvas: HTMLCanvasElement | null = null;
    const tileOccupied = new Uint8Array(TILE_COLS * TILE_ROWS);
    let rafId = 0;
    let tSec = 0;
    let lastTime = performance.now();
    let lastHudSync = 0;

    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      tSec += dt;

      const pal = LCD_PALETTES[paletteRef.current];
      const bgColor = packArgb(pal.rgb[0]);
      const gridColor = packArgb(pal.rgb[1]);
      const boneColor = packArgb(pal.rgb[2]);
      const jointColor = packArgb(pal.rgb[3]);

      const liveLms = landmarksRef.current;
      const lms = standaloneRef.current
        ? generateProceduralPose(presetRef.current.id, tSec).landmarks
        : liveLms;

      // Clear 160x144 MotionFramebuffer and render floor horizon markers
      fb.clear(bgColor);
      for (let x = 0; x < FB_W; x += 8) {
        for (let y = 112; y < FB_H; y += 8) {
          fb.setPixel(x, y, gridColor);
        }
      }
      for (let x = 0; x < FB_W; x++) {
        fb.setPixel(x, 130, gridColor);
      }

      if (lms && lms.length >= 29) {
        for (const [a, b] of SKELETON_EDGES) {
          const p1 = lms[a];
          const p2 = lms[b];
          if (!p1 || !p2) continue;
          fb.drawLine(p1.x * FB_W, p1.y * FB_H, p2.x * FB_W, p2.y * FB_H, boneColor);
        }
        for (let i = 0; i < lms.length; i++) {
          const p = lms[i];
          const isMajor =
            i === 0 || i === 11 || i === 12 || i === 13 || i === 14 || i === 15 || i === 16 || i === 23 || i === 24;
          fb.drawJoint(p.x * FB_W, p.y * FB_H, jointColor, isMajor ? 2 : 1);
        }
      }

      // Compute 256x256 tile-map occupancy from active MotionFramebuffer pixels
      const buf = fb.getBuffer();
      tileOccupied.fill(0);
      let occupiedSum = 0;
      const vpTileCols = FB_W / TILE_SIZE; // 20
      const vpTileRows = FB_H / TILE_SIZE; // 18

      for (let tr = 0; tr < vpTileRows; tr++) {
        for (let tc = 0; tc < vpTileCols; tc++) {
          let active = false;
          for (let py = 0; py < TILE_SIZE && !active; py++) {
            const rowOff = (tr * TILE_SIZE + py) * FB_W + tc * TILE_SIZE;
            for (let px = 0; px < TILE_SIZE; px++) {
              const pxVal = buf[rowOff + px];
              if (pxVal === boneColor || pxVal === jointColor) {
                active = true;
                break;
              }
            }
          }
          if (active) {
            tileOccupied[tr * TILE_COLS + tc] = 1;
            occupiedSum++;
          }
        }
      }

      // Present MotionFramebuffer onto 160x144 HTML5 Canvas via CanvasPresenter
      const lcdCanvas = lcdCanvasRef.current;
      if (lcdCanvas) {
        if (!presenter || presenterCanvas !== lcdCanvas) {
          presenter = new CanvasPresenter(lcdCanvas);
          presenterCanvas = lcdCanvas;
        }
        presenter.present(buf, fb.width, fb.height, {
          enableScanlines: scanlineRef.current,
        });
      }

      // Render 256x256 Tile-Map Memory Inspector canvas
      const tileCanvas = tileCanvasRef.current;
      if (tileCanvas) {
        const tCtx = tileCanvas.getContext('2d');
        if (tCtx) {
          tCtx.fillStyle = '#0A0D12';
          tCtx.fillRect(0, 0, 256, 256);

          for (let r = 0; r < TILE_ROWS; r++) {
            for (let c = 0; c < TILE_COLS; c++) {
              const inViewport = r < vpTileRows && c < vpTileCols;
              const isActive = tileOccupied[r * TILE_COLS + c] === 1;
              if (isActive) {
                tCtx.fillStyle = pal.shades[2];
                tCtx.fillRect(c * 8 + 1, r * 8 + 1, 6, 6);
              } else if (inViewport) {
                tCtx.fillStyle = 'rgba(255, 255, 255, 0.04)';
                tCtx.fillRect(c * 8 + 1, r * 8 + 1, 6, 6);
              } else {
                tCtx.fillStyle = 'rgba(255, 255, 255, 0.015)';
                tCtx.fillRect(c * 8 + 1, r * 8 + 1, 6, 6);
              }
            }
          }

          tCtx.strokeStyle = pal.shades[3];
          tCtx.lineWidth = 1.5;
          tCtx.strokeRect(0.75, 0.75, FB_W - 1.5, FB_H - 1.5);
        }
      }

      if (now - lastHudSync > 120) {
        lastHudSync = now;
        setActiveTileCount(occupiedSum);
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [landmarksRef]);

  const handleCopyShader = async () => {
    try {
      await navigator.clipboard.writeText(LCD_COMPOSITOR_HLSL);
      setCopiedShader(true);
      window.setTimeout(() => setCopiedShader(false), 1800);
    } catch {
      // Ignore clipboard restriction
    }
  };

  const activePal = LCD_PALETTES[paletteId];
  const vramBytes = activeTileCount * 16; // 2bpp 8x8 tile = 16 bytes

  return (
    <div className="space-y-6">
      {/* Intro & Display Controller Controls */}
      <div className="bg-[#11161F] border border-white/[0.08] rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-100">
            Xbox GPU LCD Display Lab (160×144 Framebuffer & 256×256 Tile-Map)
          </h2>
          <p className="text-sm text-slate-400 mt-0.5 max-w-3xl">
            Educational graphics-pipeline subsystem inspired by tile-map memory, 160×144 hardware framebuffers, and DirectX/HLSL display compositors.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setAnimateStandalone((s) => !s)}
            className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap ${
              animateStandalone
                ? 'bg-cyan-500/15 border-cyan-500/40 text-cyan-300'
                : 'bg-white/[0.05] border-white/[0.08] text-slate-300'
            }`}
          >
            {animateStandalone ? 'Source: Preset Loop' : 'Source: Live Capture Stream'}
          </button>
          <button
            type="button"
            onClick={() => setShowPixelGrid((v) => !v)}
            className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap ${
              showPixelGrid
                ? 'bg-white/[0.12] border-white/20 text-white'
                : 'bg-white/[0.04] border-white/[0.08] text-slate-400'
            }`}
          >
            Matrix Grid {showPixelGrid ? 'On' : 'Off'}
          </button>
          <button
            type="button"
            onClick={() => setShowScanlines((v) => !v)}
            className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap ${
              showScanlines
                ? 'bg-white/[0.12] border-white/20 text-white'
                : 'bg-white/[0.04] border-white/[0.08] text-slate-400'
            }`}
          >
            Scanlines {showScanlines ? 'On' : 'Off'}
          </button>
        </div>
      </div>

      {/* Main Dual Hardware Viewports */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* 160x144 LCD Framebuffer Output */}
        <section className="lg:col-span-7 bg-[#11161F] border border-white/[0.08] rounded-xl overflow-hidden flex flex-col">
          <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-white/[0.08]">
            <div>
              <h3 className="text-sm font-semibold text-slate-100">
                01. 160×144 LCD Framebuffer Output
              </h3>
              <p className="text-xs text-slate-400 font-mono tabular-nums">
                2bpp 4-Shade Quantized · {activePreset.shortLabel} · {telemetry.tuttingState}
              </p>
            </div>

            <div className="flex items-center gap-1 bg-[#0A0D12] p-0.5 rounded-lg border border-white/[0.08]">
              {(Object.keys(LCD_PALETTES) as LcdPaletteId[]).map((pid) => (
                <button
                  key={pid}
                  type="button"
                  onClick={() => setPaletteId(pid)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    paletteId === pid
                      ? 'bg-cyan-500 text-slate-950 font-semibold'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {LCD_PALETTES[pid].name.split(' ')[0]}
                </button>
              ))}
            </div>
          </div>

          <div className="p-6 bg-[#0A0D12] flex-1 flex flex-col items-center justify-center">
            <div className="relative w-full max-w-[520px] aspect-[160/144] border border-white/[0.15] rounded-lg overflow-hidden bg-black">
              <canvas
                ref={lcdCanvasRef}
                width={FB_W}
                height={FB_H}
                className="w-full h-full block"
                style={{ imageRendering: 'pixelated' }}
              />
              {showPixelGrid && (
                <div
                  className="absolute inset-0 pointer-events-none opacity-25"
                  style={{
                    backgroundImage:
                      'linear-gradient(to right, rgba(0,0,0,0.6) 1px, transparent 1px), linear-gradient(to bottom, rgba(0,0,0,0.6) 1px, transparent 1px)',
                    backgroundSize: 'calc(100% / 160) calc(100% / 144)',
                  }}
                />
              )}
            </div>

            {/* 4-Shade Swatch Bar */}
            <div className="mt-4 flex items-center gap-4 text-xs text-slate-400 font-mono">
              {activePal.shades.map((hex, i) => (
                <div key={hex} className="flex items-center gap-1.5">
                  <span
                    className="w-3.5 h-3.5 rounded-sm border border-white/20 inline-block"
                    style={{ backgroundColor: hex }}
                  />
                  <span>S{i}</span>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* 256x256 Tile-Map Memory Inspector */}
        <section className="lg:col-span-5 bg-[#11161F] border border-white/[0.08] rounded-xl overflow-hidden flex flex-col">
          <div className="px-4 py-3 border-b border-white/[0.08]">
            <h3 className="text-sm font-semibold text-slate-100">
              02. 256×256 Tile-Map VRAM Inspector
            </h3>
            <p className="text-xs text-slate-400">
              32×32 Tile Grid (8×8 px tiles) · White boundary = 160×144 Scanout
            </p>
          </div>

          <div className="p-6 bg-[#0A0D12] flex-1 flex flex-col items-center justify-center">
            <canvas
              ref={tileCanvasRef}
              width={256}
              height={256}
              className="w-full max-w-[300px] aspect-square border border-white/[0.12] rounded"
              style={{ imageRendering: 'pixelated' }}
            />

            <div className="w-full mt-5 grid grid-cols-3 gap-3 border-t border-white/[0.08] pt-4 text-center">
              <div>
                <div className="text-xs text-slate-400">Active Tiles</div>
                <div className="text-base font-semibold font-mono tabular-nums text-cyan-300 mt-0.5">
                  {activeTileCount} / 360
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-400">Tile VRAM</div>
                <div className="text-base font-semibold font-mono tabular-nums text-slate-100 mt-0.5">
                  {vramBytes} B
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-400">Occupancy</div>
                <div className="text-base font-semibold font-mono tabular-nums text-amber-300 mt-0.5">
                  {Math.round((activeTileCount / 360) * 100)}%
                </div>
              </div>
            </div>
          </div>
        </section>
      </div>

      {/* MotionFramebuffer Automated Verification Suite */}
      <section className="bg-[#11161F] border border-white/[0.08] rounded-xl overflow-hidden">
        <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-white/[0.08]">
          <div>
            <h3 className="text-sm font-semibold text-slate-100">
              03. MotionFramebuffer Automated Verification (160×144 ARGB32 / RGB565)
            </h3>
            <p className="text-xs text-slate-400 font-mono tabular-nums">
              23,040 px buffer · 46,080 B RGB565 scanout · {fbTests.filter((t) => t.passed).length}/{fbTests.length} checks passed
            </p>
          </div>
          <button
            type="button"
            onClick={() => setFbTests(MotionFramebuffer.runVerificationSuite())}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md bg-white/[0.06] hover:bg-white/[0.12] text-slate-200 transition-colors whitespace-nowrap shrink-0"
          >
            <Play className="w-3.5 h-3.5" />
            Re-run Framebuffer Checks
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 divide-y sm:divide-y-0 sm:divide-x divide-white/[0.06]">
          {fbTests.map((t) => (
            <div key={t.name} className="p-4 space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-slate-200">{t.name}</span>
                <ShieldCheck
                  className={`w-3.5 h-3.5 shrink-0 ${t.passed ? 'text-emerald-400' : 'text-amber-400'}`}
                />
              </div>
              <div className="text-xs font-mono tabular-nums text-slate-400">{t.detail}</div>
            </div>
          ))}
        </div>
      </section>

      {/* HLSL Compositor Shader Reference */}
      <section className="bg-[#11161F] border border-white/[0.08] rounded-xl overflow-hidden">
        <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-white/[0.08]">
          <div>
            <h3 className="text-sm font-semibold text-slate-100">
              04. DirectX / HLSL Display Compositor Reference (lcd_compositor.hlsl)
            </h3>
            <p className="text-xs text-slate-400">
              Point-sampled 160×144 framebuffer pass with sub-pixel grid and scanline modulation.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleCopyShader}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md bg-white/[0.06] hover:bg-white/[0.12] text-slate-200 transition-colors"
            >
              {copiedShader ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              {copiedShader ? 'Copied' : 'Copy HLSL'}
            </button>
            <button
              type="button"
              onClick={() => downloadTextFile('lcd_compositor.hlsl', LCD_COMPOSITOR_HLSL, 'text/plain')}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-semibold transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              Download .HLSL
            </button>
          </div>
        </div>
        <pre className="p-4 text-xs font-mono text-slate-300 bg-[#0A0D12] overflow-x-auto leading-relaxed">
          {LCD_COMPOSITOR_HLSL}
        </pre>
      </section>
    </div>
  );
};
