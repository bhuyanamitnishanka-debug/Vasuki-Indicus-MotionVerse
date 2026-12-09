import React, { useMemo, useRef, useState } from 'react';
import { Download, Copy, Check, Upload, FileCode2, ShieldCheck, AlertTriangle } from 'lucide-react';
import {
  ADOBE_XR_BRIDGE_PY,
  buildAfterEffectsJsx,
  buildBvhString,
  buildJsonDataset,
  buildPremiereMarkersCsv,
  buildWebXrHologramJson,
  downloadTextFile,
  GATI_TO_XBOX_BVH_8LANG_PY,
  JSON_TO_BVH_XBOX_PY,
  PREMIERE_MARKER_EXPORT_PY,
  validateTakeForExport,
} from '../engine/exporters';
import { ExportSchemaMode, MotionTake } from '../types/motion';

interface ExportBridgeViewProps {
  takes: MotionTake[];
  selectedTakeId: string | null;
  onSelectTakeId: (id: string) => void;
  exportSchema: ExportSchemaMode;
  onExportSchemaChange: (mode: ExportSchemaMode) => void;
  onImportTake: (take: MotionTake) => void;
  onCreateSampleTake: (presetId: string) => void;
}

type PreviewTab =
  | 'bvh'
  | 'json'
  | 'premiere_csv'
  | 'ae_jsx'
  | 'webxr_json'
  | 'python_8lang'
  | 'python_adobe_xr'
  | 'python_premiere'
  | 'python_std';

