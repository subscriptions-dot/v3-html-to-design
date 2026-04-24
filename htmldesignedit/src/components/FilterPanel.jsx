import React, { useState } from 'react';
import { useEditorStore } from '../store/editorStore';

// Reuse consistency components
const Section = ({ title, children, defaultOpen = true, actions = null }) => {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className={`adobe-section ${open ? 'is-open' : 'is-closed'}`} style={{ borderBottom: '1px solid rgba(0,0,0,0.2)' }}>
      <div 
        onClick={() => setOpen(!open)}
        style={{ 
          padding: '8px 12px', 
          display: 'flex', 
          alignItems: 'center', 
          justifyContent: 'space-between', 
          cursor: 'pointer',
          background: '#24292e'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{ fontSize: 10, fontWeight: 800, color: '#8899aa', textTransform: 'uppercase', letterSpacing: '0.05em' }}>{title}</span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            {actions}
            <i className={open ? "ri-arrow-down-s-line" : "ri-arrow-right-s-line"} style={{ color: '#556677', fontSize: 14 }} />
        </div>
      </div>
      {open && <div style={{ padding: '12px' }}>{children}</div>}
    </div>
  );
};

export default function FilterPanel() {
  const { nodes, selectedIds, updateNode } = useEditorStore();
  const [activeFilter, setActiveFilter] = useState(null);

  const selectedNode = selectedIds.length === 1 ? nodes.find(n => n.id === selectedIds[0]) : null;

  if (!selectedNode) {
    return (
      <div style={{ padding: '40px 20px', textAlign: 'center', color: '#556677', fontSize: 12 }}>
         <i className="ri-filter-line" style={{ fontSize: 32, display: 'block', marginBottom: 12, opacity: 0.3 }} />
         Select a layer to apply filters
      </div>
    );
  }

  const filters = selectedNode.filters || {};

  const shouldClearFilterValue = (filterName, value) => {
    const n = Number(value);
    if (!Number.isFinite(n)) return true;
    switch (filterName) {
      case 'levels':
        return n >= 255;
      case 'pixelate':
        return n <= 1;
      case 'threshold':
        return n <= 0;
      default:
        return n === 0;
    }
  };

  const applyFilter = (filterName, value) => {
    const updatedFilters = { ...filters };
    if (shouldClearFilterValue(filterName, value)) {
      delete updatedFilters[filterName];
    } else {
      updatedFilters[filterName] = value;
    }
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
          min: -180,
          max: 180,
          step: 1,
          default: 0,
          unit: '°'
        },
        {
          id: 'saturation',
          label: 'Saturation',
          min: -2,
          max: 2,
          step: 0.05,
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
          min: 2,
          max: 255,
          step: 1,
          default: 255,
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
    <div className="adobe-filters" style={{ background: '#1c2128' }}>
      {filterCategories.map((category) => (
        <Section 
          key={category.name} 
          title={category.name}
          actions={
            category.filters.some(f => filters[f.id] !== undefined) && (
                <button 
                  onClick={(e) => {
                      e.stopPropagation();
                      const nextFilters = {...filters};
                      category.filters.forEach(f => delete nextFilters[f.id]);
                      updateNode(selectedNode.id, { filters: nextFilters });
                  }}
                  style={{ background: 'transparent', border: 'none', color: '#ff4444', fontSize: 9, fontWeight: 700, cursor: 'pointer' }}
                >
                    RESET
                </button>
            )
          }
        >
          {category.filters.map((filter) => {
            const currentValue = filters[filter.id] ?? filter.default;
            const isActive = filters[filter.id] !== undefined;

            return (
              <div key={filter.id} style={{ marginBottom: 12 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <i className={isActive ? "ri-checkbox-circle-fill" : "ri-checkbox-blank-circle-line"} style={{ color: isActive ? '#3b82f6' : '#556677', fontSize: 10 }} />
                        <span style={{ fontSize: 11, fontWeight: 600, color: isActive ? '#fff' : '#8899aa' }}>{filter.label}</span>
                    </div>
                    <span style={{ fontSize: 10, fontWeight: 700, color: '#3b82f6' }}>{currentValue.toFixed(filter.step < 1 ? 2 : 0)}{filter.unit}</span>
                </div>
                <input
                  type="range"
                  min={filter.min}
                  max={filter.max}
                  step={filter.step}
                  value={currentValue}
                  onChange={(e) => applyFilter(filter.id, parseFloat(e.target.value))}
                  style={{ width: '100%', accentColor: '#3b82f6', height: 4 }}
                />
              </div>
            );
          })}
        </Section>
      ))}
    </div>
  );
}
