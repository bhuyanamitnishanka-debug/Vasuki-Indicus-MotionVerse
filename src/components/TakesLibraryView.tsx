import React, { useState } from 'react';
import { Play, Download, Trash2, Plus, Film, Check, Pencil } from 'lucide-react';
import { DANCE_STYLE_PRESETS } from '../data/presets';
import { buildBvhString, buildJsonDataset, downloadTextFile } from '../engine/exporters';
import { ExportSchemaMode, MotionTake } from '../types/motion';

interface TakesLibraryViewProps {
  takes: MotionTake[];
  exportSchema: ExportSchemaMode;
  onReplayTake: (take: MotionTake) => void;
  onDeleteTake: (takeId: string) => void;
  onRenameTake: (takeId: string, newName: string) => void;
  onCreateSampleTake: (presetId: string) => void;
  onSelectForExport: (takeId: string) => void;
}

export const TakesLibraryView: React.FC<TakesLibraryViewProps> = ({
  takes,
  exportSchema,
  onReplayTake,
  onDeleteTake,
  onRenameTake,
  onCreateSampleTake,
  onSelectForExport,
}) => {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftName, setDraftName] = useState('');
  const [selectedSamplePreset, setSelectedSamplePreset] = useState(DANCE_STYLE_PRESETS[0].id);

  const startRename = (take: MotionTake) => {
    setEditingId(take.id);
    setDraftName(take.name);
  };

  const commitRename = (takeId: string) => {
    if (draftName.trim()) {
      onRenameTake(takeId, draftName.trim());
    }
    setEditingId(null);
  };

  const safeSlug = (name: string) =>
    name.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') || 'motion_take';

  return (
    <div className="space-y-6">
      {/* Header Row */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-[#11161F] border border-white/[0.08] rounded-xl p-5">
        <div>
          <h2 className="text-lg font-semibold text-slate-100">Recorded Motion Takes Library</h2>
          <p className="text-sm text-slate-400 mt-0.5">
            Takes are stored locally in your browser. Replay any take on the 3D rig or export directly to Xbox `.BVH` and `.JSON`.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <select
            value={selectedSamplePreset}
            onChange={(e) => setSelectedSamplePreset(e.target.value)}
            className="bg-[#0A0D12] border border-white/[0.12] rounded-lg px-3 py-2 text-xs text-slate-200 focus:outline-none focus:border-cyan-500"
          >
            {DANCE_STYLE_PRESETS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.shortLabel}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => onCreateSampleTake(selectedSamplePreset)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            Generate Sample Take
          </button>
        </div>
      </div>

      {/* Empty State */}
      {takes.length === 0 ? (
        <div className="bg-[#11161F] border border-white/[0.08] rounded-xl p-12 text-center flex flex-col items-center">
          <Film className="w-9 h-9 text-slate-500 mb-3" />
          <h3 className="text-base font-semibold text-slate-200">No Motion Takes Recorded Yet</h3>
          <p className="text-sm text-slate-400 max-w-md mt-1 mb-5">
            Click Record Take in the top studio bar while running the simulator or webcam, or generate a 3-second reference sample right now.
          </p>
          <button
            type="button"
            onClick={() => onCreateSampleTake(selectedSamplePreset)}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 transition-colors"
          >
            <Plus className="w-4 h-4" />
            Generate 90-Frame Sample Take
          </button>
        </div>
      ) : (
        <div className="bg-[#11161F] border border-white/[0.08] rounded-xl overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-white/[0.08] text-xs text-slate-400">
                <th className="py-3 px-4 font-medium">Take Name</th>
                <th className="py-3 px-4 font-medium">Style</th>
                <th className="py-3 px-4 font-medium text-right">Frames</th>
                <th className="py-3 px-4 font-medium text-right">Duration</th>
                <th className="py-3 px-4 font-medium text-right">Match Avg</th>
                <th className="py-3 px-4 font-medium text-right">90° Locks</th>
                <th className="py-3 px-4 font-medium text-right">Twists</th>
                <th className="py-3 px-4 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06] text-sm">
              {takes.map((take) => {
                const preset = DANCE_STYLE_PRESETS.find((p) => p.id === take.stylePresetId);
                return (
                  <tr key={take.id} className="hover:bg-white/[0.02] transition-colors">
                    <td className="py-3 px-4">
                      {editingId === take.id ? (
                        <div className="flex items-center gap-1.5">
                          <input
                            type="text"
                            value={draftName}
                            onChange={(e) => setDraftName(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') commitRename(take.id);
                              if (e.key === 'Escape') setEditingId(null);
                            }}
                            autoFocus
                            className="bg-[#0A0D12] border border-cyan-500 rounded px-2 py-1 text-xs text-slate-100 focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => commitRename(take.id)}
                            className="p-1 text-emerald-400 hover:text-emerald-300"
                          >
                            <Check className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ) : (
                        <div className="flex items-center gap-2">
                          <span className="font-medium text-slate-100">{take.name}</span>
                          <button
                            type="button"
                            onClick={() => startRename(take)}
                            title="Rename take"
                            className="text-slate-500 hover:text-slate-300 transition-colors"
                          >
                            <Pencil className="w-3 h-3" />
                          </button>
                        </div>
                      )}
                      <div className="text-xs text-slate-500 mt-0.5">
                        {new Date(take.createdAt).toLocaleString()}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-300">
                      {preset?.shortLabel ?? take.stylePresetId}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-xs text-slate-200">
                      {take.totalFrames}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-xs text-slate-200">
                      {(take.durationMs / 1000).toFixed(2)}s
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-xs text-cyan-300">
                      {take.peakMetrics.avgPostureMatchPct}%
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-xs text-amber-300">
                      {take.peakMetrics.tuttingLockFrames}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-xs text-slate-200">
                      {take.peakMetrics.totalFootTwists}
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => onReplayTake(take)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-300 transition-colors whitespace-nowrap"
                        >
                          <Play className="w-3 h-3" />
                          Replay
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const bvh = buildBvhString(take);
                            downloadTextFile(`${safeSlug(take.name)}.bvh`, bvh, 'text/plain');
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded bg-white/[0.06] hover:bg-white/[0.12] text-slate-200 transition-colors whitespace-nowrap"
                        >
                          <Download className="w-3 h-3" />
                          BVH
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const json = buildJsonDataset(take, exportSchema);
                            downloadTextFile(`${safeSlug(take.name)}.json`, json, 'application/json');
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded bg-white/[0.06] hover:bg-white/[0.12] text-slate-200 transition-colors whitespace-nowrap"
                        >
                          <Download className="w-3 h-3" />
                          JSON
                        </button>
                        <button
                          type="button"
                          onClick={() => onSelectForExport(take.id)}
                          className="px-2 py-1 text-xs text-slate-400 hover:text-white transition-colors whitespace-nowrap"
                        >
                          Inspect
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteTake(take.id)}
                          title="Delete take"
                          className="p-1.5 rounded text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
