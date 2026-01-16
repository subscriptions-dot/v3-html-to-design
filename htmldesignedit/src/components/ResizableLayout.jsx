import React, { useState, useRef, useEffect } from "react";

export default function ResizableLayout({ left, center, right }) {
  const [leftW, setLeftW] = useState(280);
  const [rightW, setRightW] = useState(280);
  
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
        const w = Math.max(200, Math.min(450, x));
        setLeftW(w);
      }

      if (isResizingRight.current) {
        // Right width is total - x
        const w = Math.max(240, Math.min(450, bounds.width - x));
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

  return (
    <div className="resizable-layout" ref={containerRef}>
      {/* LEFT PANEL */}
      <div className="r-panel" style={{ width: leftW }}>
        {left}
      </div>

      {/* RESIZER 1 */}
      <div className="resizer" onMouseDown={startResizeLeft} />

      {/* CENTER PANEL */}
      <div className="r-center">
        {center}
      </div>

      {/* RESIZER 2 */}
      <div className="resizer" onMouseDown={startResizeRight} />

      {/* RIGHT PANEL */}
      <div className="r-panel" style={{ width: rightW }}>
        {right}
      </div>
    </div>
  );
}
