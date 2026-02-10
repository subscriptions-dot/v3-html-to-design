/**
 * Toast Notification Component
 * Simple toast notifications for user feedback
 */

import React, { useEffect, useState } from 'react';
import { removeToast, subscribeToasts } from './toastService';

export default function ToastContainer() {
  const [displayToasts, setDisplayToasts] = useState([]);
  
  useEffect(() => {
    return subscribeToasts(setDisplayToasts);
  }, []);
  
  return (
    <div style={{
      position: 'fixed',
      top: 20,
      right: 20,
      zIndex: 10002,
      display: 'flex',
      flexDirection: 'column',
      gap: 10,
      pointerEvents: 'none'
    }}>
      {displayToasts.map(toast => (
        <div
          key={toast.id}
          style={{
            background: toast.type === 'error' ? '#ff4444' :
                       toast.type === 'success' ? '#44ff44' :
                       toast.type === 'warning' ? '#ffaa00' : '#4444ff',
            color: '#fff',
            padding: '12px 20px',
            borderRadius: 6,
            boxShadow: '0 4px 12px rgba(0,0,0,0.3)',
            fontSize: 13,
            fontWeight: 500,
            maxWidth: 350,
            pointerEvents: 'auto',
            cursor: 'pointer',
            animation: 'slideIn 0.3s ease-out'
          }}
          onClick={() => removeToast(toast.id)}
        >
          {toast.message}
        </div>
      ))}
      <style>{`
        @keyframes slideIn {
          from {
            transform: translateX(400px);
            opacity: 0;
          }
          to {
            transform: translateX(0);
            opacity: 1;
          }
        }
      `}</style>
    </div>
  );
}
