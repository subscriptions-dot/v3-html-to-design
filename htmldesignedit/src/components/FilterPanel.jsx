import React, { useState } from 'react';
import { useEditorStore } from '../store/editorStore';

export default function FilterPanel() {
  const { nodes, selectedIds, updateNode } = useEditorStore();
  const [activeFilter, setActiveFilter] = useState(null);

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
        Select a layer to apply filters
      </div>
    );
  }

  const filters = selectedNode.filters || {};

  const applyFilter = (filterName, value) => {
    const updatedFilters = {
      ...filters,
      [filterName]: value
    };
    updateNode(selectedNode.id, { filters: updatedFilters }, { withHistory: true });
  };

  const removeFilter = (filterName) => {
    const updatedFilters = { ...filters };
    delete updatedFilters[filterName];
    updateNode(selectedNode.id, { filters: updatedFilters }, { withHistory: true });
  };

  const filterCategories = [
    {
      name: 'Adjustments',
      filters: [
        {
          id: 'brightness',
          label: 'Brightness',
          min: -1,
          max: 1,
          step: 0.01,
          default: 0,
          unit: ''
        },
        {
          id: 'contrast',
          label: 'Contrast',
          min: -100,
          max: 100,
          step: 1,
          default: 0,
          unit: ''
        },
        {
          id: 'hue',
          label: 'Hue',
          min: 0,
          max: 359,
          step: 1,
          default: 0,
          unit: '°'
        },
        {
          id: 'saturation',
          label: 'Saturation',
          min: -2,
          max: 10,
          step: 0.1,
          default: 0,
          unit: ''
        }
      ]
    },
    {
      name: 'Blur & Sharpen',
      filters: [
        {
          id: 'blur',
          label: 'Gaussian Blur',
          min: 0,
          max: 40,
          step: 0.5,
          default: 0,
          unit: 'px'
        }
      ]
    },
    {
      name: 'Effects',
      filters: [
        {
          id: 'noise',
          label: 'Noise',
          min: 0,
          max: 1,
          step: 0.01,
          default: 0,
          unit: ''
        },
        {
          id: 'pixelate',
          label: 'Pixelate',
          min: 1,
          max: 20,
          step: 1,
          default: 1,
          unit: 'px'
        }
      ]
    },
    {
      name: 'Advanced',
      filters: [
        {
          id: 'levels', // Keeping id as levels to match CanvasStage logic I just wrote
          label: 'Posterize',
          min: 1,
          max: 20,
          step: 1,
          default: 20,
          unit: ' lv'
        },
        // We can add more specific levels controls if needed (Black/White point)
        // But single slider is easier to map to a standard filter first.
        {
           id: 'threshold',
           label: 'Threshold',
           min: 0,
           max: 255,
           step: 1,
           default: 128,
           unit: ''
        }
      ]
    }
  ];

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
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center'
      }}>
        <div style={{
          fontWeight: 600,
          fontSize: 11,
          letterSpacing: 0.5,
          textTransform: 'uppercase',
          color: '#9aa0a6'
        }}>
          FILTERS
        </div>
        {Object.keys(filters).length > 0 && (
          <button
            onClick={() => updateNode(selectedNode.id, { filters: {} }, { withHistory: true })}
            style={{
              padding: '4px 8px',
              backgroundColor: '#3a3a3a',
              border: 'none',
              borderRadius: '4px',
              color: '#ff6b6b',
              fontSize: '10px',
              cursor: 'pointer',
              transition: 'background 0.2s'
            }}
            onMouseEnter={(e) => e.target.style.backgroundColor = '#4a4a4a'}
            onMouseLeave={(e) => e.target.style.backgroundColor = '#3a3a3a'}
          >
            Clear All
          </button>
        )}
      </div>

      {/* Active Filters Summary */}
      {Object.keys(filters).length > 0 && (
        <div style={{
          padding: '12px',
          backgroundColor: '#2a2a2a',
          borderBottom: '1px solid #3a3a3a'
        }}>
          <div style={{ fontSize: 10, color: '#9aa0a6', marginBottom: 8 }}>Active Filters:</div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {Object.entries(filters).map(([key, value]) => (
              <div
                key={key}
                style={{
                  padding: '4px 8px',
                  backgroundColor: '#1a73e8',
                  borderRadius: '12px',
                  fontSize: '10px',
                  color: '#fff',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6
                }}
              >
                <span>{key}</span>
                <button
                  onClick={() => removeFilter(key)}
                  style={{
                    background: 'none',
                    border: 'none',
                    color: '#fff',
                    cursor: 'pointer',
                    padding: 0,
                    fontSize: '12px',
                    lineHeight: 1
                  }}
                >
                  ×
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Filter Categories */}
      <div style={{ flex: 1, overflowY: 'auto', padding: '12px' }}>
        {filterCategories.map((category) => (
          <div key={category.name} style={{ marginBottom: 20 }}>
            <div style={{
              fontSize: 11,
              fontWeight: 600,
              color: '#e8eaed',
              marginBottom: 12,
              textTransform: 'uppercase',
              letterSpacing: 0.5
            }}>
              {category.name}
            </div>

            {category.filters.map((filter) => {
              const currentValue = filters[filter.id] ?? filter.default;
              const isActive = filters[filter.id] !== undefined;

              return (
                <div
                  key={filter.id}
                  style={{
                    marginBottom: 16,
                    padding: '12px',
                    backgroundColor: isActive ? '#2a2a2a' : 'transparent',
                    borderRadius: '6px',
                    border: isActive ? '1px solid #1a73e8' : '1px solid transparent',
                    transition: 'all 0.2s'
                  }}
                >
                  <div style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    marginBottom: 8
                  }}>
                    <span style={{ fontSize: 12, color: '#e8eaed', fontWeight: isActive ? 600 : 400 }}>
                      {filter.label}
                    </span>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span style={{ fontSize: 11, fontWeight: 600, color: '#1a73e8', minWidth: 50, textAlign: 'right' }}>
                        {currentValue.toFixed(filter.step < 1 ? 2 : 0)}{filter.unit}
                      </span>
                      {isActive && (
                        <button
                          onClick={() => removeFilter(filter.id)}
                          style={{
                            background: 'none',
                            border: 'none',
                            color: '#666',
                            cursor: 'pointer',
                            fontSize: '16px',
                            padding: 0,
                            lineHeight: 1
                          }}
                          title="Remove filter"
                        >
                          ×
                        </button>
                      )}
                    </div>
                  </div>

                  <input
                    type="range"
                    min={filter.min}
                    max={filter.max}
                    step={filter.step}
                    value={currentValue}
                    onChange={(e) => applyFilter(filter.id, parseFloat(e.target.value))}
                    style={{
                      width: '100%',
                      height: '4px',
                      borderRadius: '2px',
                      outline: 'none',
                      background: `linear-gradient(to right, #1a73e8 0%, #1a73e8 ${((currentValue - filter.min) / (filter.max - filter.min)) * 100}%, #3a3a3a ${((currentValue - filter.min) / (filter.max - filter.min)) * 100}%, #3a3a3a 100%)`,
                      cursor: 'pointer',
                      WebkitAppearance: 'none',
                      appearance: 'none'
                    }}
                  />

                  <div style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    marginTop: 4,
                    fontSize: 9,
                    color: '#666'
                  }}>
                    <span>{filter.min}{filter.unit}</span>
                    <span>{filter.max}{filter.unit}</span>
                  </div>
                </div>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}
