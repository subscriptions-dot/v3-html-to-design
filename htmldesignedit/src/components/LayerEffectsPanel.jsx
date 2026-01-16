import React from 'react';
import { useEditorStore } from '../store/editorStore';

export default function LayerEffectsPanel() {
  const { nodes, selectedIds, updateNode } = useEditorStore();
  const selectedNode = selectedIds.length === 1 ? nodes.find(n => n.id === selectedIds[0]) : null;

  if (!selectedNode) {
    return (
      <div style={{
        padding: '20px',
        textAlign: 'center',
        color: '#9aa0a6',
        fontFamily: '"Open Sans", sans-serif',
        fontSize: '12px'
      }}>
        Select a layer to add effects
      </div>
    );
  }

  const effects = selectedNode.layerEffects || {};

  const updateEffect = (effectName, properties) => {
    const updatedEffects = {
      ...effects,
      [effectName]: {
        ...effects[effectName],
        ...properties
      }
    };
    updateNode(selectedNode.id, { layerEffects: updatedEffects }, { withHistory: true });
  };

  const toggleEffect = (effectName) => {
    const currentEffect = effects[effectName] || {};
    updateEffect(effectName, { enabled: !currentEffect.enabled });
  };

  // Default values
  const dropShadow = effects.dropShadow || {
    enabled: false,
    offsetX: 5,
    offsetY: 5,
    blur: 10,
    color: '#000000',
    opacity: 0.75
  };

  const stroke = effects.stroke || {
    enabled: false,
    width: 2,
    color: '#000000'
  };

  const innerShadow = effects.innerShadow || {
    enabled: false,
    offsetX: 0,
    offsetY: 5,
    blur: 10,
    color: '#000000',
    opacity: 0.5
  };

  return (
    <div style={{
      display: 'flex',
      flexDirection: 'column',
      height: '100%',
      backgroundColor: '#252525',
      fontFamily: '"Open Sans", sans-serif',
      overflow: 'hidden'
    }}>
      {/* Header */}
      <div style={{
        padding: '10px 12px',
        borderBottom: '1px solid #3a3a3a',
        fontWeight: 600,
        fontSize: 11,
        letterSpacing: 0.5,
        textTransform: 'uppercase',
        color: '#9aa0a6'
      }}>
        LAYER EFFECTS
      </div>

      {/* Effects List */}
      <div style={{ flex: 1, overflowY: 'auto', padding: '12px' }}>
        
        {/* Drop Shadow */}
        <div style={{
          marginBottom: 16,
          padding: 12,
          backgroundColor: dropShadow.enabled ? '#2a2a2a' : 'transparent',
          borderRadius: 6,
          border: dropShadow.enabled ? '1px solid #1a73e8' : '1px solid #3a3a3a'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', marginBottom: 12 }}>
            <input
              type="checkbox"
              checked={dropShadow.enabled}
              onChange={() => toggleEffect('dropShadow')}
              style={{ marginRight: 8, cursor: 'pointer' }}
            />
            <span style={{ fontSize: 12, fontWeight: 600, color: '#e8eaed' }}>Drop Shadow</span>
          </div>

          {dropShadow.enabled && (
            <div style={{ paddingLeft: 24 }}>
              {/* Offset X */}
              <div style={{ marginBottom: 12 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                  <span style={{ fontSize: 11, color: '#9aa0a6' }}>Offset X</span>
                  <span style={{ fontSize: 11, color: '#1a73e8' }}>{dropShadow.offsetX}px</span>
                </div>
                <input
                  type="range"
                  min="-50"
                  max="50"
                  value={dropShadow.offsetX}
                  onChange={(e) => updateEffect('dropShadow', { offsetX: parseInt(e.target.value) })}
                  style={{ width: '100%', cursor: 'pointer' }}
                />
              </div>

              {/* Offset Y */}
              <div style={{ marginBottom: 12 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                  <span style={{ fontSize: 11, color: '#9aa0a6' }}>Offset Y</span>
                  <span style={{ fontSize: 11, color: '#1a73e8' }}>{dropShadow.offsetY}px</span>
                </div>
                <input
                  type="range"
                  min="-50"
                  max="50"
                  value={dropShadow.offsetY}
                  onChange={(e) => updateEffect('dropShadow', { offsetY: parseInt(e.target.value) })}
                  style={{ width: '100%', cursor: 'pointer' }}
                />
              </div>

              {/* Blur */}
              <div style={{ marginBottom: 12 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                  <span style={{ fontSize: 11, color: '#9aa0a6' }}>Blur</span>
                  <span style={{ fontSize: 11, color: '#1a73e8' }}>{dropShadow.blur}px</span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="50"
                  value={dropShadow.blur}
                  onChange={(e) => updateEffect('dropShadow', { blur: parseInt(e.target.value) })}
                  style={{ width: '100%', cursor: 'pointer' }}
                />
              </div>

              {/* Opacity */}
              <div style={{ marginBottom: 12 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                  <span style={{ fontSize: 11, color: '#9aa0a6' }}>Opacity</span>
                  <span style={{ fontSize: 11, color: '#1a73e8' }}>{Math.round(dropShadow.opacity * 100)}%</span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="100"
                  value={Math.round(dropShadow.opacity * 100)}
                  onChange={(e) => updateEffect('dropShadow', { opacity: parseInt(e.target.value) / 100 })}
                  style={{ width: '100%', cursor: 'pointer' }}
                />
              </div>

              {/* Color */}
              <div style={{ marginBottom: 8 }}>
                <div style={{ fontSize: 11, color: '#9aa0a6', marginBottom: 4 }}>Color</div>
                <input
                  type="color"
                  value={dropShadow.color}
                  onChange={(e) => updateEffect('dropShadow', { color: e.target.value })}
                  style={{
                    width: '100%',
                    height: 32,
                    cursor: 'pointer',
                    border: '1px solid #4a4a4a',
                    borderRadius: 4
                  }}
                />
              </div>
            </div>
          )}
        </div>

        {/* Stroke */}
        <div style={{
          marginBottom: 16,
          padding: 12,
          backgroundColor: stroke.enabled ? '#2a2a2a' : 'transparent',
          borderRadius: 6,
          border: stroke.enabled ? '1px solid #1a73e8' : '1px solid #3a3a3a'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', marginBottom: 12 }}>
            <input
              type="checkbox"
              checked={stroke.enabled}
              onChange={() => toggleEffect('stroke')}
              style={{ marginRight: 8, cursor: 'pointer' }}
            />
            <span style={{ fontSize: 12, fontWeight: 600, color: '#e8eaed' }}>Stroke</span>
          </div>

          {stroke.enabled && (
            <div style={{ paddingLeft: 24 }}>
              {/* Width */}
              <div style={{ marginBottom: 12 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                  <span style={{ fontSize: 11, color: '#9aa0a6' }}>Width</span>
                  <span style={{ fontSize: 11, color: '#1a73e8' }}>{stroke.width}px</span>
                </div>
                <input
                  type="range"
                  min="1"
                  max="20"
                  value={stroke.width}
                  onChange={(e) => updateEffect('stroke', { width: parseInt(e.target.value) })}
                  style={{ width: '100%', cursor: 'pointer' }}
                />
              </div>

              {/* Color */}
              <div style={{ marginBottom: 8 }}>
                <div style={{ fontSize: 11, color: '#9aa0a6', marginBottom: 4 }}>Color</div>
                <input
                  type="color"
                  value={stroke.color}
                  onChange={(e) => updateEffect('stroke', { color: e.target.value })}
                  style={{
                    width: '100%',
                    height: 32,
                    cursor: 'pointer',
                    border: '1px solid #4a4a4a',
                    borderRadius: 4
                  }}
                />
              </div>
            </div>
          )}
        </div>

        {/* Inner Shadow */}
        <div style={{
          marginBottom: 16,
          padding: 12,
          backgroundColor: innerShadow.enabled ? '#2a2a2a' : 'transparent',
          borderRadius: 6,
          border: innerShadow.enabled ? '1px solid #1a73e8' : '1px solid #3a3a3a'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', marginBottom: 12 }}>
            <input
              type="checkbox"
              checked={innerShadow.enabled}
              onChange={() => toggleEffect('innerShadow')}
              style={{ marginRight: 8, cursor: 'pointer' }}
            />
            <span style={{ fontSize: 12, fontWeight: 600, color: '#e8eaed' }}>Inner Shadow</span>
          </div>

          {innerShadow.enabled && (
            <div style={{ paddingLeft: 24 }}>
              {/* Offset Y */}
              <div style={{ marginBottom: 12 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                  <span style={{ fontSize: 11, color: '#9aa0a6' }}>Offset Y</span>
                  <span style={{ fontSize: 11, color: '#1a73e8' }}>{innerShadow.offsetY}px</span>
                </div>
                <input
                  type="range"
                  min="-50"
                  max="50"
                  value={innerShadow.offsetY}
                  onChange={(e) => updateEffect('innerShadow', { offsetY: parseInt(e.target.value) })}
                  style={{ width: '100%', cursor: 'pointer' }}
                />
              </div>

              {/* Blur */}
              <div style={{ marginBottom: 12 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                  <span style={{ fontSize: 11, color: '#9aa0a6' }}>Blur</span>
                  <span style={{ fontSize: 11, color: '#1a73e8' }}>{innerShadow.blur}px</span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="50"
                  value={innerShadow.blur}
                  onChange={(e) => updateEffect('innerShadow', { blur: parseInt(e.target.value) })}
                  style={{ width: '100%', cursor: 'pointer' }}
                />
              </div>

              {/* Color */}
              <div style={{ marginBottom: 8 }}>
                <div style={{ fontSize: 11, color: '#9aa0a6', marginBottom: 4 }}>Color</div>
                <input
                  type="color"
                  value={innerShadow.color}
                  onChange={(e) => updateEffect('innerShadow', { color: e.target.value })}
                  style={{
                    width: '100%',
                    height: 32,
                    cursor: 'pointer',
                    border: '1px solid #4a4a4a',
                    borderRadius: 4
                  }}
                />
              </div>
            </div>
          )}
        </div>

      </div>
    </div>
  );
}
