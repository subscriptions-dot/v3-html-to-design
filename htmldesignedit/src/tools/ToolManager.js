// Tool Manager - Central tool handling system
// Manages all tool instances and mouse event routing

import MoveTool from './MoveTool';
import MagicWandTool from './MagicWandTool';
import QuickSelectionTool from './QuickSelectionTool';
import PolygonSelectionTool from './PolygonSelectionTool';
import CloneStampTool from './CloneStampTool';
import HealingBrushTool from './HealingBrushTool';
import PatchTool from './PatchTool';
import EnhancedBrushEngine from './EnhancedBrushEngine';
import GradientTool from './GradientTool';
import PaintBucketTool from './PaintBucketTool';
import SelectionModifications from './SelectionModifications';

/**
 * ToolManager - Centralized tool management
 * Handles tool initialization, mouse events, and tool switching
 */
export class ToolManager {
  constructor() {
    // Initialize all tools
    this.tools = {
      'select': new MoveTool(),
      'magic-wand': new MagicWandTool(),
      'quick-select': new QuickSelectionTool(),
      'polygon': new PolygonSelectionTool(),
      'clone-stamp': new CloneStampTool(),
      'healing-brush': new HealingBrushTool(),
      'patch': new PatchTool(),
      'brush': new EnhancedBrushEngine(),
      'gradient': new GradientTool(),
      'paint-bucket': new PaintBucketTool()
    };

    this.currentTool = 'select';
    this.selectionMask = null; // Current selection mask
  }

  /**
   * Set active tool
   */
  setTool(toolId) {
    // Reset previous tool
    if (this.tools[this.currentTool]?.reset) {
      this.tools[this.currentTool].reset();
    }

    this.currentTool = toolId;
  }

  /**
   * Get current tool instance
   */
  getTool() {
    return this.tools[this.currentTool];
  }

  /**
   * Handle mouse down event
   */
  handleMouseDown(e, canvasState) {
    const tool = this.getTool();
    if (!tool) return null;

    const { x, y, layers, selectedIds, shiftKey } = canvasState;

      // Route to appropriate tool handler
      switch (this.currentTool) {
        case 'select':
          return tool.handleMouseDown(x, y, layers, canvasState.allNodes || layers, selectedIds, 
            (layerId, multiSelect) => this.selectLayer(layerId, multiSelect, canvasState),
            shiftKey
          );

      case 'magic-wand':
      case 'quick-select': {
        // Get image data from canvas
        const imageData = this.getCanvasImageData(canvasState);
        this.selectionMask = tool.createSelection(imageData, x, y, {
          tolerance: tool.tolerance,
          contiguous: tool.contiguous,
          antiAlias: tool.antiAlias
        });
        return { selection: this.selectionMask };
      }

      case 'polygon':
        tool.addPoint(x, y);
        return { points: tool.points };

      case 'clone-stamp':
      case 'healing-brush':
        if (shiftKey || e.altKey) {
          // Alt+Click = Set source
          tool.setSource(x, y);
          return { sourceSet: true };
        }
        return { startPaint: true };

      case 'gradient':
        tool.setStart(x, y);
        return { gradientStart: { x, y } };

      case 'paint-bucket': {
        // const bucketImageData = this.getCanvasImageData(canvasState); // unused
        tool.fill(canvasState.ctx, x, y);
        return { filled: true };
      }

      case 'brush':
        tool.resetStroke();
        return { startPaint: true };

      default:
        return null;
    }
  }

  /**
   * Handle mouse move event
   */
  handleMouseMove(e, canvasState) {
    const tool = this.getTool();
    if (!tool) return null;

    const { x, y, layers, selectedLayers, isMouseDown } = canvasState;

    switch (this.currentTool) {
      case 'select':
        if (isMouseDown) {
          // Dragging - move layers
          return tool.handleMouseMove(x, y, selectedLayers,
            (layerId, updates) => this.updateLayer(layerId, updates, canvasState)
          );
        } else {
          // Hovering - show preview
          return tool.handleMouseHover(x, y, layers);
        }

      case 'clone-stamp':
      case 'healing-brush':
        if (isMouseDown && tool.sourceSet) {
          const sourceCtx = canvasState.sourceCtx || canvasState.ctx;
          tool.clone(canvasState.ctx, sourceCtx, x, y);
          return { painting: true };
        }
        break;

      case 'brush':
        if (isMouseDown) {
          const lastX = canvasState.lastX || x;
          const lastY = canvasState.lastY || y;
          tool.paintStroke(canvasState.ctx, lastX, lastY, x, y, canvasState.color, canvasState.pressure);
          return { painting: true, lastX: x, lastY: y };
        }
        break;

      case 'gradient':
        if (isMouseDown) {
          tool.setEnd(x, y);
          return { gradientEnd: { x, y } };
        }
        break;

      default:
        return null;
    }
  }

