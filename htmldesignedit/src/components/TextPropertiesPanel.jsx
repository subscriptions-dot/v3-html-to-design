import React, { useState } from 'react';
import { useEditorStore } from '../store/editorStore';

const TextPropertiesPanel = ({ node, updateNode }) => {
  const [activeTab, setActiveTab] = useState('char'); // 'char' or 'para'
  
  const set = (patch) => updateNode(node.id, patch);

  // Helper for font styles
  const toggleStyle = (style) => {
    const current = node.fontStyle || '';
    if (current.includes(style)) {
      set({ fontStyle: current.replace(style, '').trim() });
    } else {
      set({ fontStyle: `${current} ${style}`.trim() });
    }
  };

  const fonts = ["DejaVu Sans", "Arial", "Inter", "Helvetica", "Georgia"];
  const weights = ["Book", "Bold", "Italic", "Bold Italic"];

  return (
    <div className="text-properties-panel">
       {/* Tabs */}
       <div className="panelhead">
          <div 
             className={activeTab === 'char' ? 'active' : ''} 
             onClick={() => setActiveTab('char')}
             title="Character"
          >
             <span className="label">Character</span>
          </div>
          <div 
             className={activeTab === 'para' ? 'active' : ''} 
             onClick={() => setActiveTab('para')}
             title="Paragraph"
          >
             <span className="label">Paragraph</span>
          </div>
       </div>

       {/* Body */}
       <div className="body">
          {activeTab === 'char' ? (
             <div className="pbody">
                {/* Font Family / Weight */}
                <div className="marged">
                   <select 
                      className="fitem font-select" 
                      value={node.fontFamily || 'DejaVu Sans'}
                      onChange={(e) => set({ fontFamily: e.target.value })}
                   >
                      {fonts.map(f => <option key={f}>{f}</option>)}
                   </select>
                   <select className="fitem weight-select">
                      <option>Book</option>
                      <option>Bold</option>
                   </select>
                </div>
                
                <hr />

                {/* Size / Leading / Tracking */}
                <div className="marged">
                   <div className="fitem rangedropinput">
                      <label className="flabel">Size:</label>
                      <input 
                         type="number" 
                         value={node.fontSize || 24} 
                         onChange={(e) => set({ fontSize: parseFloat(e.target.value) })}
                      />
                   </div>
                   <div className="fitem rangedropinput">
                      <label className="flabel">Tracking:</label>
                      <input type="number" value={node.letterSpacing || 0} onChange={(e) => set({ letterSpacing: parseFloat(e.target.value) })} />
                   </div>
                </div>

                <div className="marged">
                   <div className="fitem rangedropinput">
                      <label className="flabel">Leading:</label>
                      <input type="number" value={Math.round((node.lineHeight || 1.2) * 100)} onChange={(e) => set({ lineHeight: e.target.value / 100 })} />
                      <span className="unit">%</span>
                   </div>
                   <div className="fitem cbox">
                      <input type="checkbox" id="autoLeading" checked />
                      <label htmlFor="autoLeading" className="flabel">Auto</label>
                   </div>
                </div>
                
                <hr />
                
                {/* Scale V/H (Placeholder) */}
                <div className="marged">
                    <div className="fitem rangedropinput">
                        <label className="flabel">⬍:</label>
                        <input type="number" defaultValue="100" />%
                    </div>
                    <div className="fitem rangedropinput">
                        <label className="flabel">⬌:</label>
                        <input type="number" defaultValue="100" />%
                    </div>
                </div>

                <div className="marged">
                    <div className="fitem rangedropinput">
                        <label className="flabel">Baseline:</label>
                        <input type="number" defaultValue="0" />px
                    </div>
                    <div 
                       className="fitem colorsample bbtn" 
                       style={{ backgroundColor: node.fill || '#000' }}
                       onClick={() => {
                          const c = prompt('Color hex', node.fill);
                          if(c) set({ fill: c });
                       }}
                    />
                </div>

                <hr />

                {/* Style Toggles */}
                <div className="marged style-toggles">
                   <button 
                      className={`fitem ${node.fontStyle?.includes('bold') ? 'bactive' : ''}`} 
                      onClick={() => toggleStyle('bold')} 
                      title="Faux Bold"
                   >
                     <b>T</b>
                   </button>
                   <button 
                      className={`fitem ${node.fontStyle?.includes('italic') ? 'bactive' : ''}`} 
                      onClick={() => toggleStyle('italic')} 
                      title="Faux Italic"
                   >
                     <i>T</i>
                   </button>
                   <button 
                      className={`fitem ${node.textDecoration?.includes('underline') ? 'bactive' : ''}`} 
                      onClick={() => set({ textDecoration: node.textDecoration === 'underline' ? '' : 'underline' })} 
                      title="Underline"
                   >
                     <u>T</u>
                   </button>
                   <button 
                      className={`fitem ${node.textDecoration?.includes('line-through') ? 'bactive' : ''}`} 
                      onClick={() => set({ textDecoration: node.textDecoration === 'line-through' ? '' : 'line-through' })} 
                      title="Strikethrough"
                   >
                     <s>T</s>
                   </button>
                </div>
             </div>
          ) : (
             <div className="pbody">
                 {/* Paragraph Controls */}
                 <div className="marged text-align-row">
                    <button className={`fitem ${node.align === 'left' ? 'bactive' : ''}`} onClick={() => set({ align: 'left' })}>Left</button>
                    <button className={`fitem ${node.align === 'center' ? 'bactive' : ''}`} onClick={() => set({ align: 'center' })}>Center</button>
                    <button className={`fitem ${node.align === 'right' ? 'bactive' : ''}`} onClick={() => set({ align: 'right' })}>Right</button>
                    <button className={`fitem ${node.align === 'justify' ? 'bactive' : ''}`} onClick={() => set({ align: 'justify' })}>Justify</button>
                 </div>
                 
                 <hr />
                 
                 <div className="marged">
                    <div className="fitem rangedropinput">
                       <label className="flabel">Indent Left:</label>
                       <input type="number" defaultValue="0" />
                    </div>
                 </div>
             </div>
          )}
       </div>
    </div>
  );
};

export default TextPropertiesPanel;
