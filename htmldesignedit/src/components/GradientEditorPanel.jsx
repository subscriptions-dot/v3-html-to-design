import React, { useState } from 'react';
import { useEditorStore } from '../store/editorStore';

export default function GradientEditorPanel() {
  const { nodes, selectedIds, updateNode } = useEditorStore();
  const selectedNode = selectedIds.length === 1 ? nodes.find(n => n.id === selectedIds[0]) : null;
  
  const [gradientType, setGradientType] = useState('linear');
  const [color1, setColor1] = useState('#ff0000');
  const [color2, setColor2] = useState('#0000ff');
  const [angle, setAngle] = useState(0);

  if (!selectedNode || (selectedNode.type !== 'rect' && selectedNode.type !== 'circle')) {
    return (
      <div style={{
        padding: '20px',
        textAlign: 'center',
        color: '#9aa0a6',
        fontFamily: '"Open Sans", sans-serif',
        fontSize: '12px'
      }}>
        Select a shape to apply gradients
      </div>
    );
  }

  const applyGradient = () => {
    if (gradientType === 'linear') {
      // Calculate gradient points based on angle
      const rad = (angle * Math.PI) / 180;
      const w = selectedNode.w || 100;
      const h = selectedNode.h || 100;
      
      // Start and end points for linear gradient
      const startX = w / 2 - (Math.cos(rad) * w) / 2;
      const startY = h / 2 - (Math.sin(rad) * h) / 2;
      const endX = w / 2 + (Math.cos(rad) * w) / 2;
      const endY = h / 2 + (Math.sin(rad) * h) / 2;

      updateNode(selectedNode.id, {
        fillLinearGradientStartPoint: { x: startX, y: startY },
        fillLinearGradientEndPoint: { x: endX, y: endY },
        fillLinearGradientColorStops: [0, color1, 1, color2],
        fill: undefined // Remove solid fill
      }, { withHistory: true });
    } else {
      // Radial gradient
      const w = selectedNode.w || 100;
      const h = selectedNode.h || 100;
      
      updateNode(selectedNode.id, {
        fillRadialGradientStartPoint: { x: w / 2, y: h / 2 },
        fillRadialGradientEndPoint: { x: w / 2, y: h / 2 },
        fillRadialGradientStartRadius: 0,
        fillRadialGradientEndRadius: Math.max(w, h) / 2,
        fillRadialGradientColorStops: [0, color1, 1, color2],
        fill: undefined,
        fillLinearGradientStartPoint: undefined,
        fillLinearGradientEndPoint: undefined,
        fillLinearGradientColorStops: undefined
      }, { withHistory: true });
    }
  };

  const removeFill = () => {
    updateNode(selectedNode.id, {
      fill: '#cccccc',
      fillLinearGradientStartPoint: undefined,
      fillLinearGradientEndPoint: undefined,
      fillLinearGradientColorStops: undefined,
      fillRadialGradientStartPoint: undefined,
      fillRadialGradientEndPoint: undefined,
      fillRadialGradientStartRadius: undefined,
      fillRadialGradientEndRadius: undefined,
      fillRadialGradientColorStops: undefined
    }, { withHistory: true });
  };

  const hasGradient = selectedNode.fillLinearGradientColorStops || selectedNode.fillRadialGradientColorStops;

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
        GRADIENT EDITOR
      </div>

      {/* Content */}
      <div style={{ flex: 1, overflowY: 'auto', padding: '12px' }}>
        
        {/* Gradient Type */}
        <div style={{ marginBottom: 16 }}>
          <div style={{ fontSize: 11, color: '#9aa0a6', marginBottom: 6 }}>Gradient Type</div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button
              onClick={() => setGradientType('linear')}
              style={{
                flex: 1,
                padding: '8px',
                backgroundColor: gradientType === 'linear' ? '#1a73e8' : '#3a3a3a',
                border: '1px solid #4a4a4a',
                borderRadius: '4px',
                color: '#e8eaed',
                fontSize: '12px',
                cursor: 'pointer',
                transition: 'background 0.2s'
              }}
            >
              Linear
            </button>
            <button
              onClick={() => setGradientType('radial')}
              style={{
                flex: 1,
                padding: '8px',
                backgroundColor: gradientType === 'radial' ? '#1a73e8' : '#3a3a3a',
                border: '1px solid #4a4a4a',
                borderRadius: '4px',
                color: '#e8eaed',
                fontSize: '12px',
                cursor: 'pointer',
                transition: 'background 0.2s'
              }}
            >
              Radial
            </button>
          </div>
        </div>

        {/* Color 1 */}
        <div style={{ marginBottom: 16 }}>
          <div style={{ fontSize: 11, color: '#9aa0a6', marginBottom: 6 }}>Start Color</div>
          <input
            type="color"
            value={color1}
            onChange={(e) => setColor1(e.target.value)}
            style={{
              width: '100%',
              height: 40,
              cursor: 'pointer',
              border: '1px solid #4a4a4a',
              borderRadius: 4,
              backgroundColor: '#3a3a3a'
            }}
          />
        </div>

        {/* Color 2 */}
        <div style={{ marginBottom: 16 }}>
          <div style={{ fontSize: 11, color: '#9aa0a6', marginBottom: 6 }}>End Color</div>
          <input
            type="color"
            value={color2}
            onChange={(e) => setColor2(e.target.value)}
            style={{
              width: '100%',
              height: 40,
              cursor: 'pointer',
              border: '1px solid #4a4a4a',
              borderRadius: 4,
              backgroundColor: '#3a3a3a'
            }}
          />
        </div>

        {/* Angle (Linear only) */}
        {gradientType === 'linear' && (
          <div style={{ marginBottom: 16 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
              <span style={{ fontSize: 11, color: '#9aa0a6' }}>Angle</span>
              <span style={{ fontSize: 11, color: '#1a73e8' }}>{angle}°</span>
            </div>
            <input
              type="range"
              min="0"
              max="360"
              value={angle}
              onChange={(e) => setAngle(parseInt(e.target.value))}
              style={{
                width: '100%',
                cursor: 'pointer'
              }}
            />
          </div>
        )}

        {/* Preview */}
        <div style={{ marginBottom: 16 }}>
          <div style={{ fontSize: 11, color: '#9aa0a6', marginBottom: 6 }}>Preview</div>
          <div
            style={{
              width: '100%',
              height: 80,
              borderRadius: 4,
              border: '1px solid #4a4a4a',
              background: gradientType === 'linear'
                ? `linear-gradient(${angle}deg, ${color1}, ${color2})`
                : `radial-gradient(circle, ${color1}, ${color2})`
            }}
          />
        </div>

        {/* Apply Button */}
        <button
          onClick={applyGradient}
          style={{
            width: '100%',
            padding: '10px',
            backgroundColor: '#1a73e8',
            border: 'none',
            borderRadius: '4px',
            color: '#fff',
            fontSize: '12px',
            fontWeight: 600,
            cursor: 'pointer',
            marginBottom: 8,
            transition: 'background 0.2s'
          }}
          onMouseEnter={(e) => e.target.style.backgroundColor = '#1557b0'}
          onMouseLeave={(e) => e.target.style.backgroundColor = '#1a73e8'}
        >
          Apply Gradient
        </button>

        {/* Remove Gradient Button */}
        {hasGradient && (
          <button
            onClick={removeFill}
            style={{
              width: '100%',
              padding: '10px',
              backgroundColor: '#3a3a3a',
              border: '1px solid #4a4a4a',
              borderRadius: '4px',
              color: '#e8eaed',
              fontSize: '12px',
              fontWeight: 600,
              cursor: 'pointer',
              transition: 'background 0.2s'
            }}
            onMouseEnter={(e) => e.target.style.backgroundColor = '#4a4a4a'}
            onMouseLeave={(e) => e.target.style.backgroundColor = '#3a3a3a'}
          >
            Remove Gradient
          </button>
        )}

        {/* Info */}
        <div style={{
          marginTop: 16,
          padding: 12,
          backgroundColor: '#2a2a2a',
          borderRadius: 4,
          border: '1px solid #3a3a3a'
        }}>
          <div style={{ fontSize: 11, color: '#9aa0a6', lineHeight: 1.5 }}>
            <strong style={{ color: '#e8eaed' }}>Tip:</strong> Linear gradients flow in a direction, 
            while radial gradients spread from the center outward.
          </div>
        </div>

      </div>
    </div>
  );
}
