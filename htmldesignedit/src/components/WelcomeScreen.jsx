import React, { useState, useEffect } from 'react';
import { useEditorStore } from '../store/editorStore';
import { Button } from './ui/button';

const RECENT_KEY = 'lumixai_recent_files';

export default function WelcomeScreen({ onNewProject, onOpenProject }) {
  const isProjectLoaded = useEditorStore((s) => s.isProjectLoaded);
  const theme = useEditorStore((s) => s.theme);
  const [recentFiles, setRecentFiles] = useState([]);
  const isDark = theme === 'dark';

  useEffect(() => {
    try {
      const stored = JSON.parse(localStorage.getItem(RECENT_KEY) || '[]');
      setRecentFiles(stored.slice(0, 5));
    } catch { /* ignore */ }
  }, []);

  if (isProjectLoaded) return null;

  const features = [
    { icon: 'ri-image-ai-line',      label: 'AI Background Removal' },
    { icon: 'ri-layers-line',        label: 'Layer Masks & Effects' },
    { icon: 'ri-file-psd-line',      label: 'PSD Import & Export' },
    { icon: 'ri-brush-ai-line',      label: 'Smart Brush Tools' },
  ];

  const quickTips = [
    { kbd: 'Ctrl/Cmd + K', desc: 'Quick Actions Palette' },
    { kbd: 'V / B / T', desc: 'Move · Brush · Text' },
    { kbd: 'Ctrl/Cmd + /', desc: 'All Keyboard Shortcuts' },
  ];

  return (
    <div
      className="absolute inset-0 z-[1200] flex items-center justify-center backdrop-blur-sm"
      style={{ background: isDark ? 'rgba(10,14,20,0.97)' : 'rgba(240,244,248,0.97)' }}
    >
      <div style={{
        width: 'min(94vw, 720px)',
        borderRadius: 20,
        border: `1px solid ${isDark ? '#2f3f55' : '#d0d9e5'}`,
        background: isDark ? '#131c28' : '#ffffff',
        padding: '48px 48px 36px',
        boxShadow: '0 40px 80px rgba(0,0,0,0.5)',
      }}>
        {/* Logo + Title */}
        <div style={{ textAlign: 'center', marginBottom: 36 }}>
          <div style={{
            width: 56, height: 56, borderRadius: 14,
            background: 'linear-gradient(135deg, #137fec, #6366f1)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            margin: '0 auto 16px', fontSize: 28, color: '#fff',
            boxShadow: '0 8px 24px rgba(19,127,236,0.4)'
          }}>
            <i className="ri-image-circle-ai-line" />
          </div>
          <h1 style={{ fontSize: 36, fontWeight: 800, color: isDark ? '#e8edf5' : '#1f2a38', margin: 0, letterSpacing: -0.5 }}>
            LumixAI Studio
          </h1>
          <p style={{ fontSize: 14, color: isDark ? '#6b7f96' : '#8a9ab0', marginTop: 6 }}>
            Professional AI-Powered Design Tool
          </p>
        </div>

        {/* Action Buttons */}
        <div style={{ display: 'flex', gap: 12, justifyContent: 'center', marginBottom: 32 }}>
          <button
            onClick={onNewProject}
            style={{
              padding: '14px 32px', borderRadius: 12, border: 'none',
              background: 'linear-gradient(135deg, #137fec, #6366f1)',
              color: '#fff', fontSize: 14, fontWeight: 700, cursor: 'pointer',
              display: 'flex', alignItems: 'center', gap: 8,
              boxShadow: '0 4px 16px rgba(19,127,236,0.4)',
              transition: 'all 0.2s'
            }}
          >
            <i className="ri-add-circle-line" style={{ fontSize: 18 }} />
            New Project
          </button>
          <button
            onClick={onOpenProject}
            style={{
              padding: '14px 32px', borderRadius: 12,
              border: `1px solid ${isDark ? '#2f3f55' : '#d0d9e5'}`,
              background: isDark ? '#1e2d42' : '#f0f4f8',
              color: isDark ? '#e8edf5' : '#1f2a38',
              fontSize: 14, fontWeight: 600, cursor: 'pointer',
              display: 'flex', alignItems: 'center', gap: 8,
              transition: 'all 0.2s'
            }}
          >
            <i className="ri-folder-open-line" style={{ fontSize: 18 }} />
            Open File
          </button>
        </div>

        {/* Feature Pills */}
        <div style={{ display: 'flex', gap: 8, justifyContent: 'center', flexWrap: 'wrap', marginBottom: 28 }}>
          {features.map(f => (
            <div key={f.label} style={{
              display: 'flex', alignItems: 'center', gap: 6,
              padding: '5px 12px', borderRadius: 999,
              background: isDark ? '#1a2535' : '#f0f4f8',
              border: `1px solid ${isDark ? '#2f3f55' : '#d0d9e5'}`,
              fontSize: 11, color: isDark ? '#8aa3c0' : '#5a7090', fontWeight: 500
            }}>
              <i className={f.icon} style={{ fontSize: 13, color: '#2d8fff' }} />
              {f.label}
            </div>
          ))}
        </div>

        {/* Recent Files */}
        {recentFiles.length > 0 && (
          <div style={{ borderTop: `1px solid ${isDark ? '#2f3f55' : '#e8edf5'}`, paddingTop: 20 }}>
            <div style={{ fontSize: 10, fontWeight: 700, color: isDark ? '#5a7090' : '#8a9ab0', letterSpacing: 1, textTransform: 'uppercase', marginBottom: 10 }}>
              Recent Files
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              {recentFiles.map((f, i) => (
                <button key={i} style={{
                  display: 'flex', alignItems: 'center', gap: 10,
                  padding: '7px 10px', borderRadius: 8, border: 'none',
                  background: 'transparent', cursor: 'pointer', textAlign: 'left',
                  color: isDark ? '#a3b3c8' : '#4a5568', fontSize: 12,
                  transition: 'background 0.15s'
                }}
                  onMouseEnter={e => e.currentTarget.style.background = isDark ? '#1e2d42' : '#f0f4f8'}
                  onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
                >
                  <i className="ri-file-line" style={{ fontSize: 14, color: '#2d8fff', flexShrink: 0 }} />
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {typeof f === 'string' ? f : f.name}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Quick Tips */}
        <div style={{ marginTop: 20, padding: '12px 14px', borderRadius: 10, background: isDark ? 'rgba(19,127,236,0.08)' : 'rgba(19,127,236,0.06)', border: `1px solid ${isDark ? '#1e3a5f' : '#cfe0f5'}` }}>
          <div style={{ fontSize: 10, fontWeight: 700, color: '#2d8fff', letterSpacing: 1, textTransform: 'uppercase', marginBottom: 8, display: 'flex', alignItems: 'center', gap: 5 }}>
            <i className="ri-lightbulb-flash-line" /> Quick Tips
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
            {quickTips.map(t => (
              <div key={t.kbd} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 11, color: isDark ? '#a3b3c8' : '#4a5568' }}>
                <span>{t.desc}</span>
                <span style={{ fontFamily: 'monospace', fontSize: 10, padding: '2px 7px', borderRadius: 4, background: isDark ? '#0f1826' : '#e8edf5', color: isDark ? '#e8edf5' : '#1f2a38', border: `1px solid ${isDark ? '#2f3f55' : '#d0d9e5'}` }}>{t.kbd}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Drag drop hint */}
        <div style={{ textAlign: 'center', marginTop: 16, fontSize: 11, color: isDark ? '#3a4d67' : '#b0bec5' }}>
          <i className="ri-drag-drop-line" style={{ marginRight: 6 }} />
          Drag & drop images, PSD, HTML, or JSON files anywhere to open
        </div>
      </div>
    </div>
  );
}
