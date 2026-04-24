/**
 * Loading Spinner Component
 * Displays a loading overlay with spinner and optional cancel button
 */

import React from 'react';

export default function LoadingOverlay({ message = 'Loading...', show, onCancel, progress }) {
  if (!show) return null;

  return (
    <div style={{
      position: 'fixed',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      background: 'rgba(0, 0, 0, 0.7)',
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'center',
      zIndex: 10001,
      backdropFilter: 'blur(4px)',
    }}>
      <div style={{
        background: 'rgba(20, 28, 40, 0.95)',
        border: '1px solid #2f3f55',
        borderRadius: 12,
        padding: '28px 40px',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        minWidth: 240,
        boxShadow: '0 20px 60px rgba(0,0,0,0.6)',
      }}>
        <div style={{
          width: 50,
          height: 50,
          border: '4px solid rgba(255, 255, 255, 0.15)',
          borderTop: '4px solid #3b82f6',
          borderRadius: '50%',
          animation: 'spin 1s linear infinite',
        }} />
        {message && (
          <div style={{
            marginTop: 18,
            color: '#e8edf5',
            fontSize: 14,
            fontWeight: 500,
            textAlign: 'center',
            maxWidth: 300,
          }}>
            {message}
          </div>
        )}
        {typeof progress === 'number' && (
          <div style={{ marginTop: 12, width: 240, height: 4, borderRadius: 2, background: 'rgba(255,255,255,0.1)', overflow: 'hidden' }}>
            <div style={{ width: `${Math.max(0, Math.min(100, progress))}%`, height: '100%', background: 'linear-gradient(90deg,#3b82f6,#6366f1)', transition: 'width 0.2s' }} />
          </div>
        )}
        {onCancel && (
          <button
            onClick={onCancel}
            style={{
              marginTop: 18,
              padding: '7px 18px',
              border: '1px solid #3a4d67',
              background: 'transparent',
              color: '#a3b3c8',
              borderRadius: 6,
              fontSize: 12,
              fontWeight: 600,
              cursor: 'pointer',
              transition: 'all 0.15s',
            }}
            onMouseEnter={e => { e.currentTarget.style.background = '#1e2d42'; e.currentTarget.style.color = '#fff'; }}
            onMouseLeave={e => { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.color = '#a3b3c8'; }}
          >
            Cancel
          </button>
        )}
      </div>
      <style>{`
        @keyframes spin {
          0% { transform: rotate(0deg); }
          100% { transform: rotate(360deg); }
        }
      `}</style>
    </div>
  );
}
