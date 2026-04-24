import Konva from 'konva';

// Helper function to apply filters to a node
export const applyFiltersToNode = (nodeFilters) => {
  if (!nodeFilters || Object.keys(nodeFilters).length === 0)
    return { filters: [], filterConfig: {} };

  const filters = [];
  const filterConfig = {};
  const addFilterOnce = (filterFn) => {
    if (!filters.includes(filterFn)) filters.push(filterFn);
  };

  if (nodeFilters.brightness !== undefined && nodeFilters.brightness !== 0) {
    addFilterOnce(Konva.Filters.Brighten);
    filterConfig.brightness = nodeFilters.brightness;
  }

  if (nodeFilters.contrast !== undefined && nodeFilters.contrast !== 0) {
    addFilterOnce(Konva.Filters.Contrast);
    filterConfig.contrast = nodeFilters.contrast;
  }

  if (nodeFilters.blur !== undefined && nodeFilters.blur > 0) {
    addFilterOnce(Konva.Filters.Blur);
    filterConfig.blurRadius = nodeFilters.blur;
  }

  const luminanceValue =
    nodeFilters.luminance !== undefined
      ? nodeFilters.luminance
      : nodeFilters.lightness;
  if (
    (nodeFilters.hue !== undefined && nodeFilters.hue !== 0) ||
    (nodeFilters.saturation !== undefined && nodeFilters.saturation !== 0) ||
    (luminanceValue !== undefined && luminanceValue !== 0)
  ) {
    addFilterOnce(Konva.Filters.HSL);
    if (nodeFilters.hue !== undefined) filterConfig.hue = nodeFilters.hue;
    if (nodeFilters.saturation !== undefined)
      filterConfig.saturation = nodeFilters.saturation;
    if (luminanceValue !== undefined) filterConfig.luminance = luminanceValue;
  }

  if (nodeFilters.noise !== undefined && nodeFilters.noise > 0) {
    addFilterOnce(Konva.Filters.Noise);
    filterConfig.noise = nodeFilters.noise;
  }

  if (nodeFilters.pixelate !== undefined && nodeFilters.pixelate > 1) {
    addFilterOnce(Konva.Filters.Pixelate);
    filterConfig.pixelSize = nodeFilters.pixelate;
  }

  if (nodeFilters.threshold !== undefined && nodeFilters.threshold > 0) {
    addFilterOnce(Konva.Filters.Threshold);
    filterConfig.threshold = nodeFilters.threshold / 255; // Konva 0-1
  }

  if (nodeFilters.levels !== undefined) {
    const levels = Math.max(2, Math.min(255, Math.round(Number(nodeFilters.levels))));
    // 255 is effectively neutral; lower values produce posterization.
    if (levels < 255) {
      addFilterOnce(Konva.Filters.Posterize);
      filterConfig.levels = levels;
    }
  }

  if (nodeFilters.vibrance !== undefined && nodeFilters.vibrance !== 0) {
    addFilterOnce(Konva.Filters.Enhance);
    filterConfig.enhance = Math.max(
      -1,
      Math.min(1, Number(nodeFilters.vibrance) / 100),
    );
  }

  return { filters, filterConfig };
};

// Helper function to apply layer effects to a node
export const applyLayerEffects = (layerEffects) => {
  if (!layerEffects) return {};

  const effectProps = {};

  // Drop Shadow
  if (layerEffects.dropShadow?.enabled) {
    const ds = layerEffects.dropShadow;
    effectProps.shadowColor = ds.color;
    effectProps.shadowBlur = ds.blur;
    effectProps.shadowOffsetX = ds.offsetX;
    effectProps.shadowOffsetY = ds.offsetY;
    effectProps.shadowOpacity = ds.opacity;
  }

  // Stroke
  if (layerEffects.stroke?.enabled) {
    const st = layerEffects.stroke;
    effectProps.stroke = st.color;
    effectProps.strokeWidth = st.width;
  }

  return effectProps;
};
