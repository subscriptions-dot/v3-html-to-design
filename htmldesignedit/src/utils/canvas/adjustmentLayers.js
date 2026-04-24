/**
 * Adjustment Layers — non-destructive image edits.
 *
 * An adjustment layer is a special node with:
 *   { type: 'adjustment', adjustmentType: 'brightness' | 'contrast' | 'hue-saturation' | 'levels' | 'curves' | 'color-balance' | 'invert' | 'grayscale' | 'threshold', params: {...} }
 *
 * Adjustment layers affect siblings BELOW them in the stacking order (within the same parent group),
 * similar to Photoshop. For now we support a "default set" that can be applied to the immediately-
 * underlying image layer as Konva filters. Later this can be extended to compose multiple layers.
 */

export const ADJUSTMENT_TYPES = [
  {
    id: 'brightness',
    label: 'Brightness/Contrast',
    icon: 'ri-sun-line',
    defaults: { brightness: 0, contrast: 0 },
  },
  {
    id: 'hue-saturation',
    label: 'Hue / Saturation',
    icon: 'ri-drop-line',
    defaults: { hue: 0, saturation: 0, lightness: 0 },
  },
  {
    id: 'levels',
    label: 'Levels',
    icon: 'ri-bar-chart-horizontal-line',
    defaults: { blackPoint: 0, whitePoint: 255, gamma: 1 },
  },
  {
    id: 'curves',
    label: 'Curves',
    icon: 'ri-line-chart-line',
    defaults: { gamma: 1 },
  },
  {
    id: 'color-balance',
    label: 'Color Balance',
    icon: 'ri-contrast-drop-line',
    defaults: { cyanRed: 0, magentaGreen: 0, yellowBlue: 0 },
  },
  {
    id: 'invert',
    label: 'Invert',
    icon: 'ri-contrast-2-line',
    defaults: {},
  },
  {
    id: 'grayscale',
    label: 'Grayscale',
    icon: 'ri-palette-line',
    defaults: {},
  },
  {
    id: 'threshold',
    label: 'Threshold',
    icon: 'ri-contrast-line',
    defaults: { level: 128 },
  },
];

export function getAdjustmentDefinition(id) {
  return ADJUSTMENT_TYPES.find((a) => a.id === id) || ADJUSTMENT_TYPES[0];
}

/**
 * Convert an adjustment layer's params to a Konva-compatible filter descriptor
 * that can be merged into a child's `filters` array.
 */
export function adjustmentToFilterPatch(adjustment) {
  if (!adjustment) return null;
  const { adjustmentType, params = {} } = adjustment;
  switch (adjustmentType) {
    case 'brightness':
      return { brightness: (params.brightness || 0) / 100, contrast: (params.contrast || 0) };
    case 'hue-saturation':
      return { hue: params.hue || 0, saturation: (params.saturation || 0) / 100, value: (params.lightness || 0) / 100 };
    case 'invert':
      return { invert: true };
    case 'grayscale':
      return { grayscale: true };
    case 'threshold':
      return { threshold: (params.level || 128) / 255 };
    case 'levels':
      return { blackPoint: params.blackPoint, whitePoint: params.whitePoint, gamma: params.gamma };
    case 'color-balance':
      return {
        red: (params.cyanRed || 0) / 100,
        green: (params.magentaGreen || 0) / 100,
        blue: (params.yellowBlue || 0) / 100,
      };
    default:
      return null;
  }
}
