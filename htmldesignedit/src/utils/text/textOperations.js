/**
 * Text tool operations — Rasterize, Convert to Shape, Smart Quotes,
 * Change Case, Drop Cap helpers.
 */

/**
 * Rasterize a text layer node to an image data URL.
 * Returns a new "image" type node ready to replace the text layer.
 */
export function rasterizeTextNode(textNode, stage) {
  if (!stage) return null;
  const konvaText = stage.findOne(`#node-${textNode.id}`);
  if (!konvaText) return null;
  try {
    const dataUrl = konvaText.toDataURL({ pixelRatio: 2 });
    const rect = konvaText.getClientRect({ relativeTo: stage });
    return {
      id: `rast_${Date.now()}`,
      type: 'image',
      name: (textNode.name || 'Text') + ' (Rasterized)',
      src: dataUrl,
      imageSrc: dataUrl,
      x: rect.x,
      y: rect.y,
      w: rect.width,
      h: rect.height,
      visible: true,
      opacity: textNode.opacity ?? 1,
    };
  } catch {
    return null;
  }
}

/**
 * Convert text to an SVG path shape.
 * Uses canvas to outline each glyph, then traces the alpha channel.
 * Simpler approach: produce an image (raster) that looks like a shape — user can then vector-trace externally.
 * Real vector outline requires opentype.js. For now: rasterize + classify as "shape".
 */
export function convertTextToShape(textNode, stage) {
  const rast = rasterizeTextNode(textNode, stage);
  if (!rast) return null;
  return { ...rast, name: (textNode.name || 'Text') + ' (Shape)', isVectorizedText: true };
}

/**
 * Smart quotes auto-convert: convert straight quotes to curly typographic quotes.
 */
export function applySmartQuotes(text) {
  if (!text) return text;
  return text
    // opening double quote: start of string or after whitespace/open paren
    .replace(/(^|[\s([{])"/g, '$1\u201C')
    // closing double quote: everything else
    .replace(/"/g, '\u201D')
    // opening single quote
    .replace(/(^|[\s([{])'/g, '$1\u2018')

    // apostrophe / closing single
    .replace(/'/g, '\u2019');
}

/**
 * Change case helpers.
 */
export const changeCase = {
  upper: (s) => (s || '').toUpperCase(),
  lower: (s) => (s || '').toLowerCase(),
  title: (s) => (s || '').replace(/\w\S*/g, (t) => t.charAt(0).toUpperCase() + t.slice(1).toLowerCase()),
  sentence: (s) => {
    const lower = (s || '').toLowerCase();
    return lower.replace(/(^\s*\w|[.!?]\s+\w)/g, (m) => m.toUpperCase());
  },
};

/**
 * Apply a drop cap to the first character of text node.
 * Creates richRuns with the first letter being larger.
 */
export function applyDropCap(textNode, size = 3) {
  const text = textNode.text || '';
  if (text.length === 0) return textNode;
  const firstChar = text[0];
  const rest = text.slice(1);
  const baseFontSize = textNode.fontSize || 16;
  return {
    ...textNode,
    richRuns: [
      { text: firstChar, fontSize: Math.round(baseFontSize * size), fontWeight: 700 },
      { text: rest },
    ],
  };
}

/**
 * Preload a batch of Google Fonts on app start.
 */
export const POPULAR_FONTS = ['Inter', 'Roboto', 'Poppins', 'Montserrat', 'Open Sans'];

export async function preloadPopularFonts(WebFont) {
  if (!WebFont) return;
  try {
    WebFont.load({
      google: { families: POPULAR_FONTS.map(f => `${f}:400,700`) },
    });
  } catch {/* noop */}
}

/**
 * Glyph Panel — returns a collection of common Unicode characters/symbols users may want.
 */
export const GLYPH_CATEGORIES = [
  {
    name: 'Punctuation',
    chars: ['‘', '’', '“', '”', '‚', '„', '…', '–', '—', '•', '·', '‹', '›', '«', '»'],
  },
  {
    name: 'Currency',
    chars: ['$', '€', '£', '¥', '¢', '₹', '₽', '₩', '₿', '฿', '₱', '₨', '₦'],
  },
  {
    name: 'Math',
    chars: ['+', '−', '×', '÷', '=', '≠', '<', '>', '≤', '≥', '±', '∞', '√', '∑', '∏', '∫', 'π', '°', '%', '‰'],
  },
  {
    name: 'Arrows',
    chars: ['→', '←', '↑', '↓', '↔', '⇒', '⇐', '⇑', '⇓', '⇔', '⟵', '⟶', '↻', '↺', '⟲', '⟳'],
  },
  {
    name: 'Symbols',
    chars: ['©', '®', '™', '§', '¶', '†', '‡', '★', '☆', '✓', '✔', '✗', '✘', '♥', '♠', '♣', '♦', '☀', '☁', '☔', '❄', '✉', '☎'],
  },
  {
    name: 'Fractions',
    chars: ['½', '⅓', '⅔', '¼', '¾', '⅕', '⅖', '⅗', '⅘', '⅙', '⅚', '⅛', '⅜', '⅝', '⅞'],
  },
  {
    name: 'Numerals',
    chars: ['⁰', '¹', '²', '³', '⁴', '⁵', '⁶', '⁷', '⁸', '⁹', '₀', '₁', '₂', '₃', '₄', '₅', '₆', '₇', '₈', '₉'],
  },
];
