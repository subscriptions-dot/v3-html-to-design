import fs from 'node:fs';
import path from 'node:path';
import { describe, it, expect } from 'vitest';
import { __TEST_ONLY__ } from '../utils/htmlImport';

const {
  parseGradient,
  parseCssGradient,
  parseGradientAngle,
  parseShadowLayer,
  canVectorizePseudoStyle,
  isComplexShadowValue,
  extractDropShadowEffect,
  inferSemanticTextName,
  inferSemanticShapeName,
  reconstructImportedZOrder,
  buildStaticSignalProfile,
  resolveCornerRadius,
  classifyAccentColorKind,
  runImportSelfCheckAndHeal,
  groupImportedAccentLayers,
} = __TEST_ONLY__;

describe('HTML Import Semantic Naming', () => {
  it('maps headline-like elements to Headline', () => {
    const el = { tagName: 'DIV', className: 'hero headline', id: '' };
    const name = inferSemanticTextName({
      el,
      tag: 'DIV',
      text: 'Leadership is everywhere.',
      fontSize: 82,
      y: 300,
      page: { width: 1080, height: 1350 },
    });
    expect(name).toBe('Headline');
  });

  it('maps hashtag/footer elements to Footer Tag', () => {
    const el = { tagName: 'DIV', className: 'brand-tag', id: '' };
    const name = inferSemanticTextName({
      el,
      tag: 'DIV',
      text: '#CredyVsGoofy',
      fontSize: 18,
      y: 1260,
      page: { width: 1080, height: 1350 },
    });
    expect(name).toBe('Footer Tag');
  });

  it('maps accent/decor shapes to Accent Shape', () => {
    const el = { tagName: 'DIV', className: 'square solid-red highlight', id: '' };
    const name = inferSemanticShapeName({
      el,
      isCircle: false,
      hasBgColor: true,
      hasBorder: false,
      x: 200,
      y: 180,
      w: 20,
      h: 20,
      page: { width: 1080, height: 1350 },
    });
    expect(name).toBe('Accent Shape');
  });

  it('maps card/container backgrounds to Card Background', () => {
    const el = { tagName: 'DIV', className: 'content-card panel', id: '' };
    const name = inferSemanticShapeName({
      el,
      isCircle: false,
      hasBgColor: true,
      hasBorder: false,
      x: 140,
      y: 360,
      w: 800,
      h: 420,
      page: { width: 1080, height: 1350 },
    });
    expect(name).toBe('Card Background');
  });
});

describe('HTML Import Z-Order Reconstructor', () => {
  it('keeps page bg at bottom and text over blocks using metadata', () => {
    const sorted = reconstructImportedZOrder([
      { id: 'text', type: 'text', name: 'Headline', __importDomIndex: 20, __importLocalOrder: 2, __importZIndex: 2, __importStackDepth: 1 },
      { id: 'bg', type: 'rect', name: 'Page BG', __importDomIndex: -1, __importLocalOrder: 0, __importZIndex: 0, __importStackDepth: 0 },
      { id: 'card', type: 'rect', name: 'Card Background', __importDomIndex: 20, __importLocalOrder: 1, __importZIndex: 2, __importStackDepth: 1 },
      { id: 'accent', type: 'rect', name: 'Accent Shape', __importDomIndex: 10, __importLocalOrder: 0, __importZIndex: 1, __importStackDepth: 0 },
    ]);

    expect(sorted.map((n) => n.id)).toEqual(['bg', 'accent', 'card', 'text']);
  });
});

