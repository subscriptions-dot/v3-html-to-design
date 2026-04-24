import React, { useEffect, useState } from 'react';
import { useEditorStore } from '../store/editorStore';
import { BG_REMOVE_ENGINE_CATALOG, checkBackendHealth, getBackendModelStatus } from '../ai/backendClient';
import AdvancedMaskSettings from './AdvancedMaskSettings';
import { 
  Sparkles, 
  Cloud, 
  Settings2, 
  ChevronDown, 
  Check, 
  XCircle, 
  RefreshCw,
  Image as ImageIcon,
  Wand2
} from 'lucide-react';

const QUALITY_OPTIONS = [
  { value: 'fast', label: 'Fast' },
  { value: 'auto', label: 'Balanced' },
  { value: 'high', label: 'High Precision' },
];

const FAMILY_GROUPS = [
  { key: 'bria', label: 'BRIA AI' },
  { key: 'birefnet', label: 'BiRefNet' },
  { key: 'inspyrenet', label: 'InSPyReNet' },
  { key: 'isnet', label: 'ISNet' },
  { key: 'u2net', label: 'U2Net' },
  { key: 'lightweight', label: 'Lightweight' },
  { key: 'sam', label: 'SAM (Interactive)' },
  { key: 'grounding', label: 'GroundingDINO' },
  { key: 'auto', label: 'Auto Detect' },
];

