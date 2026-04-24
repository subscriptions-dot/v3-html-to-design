import React, { useState, useRef, useEffect } from "react";

export default function ResizableLayout({ left, center, right }) {
  const [leftW, setLeftW] = useState(280);
  const [rightW, setRightW] = useState(320);
  
  const containerRef = useRef(null);
  const isResizingLeft = useRef(false);
  const isResizingRight = useRef(false);

  useEffect(() => {
    const onMove = (e) => {
      if (!containerRef.current) return;
      const bounds = containerRef.current.getBoundingClientRect();
      const x = e.clientX - bounds.left;

      if (isResizingLeft.current) {
        // Clamp between 200 and 400
        const w = Math.max(220, Math.min(460, x));
        setLeftW(w);
      }

      if (isResizingRight.current) {
        // Right width is total - x
        const w = Math.max(280, Math.min(520, bounds.width - x));
        setRightW(w);
      }
    };

    const onUp = () => {
      isResizingLeft.current = false;
      isResizingRight.current = false;
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
    };

    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
    return () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };
  }, []);

  const startResizeLeft = () => {
    isResizingLeft.current = true;
    document.body.style.cursor = "col-resize";
    document.body.style.userSelect = "none";
  };

  const startResizeRight = () => {
    isResizingRight.current = true;
    document.body.style.cursor = "col-resize";
    document.body.style.userSelect = "none";
  };

  const hasLeft = !!left;
  const hasRight = !!right;

  return (
    <div className="resizable-layout" ref={containerRef}>
      {/* LEFT PANEL */}
      {hasLeft && (
        <div className="r-panel r-panel-left" style={{ width: leftW }}>
          {left}
        </div>
      )}

      {/* RESIZER 1 */}
      {hasLeft && <div className="resizer" onMouseDown={startResizeLeft} />}

      {/* CENTER PANEL */}
      <div className="r-center">
        {center}
      </div>

      {/* RESIZER 2 */}
      {hasRight && <div className="resizer" onMouseDown={startResizeRight} />}

      {/* RIGHT PANEL */}
      {hasRight && (
        <div className="r-panel r-panel-right" style={{ width: rightW }}>
          {right}
        </div>
      )}
    </div>
  );
}
