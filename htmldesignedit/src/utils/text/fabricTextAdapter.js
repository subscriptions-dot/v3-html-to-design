import { normalizeRichRuns, richRunsToFabricStyles } from './richTextRuns';

export { normalizeRichRuns, richRunsToFabricStyles };

export const createFabricTextObject = (node = {}) => {
  const isParagraphText = (node.wrap || 'none') !== 'none';
  return {
    type: isParagraphText ? 'textbox' : 'i-text',
    text: String(node.text || ''),
    width: isParagraphText ? (node.width || node.w || undefined) : undefined,
    fontSize: node.fontSize || 16,
    fontFamily: node.fontFamily || 'Inter',
    fill: node.fill || '#000000',
    styles: richRunsToFabricStyles(node),
  };
};