describe('HTML Import CSS Signal Parser', () => {
  it('detects multi-background gradients and pseudo elements', () => {
    const html = `
      <style>
        .a{background-image: linear-gradient(#f2f2f2 1px, transparent 1px), linear-gradient(90deg, #f2f2f2 1px, transparent 1px);}
        .a::before{content:'';box-shadow: 0 0 20px #000;}
      </style>
      <div class="a">Hello</div>
    `;
    const profile = buildStaticSignalProfile(html);
    expect(profile.cssSignals.multiBackgroundDecl).toBeGreaterThanOrEqual(1);
    expect(profile.cssSignals.pseudoBefore).toBeGreaterThanOrEqual(1);
    expect(profile.cssSignals.boxShadow).toBeGreaterThanOrEqual(1);
  });

  it('parses linear gradient direction into importer gradient model', () => {
    const grad = parseGradient('linear-gradient(to bottom, #fff 0%, #000 100%)', 1080, 1350);
    expect(grad).toBeTruthy();
    expect(grad.fillLinearGradientColorStops).toHaveLength(4);
  });

  it('parses diagonal gradient angles and keyword directions', () => {
    const angle = parseGradientAngle('to bottom right');
    expect(angle).toBe(135);

    const grad = parseGradient('linear-gradient(45deg, #fff 0%, #000 100%)', 100, 100);
    expect(grad).toBeTruthy();
    expect(grad.fillLinearGradientEndPoint.x).toBeGreaterThan(grad.fillLinearGradientStartPoint.x);
    expect(grad.fillLinearGradientEndPoint.y).toBeLessThan(grad.fillLinearGradientStartPoint.y);
  });

  it('parses radial gradients via unified gradient dispatcher', () => {
    const radial = parseCssGradient(
      'radial-gradient(circle at 20% 30%, rgba(255,0,0,0.6) 0%, #000 100%)',
      400,
      500,
    );
    expect(radial).toBeTruthy();
    expect(radial.fillPriority).toBe('radial-gradient');
    expect(radial.fillRadialGradientEndRadius).toBeGreaterThan(0);
    expect(radial.fillRadialGradientColorStops.length).toBeGreaterThanOrEqual(4);
  });

  it('parses simple shadows and marks complex shadow styles', () => {
    const parsed = parseShadowLayer('4px 6px 12px rgba(0, 0, 0, 0.25)');
    expect(parsed).toBeTruthy();
    expect(parsed.offsetX).toBe(4);
    expect(parsed.offsetY).toBe(6);
    expect(parsed.blur).toBe(12);

    expect(isComplexShadowValue('4px 6px 12px rgba(0, 0, 0, 0.25)')).toBe(false);
    expect(isComplexShadowValue('inset 0 0 10px #000')).toBe(true);
    expect(isComplexShadowValue('0 0 8px #000, 0 0 2px #fff')).toBe(true);

    const effect = extractDropShadowEffect('4px 6px 12px rgba(0, 0, 0, 0.25)');
    expect(effect?.dropShadow?.enabled).toBe(true);
    expect(effect?.dropShadow?.blur).toBe(12);
  });

  it('treats literal pseudo content as non-vectorizable to avoid text loss', () => {
    const pseudoStyle = {
      content: '"•"',
      backgroundImage: 'none',
      backgroundColor: 'transparent',
      boxShadow: 'none',
      filter: 'none',
      backdropFilter: 'none',
      mixBlendMode: 'normal',
      clipPath: 'none',
      maskImage: 'none',
      webkitMaskImage: 'none',
    };
    expect(canVectorizePseudoStyle(pseudoStyle)).toBe(false);
  });

  it('maps 50% border-radius to true circle radius', () => {
    expect(resolveCornerRadius('50%', 20, 20, 1)).toBe(10);
    expect(resolveCornerRadius('50%', 30, 30, 1)).toBe(15);
  });
});

