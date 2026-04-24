import React, { useState } from "react";
import { useEditorStore } from "../store/editorStore";
import Inspector from "./Inspector";
import TextFormattingPanel from "./TextFormattingPanel";
import GradientEditorPanel from "./GradientEditorPanel";
import FilterPanel from "./FilterPanel";
import LayerEffectsPanel from "./LayerEffectsPanel";
import AIModelPanel from "./AIModelPanel";
import HistoryPanel from "./HistoryPanel";
import BrandKitPanel from "./BrandKitPanel";
import ElementsLibraryPanel from "./ElementsLibraryPanel";
import ActionsPanel from "./ActionsPanel";

import "./RightPanel.css";

const TABS = [
  { id: 'properties', label: 'Props',    icon: 'ri-settings-3-line' },
  { id: 'elements',   label: 'Elements', icon: 'ri-shapes-line' },
  { id: 'text',       label: 'Text',     icon: 'ri-font-size-2' },
  { id: 'gradient',   label: 'Gradient', icon: 'ri-contrast-2-fill' },
  { id: 'filters',    label: 'Filters',  icon: 'ri-equalizer-line' },
  { id: 'effects',    label: 'Effects',  icon: 'ri-magic-line' },
  { id: 'brand',      label: 'Brand',    icon: 'ri-briefcase-4-line' },
  { id: 'actions',    label: 'Actions',  icon: 'ri-recycle-line' },
  { id: 'history',    label: 'History',  icon: 'ri-history-line' },
  { id: 'ai',         label: 'AI',       icon: 'ri-sparkling-2-line' },
];


export default function RightPanel({ onCollapse }) {
  const [activeTab, setActiveTab] = useState('properties');
  const theme = useEditorStore((s) => s.theme);
  const isDark = theme === 'dark';

  // ── colors ──────────────────────────────────────────────
  const border   = isDark ? '#2a3a50' : '#d0d9e5';
  const sidebarBg = isDark ? '#111820' : '#e8edf4';
  const topBg    = isDark ? '#141e2c' : '#f0f4f8';
  const contentBg = isDark ? '#18222f' : '#ffffff';
  const activeClr = '#2d8fff';
  const mutedClr  = isDark ? '#4a6080' : '#9aacbe';
  const activeSideBg = isDark ? '#1e2d42' : '#dce8f8';
  const hoverBg   = isDark ? '#1a2840' : '#e0eaf6';

  return (
    <div data-text-edit-ui="true" style={{
      display: 'flex',
      height: '100%',
      borderLeft: `1px solid ${border}`,
      background: contentBg,
      minWidth: 0,
    }}>

      {/* ── LEFT VERTICAL SIDEBAR ── */}
      <div style={{
        width: 44,
        background: sidebarBg,
        borderRight: `1px solid ${border}`,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        paddingTop: 8,
        gap: 2,
        flexShrink: 0,
      }}>
        {TABS.map(tab => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              title={tab.label}
              style={{
                width: 36,
                height: 36,
                border: 'none',
                borderRadius: 8,
                background: isActive ? activeSideBg : 'transparent',
                color: isActive ? activeClr : mutedClr,
                cursor: 'pointer',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 2,
                transition: 'all 0.15s',
                fontSize: 8,
                fontWeight: isActive ? 700 : 500,
                letterSpacing: '0.2px',
                textTransform: 'uppercase',
                borderLeft: isActive ? `2px solid ${activeClr}` : '2px solid transparent',
              }}
              onMouseEnter={e => { if (!isActive) e.currentTarget.style.background = hoverBg; }}
              onMouseLeave={e => { if (!isActive) e.currentTarget.style.background = 'transparent'; }}
            >
              <i className={tab.icon} style={{ fontSize: 16 }} />
              <span style={{ fontSize: 7, lineHeight: 1 }}>{tab.label}</span>
            </button>
          );
        })}

        {/* spacer */}
        <div style={{ flex: 1 }} />

        {/* Collapse button */}
        {typeof onCollapse === 'function' && (
          <button
            onClick={onCollapse}
            title="Hide Properties Panel (F8)"
            style={{
              width: 36, height: 36, border: 'none', borderRadius: 8,
              background: 'transparent', color: mutedClr, cursor: 'pointer',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              marginBottom: 8, transition: 'all 0.15s',
            }}
            onMouseEnter={e => e.currentTarget.style.background = hoverBg}
            onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
          >
            <i className="ri-layout-right-2-line" style={{ fontSize: 16 }} />
          </button>
        )}
      </div>

      {/* ── RIGHT CONTENT AREA ── */}
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minWidth: 0, minHeight: 0 }}>

        {/* TOP HORIZONTAL TABS */}
        <div style={{
          display: 'flex',
          background: topBg,
          borderBottom: `1px solid ${border}`,
          flexShrink: 0,
          overflowX: 'auto',
        }}>
          {TABS.map(tab => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                title={tab.label}
                style={{
                  flex: 1,
                  minWidth: 40,
                  padding: '7px 4px 5px',
                  border: 'none',
                  borderBottom: isActive ? `2px solid ${activeClr}` : '2px solid transparent',
                  background: isActive ? contentBg : 'transparent',
                  color: isActive ? activeClr : mutedClr,
                  cursor: 'pointer',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  gap: 2,
                  transition: 'all 0.15s',
                  fontSize: 8,
                  fontWeight: isActive ? 700 : 500,
                  letterSpacing: '0.3px',
                  textTransform: 'uppercase',
                  whiteSpace: 'nowrap',
                }}
              >
                <i className={tab.icon} style={{ fontSize: 13 }} />
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* CONTENT */}
        <div style={{ flex: 1, overflowY: 'auto', minHeight: 0 }}>
          {activeTab === 'properties' && <Inspector />}
          {activeTab === 'elements'   && <ElementsLibraryPanel />}
          {activeTab === 'text'       && <TextFormattingPanel />}
          {activeTab === 'gradient'   && <GradientEditorPanel />}
          {activeTab === 'filters'    && <FilterPanel />}
          {activeTab === 'effects'    && <LayerEffectsPanel />}
          {activeTab === 'brand'      && <BrandKitPanel />}
          {activeTab === 'actions'    && <ActionsPanel />}
          {activeTab === 'history'    && <HistoryPanel />}
          {activeTab === 'ai'         && <AIModelPanel />}
        </div>
      </div>
    </div>
  );
}
