# HTML Design Editor

## Overview

This is a browser-based visual design editor built with React and Konva.js. It functions as a Figma/Photoshop-style canvas application for creating and editing graphic designs. The application supports importing HTML designs, PSD files, and SVG graphics, with export capabilities to PNG, PDF, and SVG formats. It's designed for creating social media posts and marketing graphics with precise layer-based editing.

## User Preferences

Preferred communication style: Simple, everyday language.

## System Architecture

### Frontend Framework
- **React 19** with Vite for fast development and HMR
- **Zustand** for lightweight global state management (editor store handles layers, selection, tools, theme)
- **Konva.js / react-konva** for hardware-accelerated 2D canvas rendering

### Core Components
- **CanvasStage** - Main Konva stage handling all drawing, selection, and transformation
- **EditorStore** - Centralized state for nodes/layers, page settings, tool selection, clipboard, grid/snap, rulers/guides
- **Tool System** - Modular tool architecture inspired by PhotoDemon, including:
  - Selection tools (Magic Wand, Quick Selection, Polygon Selection)
  - Painting tools (Enhanced Brush Engine, Clone Stamp, Healing Brush)
  - Utility tools (Eyedropper, Gradient, Paint Bucket, Move, Text)

### Design Patterns
- **Layer-based editing** - Each design element is a node with properties (position, size, rotation, opacity, visibility, lock state)
- **Tool Manager pattern** - Centralized tool handling with consistent mouse event routing
- **Non-destructive editing approach** - Based on PhotoDemon's architecture with layer masks and selection masks

### Import/Export Pipeline
- **HTML Import** - Parses HTML/CSS into editable canvas nodes using iframe rendering
- **PSD Import** - Uses ag-psd library to parse Photoshop files into layers
- **SVG Import** - Parses SVG elements into native canvas shapes
- **Exporters** - PNG/JPG via Konva, PDF via jsPDF, SVG generation for Illustrator compatibility

### Theming
- Dark/light mode support via CSS custom properties and data-theme attribute
- Theme state managed in Zustand store

## External Dependencies

### Canvas & Rendering
- **konva** (v10) - 2D canvas library for shapes, transformations, and interactions
- **react-konva** (v19) - React bindings for Konva
- **use-image** - React hook for loading images into Konva

### File Format Support
- **ag-psd** - Adobe Photoshop PSD file parser
- **jspdf** - PDF generation for exports
- **html-to-image** - Captures HTML elements as images for import pipeline

### Utilities
- **nanoid** - Unique ID generation for layers/nodes
- **zustand** - Lightweight state management

### External APIs
- **Iconify API** - Fetches RemixIcon SVGs for icon elements (no auth required)
- **RemixIcon CDN** - Icon font loaded via CDN for UI elements

### Development
- **Vite** - Build tool and dev server (configured for port 5000, host 0.0.0.0)
- **ESLint** - Code linting with React Hooks and React Refresh plugins