  /**
   * Handle mouse up event
   */
  handleMouseUp(e, canvasState) {
    const tool = this.getTool();
    if (!tool) return null;

    const { x, y } = canvasState;

    switch (this.currentTool) {
      case 'select':
        return tool.handleMouseUp();

      case 'polygon':
        // Check if should close polygon
        if (tool.isNearFirstPoint(x, y)) {
          tool.close();
          this.selectionMask = tool.createSelectionMask(canvasState.width, canvasState.height);
          return { selection: this.selectionMask, closed: true };
        }
        break;

      case 'gradient':
        if (tool.startX !== null && tool.endX !== null) {
          tool.apply(canvasState.ctx, canvasState.width, canvasState.height);
          return { gradientApplied: true };
        }
        break;

      case 'brush':
      case 'clone-stamp':
      case 'healing-brush':
        return { paintComplete: true };

      default:
        return null;
    }
  }

  /**
   * Handle keyboard events
   */
  handleKeyDown(e, canvasState) {
    const tool = this.getTool();

    switch (e.key) {
      case 'Enter':
        if (this.currentTool === 'polygon' && tool.points.length >= 3) {
          tool.close();
          this.selectionMask = tool.createSelectionMask(canvasState.width, canvasState.height);
          return { selection: this.selectionMask, closed: true };
        }
        break;

      case 'Escape':
        if (this.currentTool === 'polygon') {
          tool.cancel();
          return { cancelled: true };
        }
        break;

      case 'Backspace':
      case 'Delete':
        if (this.currentTool === 'polygon') {
          tool.removeLastPoint();
          return { pointRemoved: true };
        }
        break;

      default:
        break;
    }

    return null;
  }

  /**
   * Get selection mask
   */
  getSelectionMask() {
    return this.selectionMask;
  }

  /**
   * Clear selection
   */
  clearSelection() {
    this.selectionMask = null;
  }

  /**
   * Apply selection modification
   */
  modifySelection(operation, params, canvasState) {
    if (!this.selectionMask) return null;

    const { width, height } = canvasState;

    switch (operation) {
      case 'expand':
        SelectionModifications.expand(this.selectionMask, width, height, params.pixels);
        break;
      case 'contract':
        SelectionModifications.contract(this.selectionMask, width, height, params.pixels);
        break;
      case 'border':
        this.selectionMask = SelectionModifications.border(this.selectionMask, width, height, params.width);
        break;
      case 'feather':
        SelectionModifications.feather(this.selectionMask, width, height, params.radius);
        break;
      case 'smooth':
        SelectionModifications.smooth(this.selectionMask, width, height, params.iterations);
        break;
      case 'grow': {
        const imageData = this.getCanvasImageData(canvasState);
        this.selectionMask = SelectionModifications.grow(this.selectionMask, imageData, params.tolerance);
        break;
      }
      case 'similar': {
        const imgData = this.getCanvasImageData(canvasState);
        this.selectionMask = SelectionModifications.similar(this.selectionMask, imgData, params.tolerance);
        break;
      }
      case 'invert':
        this.selectionMask = SelectionModifications.invert(this.selectionMask);
        break;
      default:
        return null;
    }

    return { selection: this.selectionMask };
  }

  /**
   * Helper: Get canvas image data
   */
  getCanvasImageData(canvasState) {
    const { ctx, width, height } = canvasState;
    return ctx.getImageData(0, 0, width, height);
  }

  /**
   * Helper: Select layer (callback)
   */
  selectLayer(layerId, multiSelect, canvasState) {
    if (canvasState.onSelectLayer) {
      canvasState.onSelectLayer(layerId, multiSelect);
    }
  }

  /**
   * Helper: Update layer (callback)
   */
  updateLayer(layerId, updates, canvasState) {
    if (canvasState.onUpdateLayer) {
      canvasState.onUpdateLayer(layerId, updates);
    }
  }
}

export default ToolManager;
