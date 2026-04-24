import React from 'react';
import { useEditorStore } from '../store/editorStore';
import { ChevronDown, ChevronUp, Sparkles, Wand2, Eraser, RotateCcw } from 'lucide-react';

const MASK_PANEL_CLASSES = {
  container: "bg-[#1e1e1e] border-t border-[#333] mt-2 select-none overflow-hidden transition-all duration-300",
  header: "flex items-center justify-between p-3 cursor-pointer hover:bg-[#252525] transition-colors",
  content: "p-3 space-y-4",
  labelRow: "flex items-center justify-between mb-1.5",
  labelText: "text-[11px] font-medium text-gray-400 uppercase tracking-wider",
  valueText: "text-[11px] text-blue-400 font-mono",
  slider: "w-full h-1 bg-[#333] rounded-full appearance-none cursor-pointer accent-blue-500",
  checkboxRow: "flex items-center justify-between p-2 rounded-md hover:bg-[#252525] cursor-pointer transition-colors",
  checkboxLabel: "text-xs text-gray-300",
  subTitle: "text-xs font-bold text-gray-200 mt-2 mb-2 flex items-center gap-2",
};

const CustomSlider = ({ label, value, min, max, step, onChange, suffix = '' }) => (
  <div>
    <div className={MASK_PANEL_CLASSES.labelRow}>
      <span className={MASK_PANEL_CLASSES.labelText}>{label}</span>
      <span className={MASK_PANEL_CLASSES.valueText}>{value}{suffix}</span>
    </div>
    <input 
      type="range"
      min={min}
      max={max}
      step={step}
      value={value}
      onChange={(e) => onChange(Number(e.target.value))}
      className={MASK_PANEL_CLASSES.slider}
    />
  </div>
);

const CustomSwitch = ({ label, checked, onChange, icon: Icon }) => (
  <div className={MASK_PANEL_CLASSES.checkboxRow} onClick={() => onChange(!checked)}>
    <div className="flex items-center gap-2">
      {Icon && <Icon size={14} className="text-gray-400" />}
      <span className={MASK_PANEL_CLASSES.checkboxLabel}>{label}</span>
    </div>
    <div className={`w-8 h-4 rounded-full p-0.5 transition-colors ${checked ? 'bg-blue-600' : 'bg-[#444]'}`}>
      <div className={`w-3 h-3 bg-white rounded-full transition-transform ${checked ? 'translate-x-4' : 'translate-x-0'}`} />
    </div>
  </div>
);

export default function AdvancedMaskSettings() {
  const {
    bgRemoveSensitivity, setBgRemoveSensitivity,
    bgRemoveResolution, setBgRemoveResolution,
    bgRemoveRefineRadius, setBgRemoveRefineRadius,
    bgRemoveMaskBlur, setBgRemoveMaskBlur,
    bgRemoveMaskContrast, setBgRemoveMaskContrast,
    bgRemoveMaskFeather, setBgRemoveMaskFeather,
    bgRemoveMaskOffset, setBgRemoveMaskOffset,
    bgRemoveRefineForeground, setBgRemoveRefineForeground,
    bgRemoveInvertOutput, setBgRemoveInvertOutput,
    activeMaskLayerId,
  } = useEditorStore();

  const [isOpen, setIsOpen] = React.useState(true);

  const s = MASK_PANEL_CLASSES;

  return (
    <div className={s.container}>
      <div className={s.header} onClick={() => setIsOpen(!isOpen)}>
        <span className="text-xs font-bold text-white flex items-center gap-2">
          Advanced Mask Tuning
        </span>
        {isOpen ? <ChevronUp size={14} className="text-gray-400" /> : <ChevronDown size={14} className="text-gray-400" />}
      </div>

      {isOpen && (
        <div className={s.content}>
          {/* AI ENGINE OPTIONS */}
          <div className="space-y-4">
            <div className={s.subTitle}><Wand2 size={14} /> AI Engine Options</div>
            <CustomSlider 
              label="Sensitivity" 
              value={bgRemoveSensitivity} 
              min={0} max={1} step={0.01} 
              onChange={setBgRemoveSensitivity} 
            />
            
            <div>
              <div className={s.labelRow}>
                <span className={s.labelText}>Max Resolution</span>
                <span className={s.valueText}>{bgRemoveResolution}px</span>
              </div>
              <select 
                value={bgRemoveResolution}
                onChange={(e) => setBgRemoveResolution(Number(e.target.value))}
                className="w-full bg-[#333] border-none text-xs text-white p-1.5 rounded outline-none focus:ring-1 ring-blue-500"
              >
                <option value={512}>512px (Fast)</option>
                <option value={1024}>1024px (Standard)</option>
                <option value={2048}>2048px (High Detail)</option>
                <option value={4096}>4096px (Ultra)</option>
              </select>
            </div>
          </div>

          {/* MASK REFINEMENT */}
          <div className="space-y-4 mt-6 border-t border-[#333] pt-4">
            <div className={s.subTitle}><Sparkles size={14} /> Mask Post-Process</div>
            
            <CustomSlider 
              label="Refine Edge Radius" 
              value={bgRemoveRefineRadius} 
              min={0} max={50} step={1} 
              onChange={setBgRemoveRefineRadius} 
              suffix="px"
            />
            
            <CustomSlider 
              label="Mask Feather" 
              value={bgRemoveMaskFeather} 
              min={0} max={20} step={0.5} 
              onChange={setBgRemoveMaskFeather} 
              suffix="px"
            />

            <CustomSlider 
              label="Mask Contrast" 
              value={bgRemoveMaskContrast} 
              min={0} max={100} step={1} 
              onChange={setBgRemoveMaskContrast} 
              suffix="%"
            />

            <CustomSlider 
              label="Expand/Shrink Edge" 
              value={bgRemoveMaskOffset} 
              min={-100} max={100} step={1} 
              onChange={setBgRemoveMaskOffset} 
              suffix="%"
            />

            <div className="space-y-1 mt-2">
              <CustomSwitch 
                label="Refine Foreground (Hair)" 
                checked={bgRemoveRefineForeground} 
                onChange={setBgRemoveRefineForeground} 
              />
              <CustomSwitch 
                label="Invert Output" 
                checked={bgRemoveInvertOutput} 
                onChange={setBgRemoveInvertOutput} 
                icon={RotateCcw}
              />
            </div>
          </div>

          {/* MANUAL CUTOUT */}
          <div className="pt-4 border-t border-[#333] space-y-3">
             <div className="flex items-center gap-2">
                <div className={s.subTitle}><Eraser size={14} /> Manual Cutout</div>
                {activeMaskLayerId && (
                  <span className="text-[10px] px-2 py-1 rounded-full bg-blue-600/15 text-blue-300 border border-blue-500/25">
                    Floating brush toolbar active
                  </span>
                )}
             </div>
             <div className="rounded-lg border border-[#333] bg-[#151515] p-3 text-[11px] leading-5 text-gray-400">
               Use the floating mask editor above the canvas for brush, erase, restore and apply.
               This keeps the brush controls in one place and removes repeated UI.
             </div>
          </div>
        </div>
      )}
    </div>
  );
}