export default function AIModelPanel() {
  const theme = useEditorStore((s) => s.theme);
  const isDark = theme === 'dark';

  const {
    selectedIds,
    nodes,
    bgRemovalModel,
    bgRemoveQuality,
    isAIProcessing,
    setBgRemovalModel,
    setBgRemoveQuality,
    removeBackground
  } = useEditorStore();

  const [backendOnline, setBackendOnline] = useState(null);
  const [modelStatus, setModelStatus] = useState(null);
  const [showModelList, setShowModelList] = useState(false);

  const selectedNode = selectedIds.length === 1 ? nodes.find(n => n.id === selectedIds[0]) : null;
  const isImageSelected = selectedNode && selectedNode.type === 'image';

  useEffect(() => {
    let cancelled = false;
    const check = async () => {
      const ok = await checkBackendHealth({ force: true });
      if (cancelled) return;
      setBackendOnline(ok);
      if (ok) {
        const status = await getBackendModelStatus();
        if (!cancelled) setModelStatus(status);
      }
    };
    check();
    const id = setInterval(check, 15000);
    return () => { cancelled = true; clearInterval(id); };
  }, []);

  const activeEngine = BG_REMOVE_ENGINE_CATALOG.find((e) => e.key === bgRemovalModel) || BG_REMOVE_ENGINE_CATALOG[0];

  return (
    <div className={`flex flex-col h-full bg-[#111] text-[#eee] select-none font-sans`}>
      
      {/* Header Info */}
      <div className="p-4 border-b border-[#222] bg-[#1a1a1a]">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <div className="p-1.5 rounded-lg bg-blue-600/20 text-blue-400">
              <Cloud size={16} />
            </div>
            <div>
              <h3 className="text-sm font-bold text-white leading-tight">Remove BG</h3>
              <p className="text-[10px] text-gray-400 uppercase tracking-tight">AI Selection & Masking</p>
            </div>
          </div>
          <div className="flex items-center gap-1.5 bg-[#252525] p-1 rounded-full px-2 border border-[#333]">
            <div className={`w-2 h-2 rounded-full ${backendOnline ? 'bg-green-500 shadow-[0_0_8px_rgba(34,197,94,0.5)]' : 'bg-red-500'}`} />
            <span className="text-[10px] font-medium uppercase">{backendOnline ? 'Cloud Active' : 'Cloud Offline'}</span>
          </div>
        </div>

        {/* Source Image Preview */}
        <div className="relative group mb-4">
          <div className="text-[10px] font-bold text-gray-500 uppercase mb-1.5 flex items-center gap-1.5">
            <ImageIcon size={10} /> Source Image
          </div>
          <div className="w-full aspect-video bg-[#0c0c0c] rounded-xl border border-[#333] overflow-hidden flex items-center justify-center relative">
            {isImageSelected ? (
              <>
                <img src={selectedNode.src || selectedNode.imageSrc} className="w-full h-full object-contain" alt="Preview" />
                <div className="absolute inset-0 bg-gradient-to-t from-black/60 to-transparent opacity-0 group-hover:opacity-100 transition-opacity flex items-end p-2">
                  <span className="text-[10px] text-white/80 font-mono">{selectedNode.name || 'Untitled Image'}</span>
                </div>
              </>
            ) : (
              <div className="text-center p-4">
                <XCircle size={24} className="mx-auto text-gray-600 mb-2" />
                <p className="text-[11px] text-gray-500">No image layer selected</p>
              </div>
            )}
          </div>
        </div>

        {/* Engine & Quality Selectors */}
        <div className="grid grid-cols-2 gap-2 mb-2">
          <div className="space-y-1">
            <label className="text-[10px] font-bold text-gray-500 uppercase">Engine</label>
            <div className="w-full flex items-center justify-between bg-[#252525] border border-[#333] p-2 rounded-lg text-xs">
              <span className="truncate">Cloud Pro</span>
              <Cloud size={12} className="text-blue-400" />
            </div>
          </div>
          
          <div className="space-y-1">
            <label className="text-[10px] font-bold text-gray-500 uppercase">Quality</label>
            <select 
              value={bgRemoveQuality}
              onChange={(e) => setBgRemoveQuality(e.target.value)}
              className="w-full bg-[#252525] border border-[#333] p-1.5 rounded-lg text-xs outline-none hover:border-[#444] transition-colors"
            >
              {QUALITY_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          </div>
        </div>
      </div>

      {/* Model Selection Body */}
      <div className="flex-1 overflow-y-auto px-4 py-3 space-y-4 custom-scrollbar">
        
        {/* Active Model Display */}
        <div className="space-y-2">
          <label className="text-[10px] font-bold text-gray-500 uppercase block">Processing Model</label>
          <div 
            onClick={() => setShowModelList(!showModelList)}
            className="group relative flex items-center gap-3 bg-[#1a1a1a] p-3 rounded-xl border border-[#333] hover:border-blue-500/50 hover:bg-[#222] transition-all cursor-pointer"
          >
            <div className="p-2 rounded-lg bg-blue-600/10 text-blue-500 group-hover:scale-110 transition-transform">
              <Sparkles size={18} />
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-1.5">
                <h4 className="text-xs font-bold text-white truncate">{activeEngine?.label}</h4>
                {activeEngine?.recommended && <Check size={12} className="text-green-500" />}
              </div>
              <p className="text-[10px] text-gray-500 truncate">Best for: {activeEngine?.best_for?.slice(0, 2).join(', ')}</p>
            </div>
            <ChevronDown size={14} className={`text-gray-500 transition-transform ${showModelList ? 'rotate-180' : ''}`} />
          </div>

          {/* Model Dropdown Content (Simulated) */}
          {showModelList && (
            <div className="bg-[#1a1a1a] border border-[#333] rounded-xl overflow-hidden mt-2 shadow-2xl">
              {FAMILY_GROUPS.map((group) => {
                const engines = BG_REMOVE_ENGINE_CATALOG.filter((e) => e.family === group.key);
                if (!engines.length) return null;
                return (
                  <div key={group.key} className="border-b border-[#252525] last:border-0">
                    <div className="bg-[#222] px-3 py-1.5 text-[10px] font-bold text-gray-500 uppercase">{group.label}</div>
                    {engines.map((engine) => (
                      <button 
                        key={engine.key}
                        onClick={() => { setBgRemovalModel(engine.key); setShowModelList(false); }}
                        className={`w-full flex items-center justify-between px-3 py-2 text-xs hover:bg-blue-600/10 hover:text-blue-400 transition-colors ${bgRemovalModel === engine.key ? 'bg-blue-600/10 text-blue-400' : 'text-gray-400'}`}
                      >
                        <span className="truncate">{engine.label}</span>
                        {bgRemovalModel === engine.key && <Check size={14} />}
                      </button>
                    ))}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Advanced Settings */}
        <AdvancedMaskSettings />

        {/* Action Button */}
        <button
          disabled={isAIProcessing || !isImageSelected}
          onClick={() => removeBackground()}
          className={`w-full flex items-center justify-center gap-2 py-3.5 px-4 rounded-xl font-bold text-sm transition-all shadow-xl active:scale-95 ${
            isAIProcessing 
              ? 'bg-[#333] text-gray-500 cursor-wait' 
              : isImageSelected 
                ? 'bg-gradient-to-r from-blue-600 to-blue-500 hover:from-blue-500 hover:to-blue-400 text-white shadow-blue-500/20' 
                : 'bg-[#222] text-gray-600 cursor-not-allowed'
          }`}
        >
          {isAIProcessing ? (
            <>
              <RefreshCw size={18} className="animate-spin" />
              <span>Processing...</span>
            </>
          ) : (
            <>
              <Wand2 size={18} />
              <span>Remove Background</span>
            </>
          )}
        </button>
        
      </div>
      
      {/* Footer Hint */}
      <div className="p-3 bg-[#0a0a0a] border-t border-[#1a1a1a] text-center">
        <p className="text-[10px] text-gray-600 italic">Pro Tip: Use Refine Hair for complex portraits</p>
      </div>

    </div>
  );
}