export const ExportBridgeView: React.FC<ExportBridgeViewProps> = ({
  takes,
  selectedTakeId,
  onSelectTakeId,
  exportSchema,
  onExportSchemaChange,
  onImportTake,
  onCreateSampleTake,
}) => {
  const [previewTab, setPreviewTab] = useState<PreviewTab>('bvh');
  const [copied, setCopied] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const activeTake = useMemo(
    () => takes.find((t) => t.id === selectedTakeId) ?? takes[0] ?? null,
    [takes, selectedTakeId]
  );

  const validation = useMemo(() => validateTakeForExport(activeTake), [activeTake]);
  const bvhContent = useMemo(() => (activeTake ? buildBvhString(activeTake) : ''), [activeTake]);
  const jsonContent = useMemo(
    () => (activeTake ? buildJsonDataset(activeTake, exportSchema) : ''),
    [activeTake, exportSchema]
  );
  const premiereCsvContent = useMemo(
    () => (activeTake ? buildPremiereMarkersCsv(activeTake) : ''),
    [activeTake]
  );
  const afterEffectsJsxContent = useMemo(
    () => (activeTake ? buildAfterEffectsJsx(activeTake) : ''),
    [activeTake]
  );
  const webXrJsonContent = useMemo(
    () => (activeTake ? buildWebXrHologramJson(activeTake) : ''),
    [activeTake]
  );

  const fullTabContent = useMemo(() => {
    if (previewTab === 'python_std') return JSON_TO_BVH_XBOX_PY;
    if (previewTab === 'python_8lang') return GATI_TO_XBOX_BVH_8LANG_PY;
    if (previewTab === 'python_adobe_xr') return ADOBE_XR_BRIDGE_PY;
    if (previewTab === 'python_premiere') return PREMIERE_MARKER_EXPORT_PY;
    if (!activeTake) return '';
    if (previewTab === 'bvh') return bvhContent;
    if (previewTab === 'json') return jsonContent;
    if (previewTab === 'premiere_csv') return premiereCsvContent;
    if (previewTab === 'ae_jsx') return afterEffectsJsxContent;
    return webXrJsonContent;
  }, [
    previewTab,
    activeTake,
    bvhContent,
    jsonContent,
    premiereCsvContent,
    afterEffectsJsxContent,
    webXrJsonContent,
  ]);

  const previewText = useMemo(() => {
    if (!fullTabContent) return 'Record or generate a sample take to inspect export output.';
    const lines = fullTabContent.split('\n');
    return (
      lines.slice(0, 120).join('\n') +
      (lines.length > 120 ? `\n... (${lines.length - 120} more lines)` : '')
    );
  }, [fullTabContent]);

  const safeSlug = (name: string) =>
    name.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') || 'vasuki_take';

  const handleCopy = async () => {
    if (!fullTabContent) return;
    try {
      await navigator.clipboard.writeText(fullTabContent);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard blocked
    }
  };

  const handleImportJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportError(null);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const rawSeq = parsed.sequence || parsed.gati_mala;
      if (!Array.isArray(rawSeq) || rawSeq.length === 0) {
        setImportError('JSON must contain a non-empty "sequence" or "gati_mala" frame array.');
        return;
      }
      const imported: MotionTake = {
        id: `take_import_${Date.now()}`,
        name: parsed.take_name || file.name.replace(/\.json$/i, ''),
        stylePresetId: parsed.style_preset || parsed.nritya_shaili || 'tutting_locks',
        createdAt: new Date().toISOString(),
        fps: parsed.fps || 30,
        durationMs: parsed.duration_ms || rawSeq.length * 33,
        totalFrames: rawSeq.length,
        peakMetrics: parsed.peak_metrics || {
          maxAngularVelocity: 0,
          tuttingLockFrames: 0,
          roboticFreezeCount: 0,
          totalFootTwists: 0,
          inversionEvents: 0,
          avgPostureMatchPct: 100,
        },
        sequence: rawSeq.map((f: Record<string, unknown>, idx: number) => ({
          frame_index: (f.frame_index as number) ?? (f.chitra_kramank as number) ?? idx,
          timestamp_ms: (f.timestamp_ms as number) ?? (f.samay_ms as number) ?? idx * 33,
          youtube_sync_sec: (f.youtube_sync_sec as number) ?? 0,
          angles: (f.angles as MotionTake['sequence'][0]['angles']) ?? {
            leftElbow: 90,
            rightElbow: 90,
            leftShoulder: 90,
            rightShoulder: 90,
            leftKnee: 170,
            rightKnee: 170,
            leftHip: 170,
            rightHip: 170,
          },
          telemetry: (f.telemetry as MotionTake['sequence'][0]['telemetry']) ?? {
            angularVelocityDegPerSec: 0,
            tuttingState: 'CHALAYAMAN_FLOW',
            leftTuttingLock: false,
            rightTuttingLock: false,
            isRoboticFreeze: false,
            freezeDurationMs: 0,
            footTwistCount: 0,
            inversionRatio: 0,
            isInverted: false,
            postureMatchPct: 100,
          },
          landmarks:
            (f.landmarks as MotionTake['sequence'][0]['landmarks']) ??
            (f.body_landmarks as MotionTake['sequence'][0]['landmarks']) ??
            (f.akshi_bindu as MotionTake['sequence'][0]['landmarks']) ??
            [],
        })),
      };
      onImportTake(imported);
    } catch {
      setImportError('Invalid JSON file. Could not parse motion sequence.');
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Controls */}
      <div className="bg-[#11161F] border border-white/[0.08] rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-100">
            Game Engine, Adobe Audio/Visual & WebXR Export Bridge
          </h2>
          <p className="text-sm text-slate-400 mt-0.5">
            Exports .BVH skeletal rigs, 75-joint AI JSON, Premiere Pro beat-marker CSVs, After Effects .JSX keyframe scripts, and WebXR spatial holograms.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            onChange={handleImportJson}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg bg-white/[0.06] hover:bg-white/[0.12] text-slate-200 transition-colors whitespace-nowrap"
          >
            <Upload className="w-3.5 h-3.5" />
            Import JSON
          </button>
          <button
            type="button"
            onClick={() =>
              downloadTextFile('gati_to_xbox_bvh.py', GATI_TO_XBOX_BVH_8LANG_PY, 'text/x-python')
            }
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg bg-white/[0.06] hover:bg-white/[0.12] text-slate-200 transition-colors whitespace-nowrap"
          >
            <FileCode2 className="w-3.5 h-3.5" />
            gati_to_xbox_bvh.py
          </button>
          <button
            type="button"
            onClick={() =>
              downloadTextFile('adobe_xr_bridge.py', ADOBE_XR_BRIDGE_PY, 'text/x-python')
            }
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg bg-white/[0.06] hover:bg-white/[0.12] text-slate-200 transition-colors whitespace-nowrap"
          >
            <FileCode2 className="w-3.5 h-3.5" />
            adobe_xr_bridge.py
          </button>
          <button
            type="button"
            onClick={() =>
              downloadTextFile('premiere_marker_export.py', PREMIERE_MARKER_EXPORT_PY, 'text/x-python')
            }
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg bg-white/[0.06] hover:bg-white/[0.12] text-slate-200 transition-colors whitespace-nowrap"
          >
            <FileCode2 className="w-3.5 h-3.5" />
            premiere_marker_export.py
          </button>
        </div>
      </div>

      {importError && (
        <div className="bg-amber-500/10 border border-amber-500/30 rounded-lg px-4 py-2.5 text-xs text-amber-200">
          {importError}
        </div>
      )}

      {/* Main Split Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Config & Validation Column */}
        <div className="lg:col-span-4 space-y-4">
          <div className="bg-[#11161F] border border-white/[0.08] rounded-xl p-5 space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1.5">
                Selected Motion Take
              </label>
              {takes.length > 0 ? (
                <select
                  value={activeTake?.id ?? ''}
                  onChange={(e) => onSelectTakeId(e.target.value)}
                  className="w-full bg-[#0A0D12] border border-white/[0.12] rounded-lg px-3 py-2 text-sm text-slate-100 focus:outline-none focus:border-cyan-500"
                >
                  {takes.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name} ({t.totalFrames} frames)
                    </option>
                  ))}
                </select>
              ) : (
                <button
                  type="button"
                  onClick={() => onCreateSampleTake('tutting_locks')}
                  className="w-full px-3 py-2 text-xs font-semibold rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 transition-colors"
                >
                  Generate Sample Take to Export
                </button>
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1.5">
                JSON Dataset Schema
              </label>
              <div className="grid grid-cols-2 gap-1.5 bg-[#0A0D12] p-1 rounded-lg border border-white/[0.08]">
                <button
                  type="button"
                  onClick={() => onExportSchemaChange('trilingual')}
                  className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors ${
                    exportSchema === 'trilingual'
                      ? 'bg-cyan-500 text-slate-950 font-semibold'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  Trilingual Indic
                </button>
                <button
                  type="button"
                  onClick={() => onExportSchemaChange('standard')}
                  className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors ${
                    exportSchema === 'standard'
                      ? 'bg-cyan-500 text-slate-950 font-semibold'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  Standard English
                </button>
              </div>
            </div>

            {activeTake && (
              <div className="pt-2 border-t border-white/[0.08] space-y-2">
                <button
                  type="button"
                  disabled={!validation.isValid}
                  onClick={() =>
                    downloadTextFile(
                      `${safeSlug(activeTake.name)}.bvh`,
                      bvhContent,
                      'text/plain'
                    )
                  }
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-lg bg-cyan-500 hover:bg-cyan-400 disabled:opacity-40 text-slate-950 transition-colors"
                >
                  <Download className="w-4 h-4" />
                  Unreal / Unity Rig (.BVH)
                </button>
                <button
                  type="button"
                  disabled={!validation.isValid}
                  onClick={() =>
                    downloadTextFile(
                      `${safeSlug(activeTake.name)}.json`,
                      jsonContent,
                      'application/json'
                    )
                  }
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg bg-white/[0.08] hover:bg-white/[0.14] disabled:opacity-40 text-slate-100 transition-colors"
                >
                  <Download className="w-3.5 h-3.5" />
                  Motion Dataset (.JSON)
                </button>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={!validation.isValid}
                    onClick={() =>
                      downloadTextFile(
                        `${safeSlug(activeTake.name)}_premiere_markers.csv`,
                        premiereCsvContent,
                        'text/csv'
                      )
                    }
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg bg-white/[0.06] hover:bg-white/[0.12] disabled:opacity-40 text-slate-200 transition-colors whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Premiere .CSV
                  </button>
                  <button
                    type="button"
                    disabled={!validation.isValid}
                    onClick={() =>
                      downloadTextFile(
                        `${safeSlug(activeTake.name)}_after_effects.jsx`,
                        afterEffectsJsxContent,
                        'text/javascript'
                      )
                    }
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg bg-white/[0.06] hover:bg-white/[0.12] disabled:opacity-40 text-slate-200 transition-colors whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5" />
                    After Effects .JSX
                  </button>
                </div>
                <button
                  type="button"
                  disabled={!validation.isValid}
                  onClick={() =>
                    downloadTextFile(
                      `${safeSlug(activeTake.name)}_webxr_hologram.json`,
                      webXrJsonContent,
                      'application/json'
                    )
                  }
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-medium rounded-lg bg-white/[0.06] hover:bg-white/[0.12] disabled:opacity-40 text-slate-200 transition-colors"
                >
                  <Download className="w-3.5 h-3.5" />
                  WebXR 3D Hologram (.JSON)
                </button>
              </div>
            )}
          </div>

          {/* Export Validation Checks */}
          <div className="bg-[#11161F] border border-white/[0.08] rounded-xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold text-slate-200">Export Validation</h3>
              <span
                className={`text-xs font-medium ${
                  validation.isValid ? 'text-emerald-400' : 'text-amber-400'
                }`}
              >
                {validation.isValid ? 'Passed' : 'Attention Needed'}
              </span>
            </div>
            <ul className="space-y-2">
              {validation.checks.map((chk) => (
                <li
                  key={chk.label}
                  className="flex items-start justify-between gap-2 text-xs border-t border-white/[0.06] pt-2"
                >
                  <div className="flex items-start gap-2">
                    {chk.passed ? (
                      <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                    ) : (
                      <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
                    )}
                    <div>
                      <div className="text-slate-200 font-medium">{chk.label}</div>
                      <div className="text-slate-400">{chk.detail}</div>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </div>

        {/* Right Code Preview Column */}
        <div className="lg:col-span-8 bg-[#11161F] border border-white/[0.08] rounded-xl overflow-hidden flex flex-col">
          <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-white/[0.08] flex-wrap">
            <div className="flex items-center gap-1 bg-[#0A0D12] p-0.5 rounded-lg border border-white/[0.08] overflow-x-auto max-w-full">
              {(
                [
                  ['bvh', '.BVH'],
                  ['json', '.JSON'],
                  ['premiere_csv', 'Premiere .CSV'],
                  ['ae_jsx', 'After Effects .JSX'],
                  ['webxr_json', 'WebXR .JSON'],
                  ['python_8lang', 'gati_to_xbox_bvh.py'],
                  ['python_adobe_xr', 'adobe_xr_bridge.py'],
                  ['python_premiere', 'premiere_marker_export.py'],
                  ['python_std', 'json_to_bvh_xbox.py'],
                ] as Array<[PreviewTab, string]>
              ).map(([tabId, label]) => (
                <button
                  key={tabId}
                  type="button"
                  onClick={() => setPreviewTab(tabId)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    previewTab === tabId
                      ? 'bg-white/[0.14] text-white'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md bg-white/[0.06] hover:bg-white/[0.12] text-slate-200 transition-colors whitespace-nowrap shrink-0"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? 'Copied' : 'Copy'}
            </button>
          </div>

          <pre className="p-4 text-xs font-mono text-slate-300 bg-[#0A0D12] overflow-auto max-h-[540px] leading-relaxed">
            {previewText}
          </pre>
        </div>
      </div>
    </div>
  );
};