describe('Import Self-Healing', () => {
  it('classifies accent colors into robust buckets', () => {
    expect(classifyAccentColorKind('#df3232')).toBe('red');
    expect(classifyAccentColorKind('#c7c7c7')).toBe('gray');
    expect(classifyAccentColorKind('#f0f0f0')).toBe('light-gray');
    expect(classifyAccentColorKind('#1f1f1f')).toBe('dark');
  });

  it('adds missing accent and repairs missing bold style', () => {
    const nodes = [
      { id: 'bg', type: 'rect', name: 'Page BG', x: 0, y: 0, w: 1080, h: 1350, fill: '#f2f2f2' },
      { id: 'txt', type: 'text', name: 'Headline', text: 'Leadership is everywhere.', x: 160, y: 500, fontSize: 96, fontStyle: '' },
    ];

    const expected = {
      accents: [{ x: 120, y: 100, w: 16, h: 16, color: '#d73333', colorKind: 'red', isLine: false, isOutline: false }],
      textBold: [{ norm: 'leadership is everywhere', y: 500, fontSize: 96 }],
    };

    const healed = runImportSelfCheckAndHeal(nodes, expected);
    const accentCount = healed.nodes.filter((n) => n.type === 'rect' && n.name === 'Accent Shape').length;
    const headline = healed.nodes.find((n) => n.id === 'txt');

    expect(accentCount).toBe(1);
    expect(headline.fontStyle).toMatch(/bold/i);
  });
});

describe('Layer Grouping For Accents', () => {
  it('groups many accent shapes into one Accent Pattern group', () => {
    const base = Array.from({ length: 9 }).map((_, i) => ({
      id: `a${i}`,
      type: 'rect',
      name: 'Accent Shape',
      x: 50 + i * 10,
      y: 80 + i * 6,
      w: 8,
      h: 8,
      fill: '#bdbdbd',
      visible: true,
    }));
    const nodes = [{ id: 'bg', type: 'rect', name: 'Page BG', x: 0, y: 0, w: 1080, h: 1350 }, ...base];
    const grouped = groupImportedAccentLayers(nodes, { minCount: 8, groupName: 'Accent Pattern' });

    expect(grouped.grouped).toBe(true);
    const group = grouped.nodes.find((n) => n.type === 'group' && n.name === 'Accent Pattern');
    expect(group).toBeTruthy();
    expect(group.children).toHaveLength(9);
    const children = grouped.nodes.filter((n) => n.parentId === group.id);
    expect(children).toHaveLength(9);
  });

  it('groups only contiguous accent cluster to preserve z-order', () => {
    const topCluster = Array.from({ length: 8 }).map((_, i) => ({
      id: `t${i}`,
      type: 'rect',
      name: 'Accent Shape',
      x: 30 + i * 12,
      y: 60 + i * 8,
      w: 8,
      h: 8,
      fill: '#bdbdbd',
      visible: true,
    }));
    const nodes = [
      { id: 'bg', type: 'rect', name: 'Page BG', x: 0, y: 0, w: 1080, h: 1350 },
      ...topCluster,
      { id: 'headline', type: 'text', name: 'Headline', text: 'Leadership', x: 200, y: 500, fontSize: 96 },
      { id: 'underline', type: 'rect', name: 'Accent Shape', x: 380, y: 980, w: 120, h: 3, fill: '#d73333', visible: true },
    ];
    const grouped = groupImportedAccentLayers(nodes, { minCount: 8, groupName: 'Accent Pattern' });

    expect(grouped.grouped).toBe(true);
    expect(grouped.count).toBe(8);
    const group = grouped.nodes.find((n) => n.type === 'group' && n.name === 'Accent Pattern');
    expect(group.children).toHaveLength(8);
    const underline = grouped.nodes.find((n) => n.id === 'underline');
    expect(underline.parentId).toBeUndefined();
  });
});

describe('Real HTML Regression Profiles (12 samples)', () => {
  const sampleDir = '/Volumes/Extenal-HDD/download folder/28 aug 2025';
  const hasDir = fs.existsSync(sampleDir);
  const sampleFiles = hasDir
    ? fs
        .readdirSync(sampleDir)
        .filter((f) => f.toLowerCase().endsWith('.html'))
        .slice(0, 12)
    : [];

  if (!hasDir || sampleFiles.length === 0) {
    it('skips real-sample regression when sample directory is unavailable', () => {
      expect(true).toBe(true);
    });
    return;
  }

  it.each(sampleFiles)('captures stable import signal snapshot for %s', (fileName) => {
    const abs = path.join(sampleDir, fileName);
    const html = fs.readFileSync(abs, 'utf-8');
    const profile = buildStaticSignalProfile(html);
    expect(profile).toMatchSnapshot();
  });
});
