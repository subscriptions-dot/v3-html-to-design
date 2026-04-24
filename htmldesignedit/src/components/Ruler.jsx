import React, {  useRef, useEffect } from 'react';

// Ruler component using HTML5 Canvas for performance
export default function Ruler({ 
    orientation = 'h', // 'h' or 'v'
    scale = 1, 
    offset = 0, 
    start = 0, // Ruler start value (e.g. -500)
    origin = 0,
    unit = 'px',
    length = 2000, 
    onDragGuide // Callback when dragging from ruler starts
}) {
    const canvasRef = useRef(null);
    const THICKNESS = 20;

    useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas) return;

        const ctx = canvas.getContext('2d');
        const dpr = window.devicePixelRatio || 1;
        
        // Logical size
        const width = orientation === 'h' ? length : THICKNESS;
        const height = orientation === 'h' ? THICKNESS : length;

        // Actual size
        canvas.width = width * dpr;
        canvas.height = height * dpr;
        canvas.style.width = `${width}px`;
        canvas.style.height = `${height}px`;

        ctx.scale(dpr, dpr);
        ctx.fillStyle = '#333'; // Ruler bg
        ctx.fillRect(0, 0, width, height);
        
        ctx.fillStyle = '#888'; // Tick color
        ctx.strokeStyle = '#888';
        ctx.lineWidth = 1;
        ctx.font = '10px sans-serif';

        const unitFactor = {
          px: 1,
          pt: 0.75,
          mm: 3.7795275591,
          cm: 37.795275591,
          in: 96,
        }[unit] || 1;
        const formatLabel = (pxVal) => {
          const val = (pxVal - origin) / unitFactor;
          const rounded = Math.abs(val) >= 100 ? Math.round(val) : Math.round(val * 10) / 10;
          return `${rounded}`;
        };
        
        // Draw Ticks
        // We want ticks based on logical units (pixels in methods)
        // Step size should adjust with scale to avoid cramping
        let step = 100;
        if (scale > 2) step = 20;
        else if (scale > 0.8) step = 50;
        else if (scale < 0.2) step = 500;
        
        // Drawing loops needs to map "World Value" -> "Screen Pixel"
        
        ctx.beginPath();
        
        // Loop range logic
        const startWorld = start;
        const endWorld = start + (orientation === 'h' ? width : height) / scale;
        
        // Find first nice step
        const firstTick = Math.ceil(startWorld / step) * step;
        
        for (let val = firstTick; val < endWorld; val += step) {
             const pos = (val - start) * scale;
             // Skip if too close to start (clipping with corner)? 
             // Logic: if pos < 0, don't draw.
             if (pos < -5) continue;
            
            // Major tick
            if (orientation === 'h') {
                ctx.moveTo(pos, 0);
                ctx.lineTo(pos, THICKNESS);
                ctx.fillText(formatLabel(val), pos + 2, 10);
            } else {
                ctx.moveTo(0, pos);
                ctx.lineTo(THICKNESS, pos);
                // vertical text is hard, simple number
                ctx.save();
                ctx.translate(2, pos + 10);
                ctx.rotate(-Math.PI / 2);
                ctx.fillText(formatLabel(val), 0, 0);
                ctx.restore();
            }
            
            // Subdivisions (simple 1 middle tick)
            const sub = step / 2;
            const subPos = (val + sub - start) * scale;
             if (orientation === 'h') {
                ctx.moveTo(subPos, THICKNESS * 0.75);
                ctx.lineTo(subPos, THICKNESS);
            } else {
                ctx.moveTo(THICKNESS * 0.75, subPos);
                ctx.lineTo(THICKNESS, subPos);
            }
        }
        ctx.stroke();

    }, [orientation, scale, offset, start, origin, unit, length]);

    const handleMouseDown = (e) => {
        // Drag new guide
        if(onDragGuide) onDragGuide(orientation, e);
    };

    return (
        <canvas 
            ref={canvasRef} 
            className="ruler-canvas"
            style={{ 
                display: 'block', 
                cursor: orientation === 'h' ? 'row-resize' : 'col-resize',
                backgroundColor: '#333',
                borderBottom: orientation === 'h' ? '1px solid #555' : 'none',
                borderRight: orientation === 'v' ? '1px solid #555' : 'none',
                pointerEvents: 'auto'
            }}
            onMouseDown={handleMouseDown}
        />
    );
}
