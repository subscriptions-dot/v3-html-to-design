import React from 'react';
import Ruler from '../Ruler';

const CanvasRulerContainer = ({
  view,
  rulersEnabled,
  onDragGuideStart,
}) => {
  return (
    <>
      {/* Corner */}
      <div
        style={{
          gridColumn: "1 / 2",
          gridRow: "1 / 2",
          background: "#333",
          zIndex: 10,
          borderBottom: "1px solid #555",
          borderRight: "1px solid #555",
        }}
      />

      {/* Top Ruler */}
      <div
        style={{
          gridColumn: "2 / 3",
          gridRow: "1 / 2",
          overflow: "hidden",
          position: "relative",
          zIndex: 10,
        }}
      >
        {rulersEnabled && (
          <div style={{ transform: `translateX(${view.x}px)` }}>
            <Ruler
              orientation="h"
              scale={view.scale}
              start={0}
              length={50000}
              onDragGuide={onDragGuideStart}
            />
          </div>
        )}
      </div>

      {/* Left Ruler */}
      <div
        style={{
          gridColumn: "1 / 2",
          gridRow: "2 / 3",
          overflow: "hidden",
          position: "relative",
          zIndex: 10,
        }}
      >
        {rulersEnabled && (
          <div style={{ transform: `translateY(${view.y}px)` }}>
            <Ruler
              orientation="v"
              scale={view.scale}
              length={50000}
              onDragGuide={onDragGuideStart}
            />
          </div>
        )}
      </div>
    </>
  );
};

export default CanvasRulerContainer;
