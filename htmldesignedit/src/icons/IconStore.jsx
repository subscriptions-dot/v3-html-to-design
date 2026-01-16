import React from 'react';

// Common Icon Props
const defaultProps = {
    width: "24",
    height: "24",
    viewBox: "0 0 24 24",
    fill: "currentColor"
};

export const Icons = {
    Move: (props) => (
        <svg {...defaultProps} {...props}>
             <path d="M12.9,3.1L3.4,12l8.3,1.9v8.3h1.8V14l8.3-2.1L12.9,3.1z M5.8,11.8l7.2-6.7l5.9,5.5l-6.1,1.5L5.8,11.8z" fill="none" stroke="currentColor" strokeWidth="1.5"/>
             <path d="M20.5 11.5L12 3L3.5 11.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
             <path d="M12 21V12" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
             <path d="M12 12L20.5 11.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
             <path d="M12 12L3.5 11.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
        </svg>
    ),
    MoveTool: (props) => (
       <svg {...defaultProps} {...props} viewBox="0 0 24 24">
            <path d="M3.5 3.5l6.5 16.5l3.5-7l7-3.5L3.5 3.5z" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" fill="none"/>
       </svg>
    ),
    MarqueeRect: (props) => (
        <svg {...defaultProps} {...props}>
            <rect x="3" y="3" width="18" height="18" rx="1" stroke="currentColor" strokeWidth="1.5" strokeDasharray="4 2" fill="none" />
        </svg>
    ),
    Lasso: (props) => (
        <svg {...defaultProps} {...props}>
            <path d="M12.5,4c-4.4,0-8,3.6-8,8s3.6,8,8,8c1.3,0,2.5-0.3,3.6-0.8l1.4,1.4C16,21.5,14.3,22,12.5,22c-5.5,0-10-4.5-10-10 S7,2,12.5,2c2.4,0,4.6,0.9,6.4,2.3l-1.4,1.4C16.1,4.6,14.4,4,12.5,4z" stroke="currentColor" strokeWidth="1.5" fill="none" />
            <path d="M17.5 7.5l3.5 3.5-1.5 1.5-3.5-3.5z" fill="currentColor"/>
        </svg>
    ),
    Crop: (props) => (
        <svg {...defaultProps} {...props}>
            <path d="M6 2v14a2 2 0 0 0 2 2h14" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" fill="none"/>
            <path d="M18 22V8a2 2 0 0 0-2-2H2" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" fill="none"/>
        </svg>
    ),
    Eyedropper: (props) => (
        <svg {...defaultProps} {...props}>
             <path d="M14.5 4.5l5 5l-10 10h-5v-5l10-10z" stroke="currentColor" strokeWidth="1.5" fill="none"/>
             <path d="M17.5 7.5l-3-3" stroke="currentColor" strokeWidth="1.5"/>
             <path d="M4.5 19.5l2-2" stroke="currentColor" strokeWidth="1.5"/>
        </svg>
    ),
    Brush: (props) => (
        <svg {...defaultProps} {...props}>
            <path d="M17 3a2.828 2.828 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5L17 3z" stroke="currentColor" strokeWidth="1.5" fill="none"/>
        </svg>
    ),
    Eraser: (props) => (
        <svg {...defaultProps} {...props}>
             <path d="M19 19H5V9l7-7 7 7v10z" stroke="currentColor" strokeWidth="1.5" fill="none" />
             <line x1="12" y1="2" x2="5" y2="9" stroke="currentColor" strokeWidth="1.5" />
        </svg>
    ),
    Text: (props) => (
        <svg {...defaultProps} {...props}>
            <text x="12" y="18" textAnchor="middle" fontSize="18" fontFamily="serif" fill="currentColor">T</text>
        </svg>
    ),
    ShapeRect: (props) => (
        <svg {...defaultProps} {...props}>
            <rect x="3" y="5" width="18" height="14" rx="2" stroke="currentColor" strokeWidth="1.5" fill="none"/>
        </svg>
    ),
    Hand: (props) => (
       <svg {...defaultProps} {...props}>
           <path d="M17 11V6a2 2 0 0 0-4 0v3h-1V5a2 2 0 0 0-4 0v4h-1V7a2 2 0 0 0-4 0v8a5 5 0 0 0 5 5h5a5 5 0 0 0 5-5v-4z" stroke="currentColor" strokeWidth="1.5" fill="none"/>
       </svg>
    ),
    Zoom: (props) => (
        <svg {...defaultProps} {...props}>
            <circle cx="10" cy="10" r="7" stroke="currentColor" strokeWidth="1.5" fill="none"/>
            <line x1="15" y1="15" x2="21" y2="21" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
            <line x1="10" y1="7" x2="10" y2="13" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
            <line x1="7" y1="10" x2="13" y2="10" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
        </svg>
    ),
    ArrowRight: (props) => (
        <svg width="10" height="10" viewBox="0 0 10 10" {...props}>
            <path d="M3 2L7 5L3 8" fill="currentColor" />
        </svg>
    ),
    Star: (props) => (
        <svg {...defaultProps} {...props}>
            <path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z" 
                  stroke="currentColor" strokeWidth="1.5" fill="none" strokeLinejoin="round"/>
        </svg>
    ),
    Polygon: (props) => (
        <svg {...defaultProps} {...props}>
            <path d="M12 3l5.5 3.5v7L12 17l-5.5-3.5v-7L12 3z" 
                  stroke="currentColor" strokeWidth="1.5" fill="none" strokeLinejoin="round"/>
        </svg>
    ),
    Circle: (props) => (
        <svg {...defaultProps} {...props}>
            <circle cx="12" cy="12" r="8" stroke="currentColor" strokeWidth="1.5" fill="none"/>
        </svg>
    ),
    Pen: (props) => (
        <svg {...defaultProps} {...props}>
             <path d="M12 19l7-7 3 3-7 7-3-3z" fill="currentColor" opacity="0.2"/>
             <path d="M18 13l-1.5-7.5L2 2l3.5 14.5L13 18l5-5z" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" fill="none"/>
             <path d="M2 2l7.586 7.586" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
             <circle cx="11" cy="11" r="2" stroke="currentColor" strokeWidth="1.5" fill="none" />
        </svg>
    ),
    ArrowTool: (props) => (
        <svg {...defaultProps} {...props}>
             <line x1="5" y1="19" x2="19" y2="5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
             <path d="M15 5h4v4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
        </svg>
    ),
    Swap: (props) => (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...props}>
             <path d="M7 10h14l-4-4"/>
             <path d="M17 14H3l4 4"/>
        </svg>
    )
};
