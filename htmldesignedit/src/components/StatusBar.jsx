import React from 'react';

export default function StatusBar() {
  return (
    <div className="status-bar">
      <div className="status-group left">
        <span className="status-item">Document: Untitled-1.psd</span>
        <span className="status-item">Size: 1920x1080</span>
      </div>
      
      <div className="status-group right">
        <span className="status-item">RGB/8</span>
        <span className="status-item">100%</span>
        <span className="status-pill">Ready</span>
      </div>
    </div>
  );
}
