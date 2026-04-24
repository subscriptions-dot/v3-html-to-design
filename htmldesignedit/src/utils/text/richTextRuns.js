export const INLINE_STYLE_KEYS = new Set([
  'fill',
  'fontFamily',
  'fontSize',
  'fontWeight',
  'fontStyle',
  'textDecoration',
  'lineHeight',
  'letterSpacing',
]);

export const getNodeText = (node) => String(node?.text || '');

export const getRichRunsText = (runs) => (
  Array.isArray(runs)
    ? runs.map((run) => String(run?.text || '')).join('')
    : ''
);

export const getCommittedTextValue = (node) => {
  const nodeText = getNodeText(node);
  if (nodeText.length > 0) return nodeText;
  return getRichRunsText(node?.richRuns);
};

export const hasMeaningfulTextContent = (node) => (
  getCommittedTextValue(node).trim().length > 0
);

export const resolveTextFontStyle = (styleSource) => {
  const rawStyle = String(styleSource?.fontStyle || '');
  const numericWeight = Number(styleSource?.fontWeight || 0);
  const isBold = rawStyle.includes('bold') || numericWeight >= 700;
  const isItalic = rawStyle.includes('italic');
  const explicitWeight =
    numericWeight > 0 &&
    numericWeight !== 400 &&
    numericWeight !== 700 &&
    !rawStyle.includes(String(numericWeight))
      ? String(numericWeight)
      : '';
  if (isItalic && explicitWeight) return `italic ${explicitWeight}`;
  if (explicitWeight) return explicitWeight;
  if (isBold && isItalic) return 'bold italic';
  if (isBold) return 'bold';
  if (isItalic) return 'italic';
  return 'normal';
};

export const getBaseTextStyle = (node) => {
  const resolvedFontStyle = resolveTextFontStyle(node);
  return {
    fill: node?.fill || '#000000',
    fontFamily: node?.fontFamily || 'Inter',
    fontSize: Number(node?.fontSize || 24),
    fontWeight: resolvedFontStyle.includes('bold')
      ? 700
      : Number(node?.fontWeight || 400),
    fontStyle: resolvedFontStyle.includes('italic') ? 'italic' : 'normal',
    textDecoration: node?.textDecoration || '',
    lineHeight: Number(node?.lineHeight || 1.2),
    letterSpacing: Number(node?.letterSpacing || 0),
  };
};

export const sameRunStyle = (a, b) => (
  a.fill === b.fill &&
  a.fontFamily === b.fontFamily &&
  Number(a.fontSize) === Number(b.fontSize) &&
  Number(a.fontWeight || 400) === Number(b.fontWeight || 400) &&
  resolveTextFontStyle(a) === resolveTextFontStyle(b) &&
  (a.textDecoration || '') === (b.textDecoration || '') &&
  Number(a.lineHeight || 1.2) === Number(b.lineHeight || 1.2) &&
  Number(a.letterSpacing || 0) === Number(b.letterSpacing || 0)
);

export const mergeAdjacentRuns = (runs) => {
  const merged = [];
  runs.forEach((run) => {
    const nextRun = {
      ...run,
      text: String(run?.text || ''),
      fontWeight: Number(run?.fontWeight || 400),
      fontSize: Number(run?.fontSize || 24),
      lineHeight: Number(run?.lineHeight || 1.2),
      letterSpacing: Number(run?.letterSpacing || 0),
      fontStyle: resolveTextFontStyle(run),
    };
    if (!nextRun.text.length) return;
    const previous = merged[merged.length - 1];
    if (previous && sameRunStyle(previous, nextRun)) {
      previous.text += nextRun.text;
      return;
    }
    merged.push(nextRun);
  });
  return merged;
};

export const normalizeRichRuns = (node) => {
  const text = getCommittedTextValue(node);
  const base = getBaseTextStyle(node);
  if (!text.length) return [{ ...base, text: '' }];

  if (Array.isArray(node?.richRuns) && node.richRuns.length > 0) {
    const runs = mergeAdjacentRuns(
      node.richRuns.map((run) => ({
        ...base,
        ...run,
        text: String(run?.text || ''),
      })),
    );
    if (runs.map((run) => run.text).join('') === text) return runs;
  }

  return [{ ...base, text }];
};

export const buildRunsFromNode = (node) => normalizeRichRuns(node);

export const getSafeSelectionRange = (node, start, end) => {
  const text = getNodeText(node);
  const safeStart = Math.max(0, Math.min(Number(start ?? 0), text.length));
  const safeEnd = Math.max(safeStart, Math.min(Number(end ?? safeStart), text.length));
  return { start: safeStart, end: safeEnd };
};

export const getStoredSelectionRange = (node) => (
  getSafeSelectionRange(node, node?._editingSelectionStart, node?._editingSelectionEnd)
);

export const getEditingTypingStyle = (node) => ({
  ...getBaseTextStyle(node),
  ...(node?._editingTypingStyle || {}),
});

export const applyInlineStyleToRange = (node, start, end, patch) => {
  const text = getNodeText(node);
  const safeStart = Math.max(0, Math.min(Number(start || 0), text.length));
  const safeEnd = Math.max(safeStart, Math.min(Number(end || 0), text.length));
  if (safeStart === safeEnd) return null;

  const runs = buildRunsFromNode(node);
  let offset = 0;
  const nextRuns = [];

  runs.forEach((run) => {
    const runText = String(run?.text || '');
    const runStart = offset;
    const runEnd = offset + runText.length;
    offset = runEnd;

    if (safeEnd <= runStart || safeStart >= runEnd) {
      nextRuns.push(run);
      return;
    }

    const localStart = Math.max(0, safeStart - runStart);
    const localEnd = Math.min(runText.length, safeEnd - runStart);
    const before = runText.slice(0, localStart);
    const selected = runText.slice(localStart, localEnd);
    const after = runText.slice(localEnd);

    if (before) nextRuns.push({ ...run, text: before });
    if (selected) nextRuns.push({ ...run, ...patch, text: selected });
    if (after) nextRuns.push({ ...run, text: after });
  });

  return mergeAdjacentRuns(nextRuns);
};

export const buildTextStyleUpdate = (node, patch, rangeOverride = null) => {
  if (!node) return null;
  const patchKeys = Object.keys(patch || {});
  const isInlinePatch = patchKeys.some((key) => INLINE_STYLE_KEYS.has(key));
  if (!isInlinePatch) return { ...patch };

  const range = rangeOverride
    ? getSafeSelectionRange(node, rangeOverride.start, rangeOverride.end)
    : getStoredSelectionRange(node);

  if (node._isEditing) {
    if (range.end > range.start) {
      const richRuns = applyInlineStyleToRange(node, range.start, range.end, patch);
      return richRuns
        ? {
            richRuns,
            _editingSelectionStart: range.start,
            _editingSelectionEnd: range.end,
          }
        : null;
    }

    return {
      _editingSelectionStart: range.start,
      _editingSelectionEnd: range.end,
      _editingTypingStyle: {
        ...getEditingTypingStyle(node),
        ...patch,
      },
    };
  }

  const nextPatch = { ...patch };
  if (Array.isArray(node.richRuns) && node.richRuns.length > 0) {
    nextPatch.richRuns = mergeAdjacentRuns(
      node.richRuns.map((run) => ({ ...run, ...patch })),
    );
  }
  return nextPatch;
};

export const replaceTextRange = (
  node,
  start,
  end,
  insertedText = '',
  insertStyle = null,
) => {
  const text = getNodeText(node);
  const range = getSafeSelectionRange(node, start, end);
  const runs = buildRunsFromNode(node);
  const typingStyle = {
    ...getEditingTypingStyle(node),
    ...(insertStyle || {}),
  };
  const insertedRuns = insertedText
    ? [{ ...typingStyle, text: String(insertedText) }]
    : [];

  const nextRuns = [];
  let offset = 0;
  let inserted = false;

  runs.forEach((run) => {
    const runText = String(run?.text || '');
    const runStart = offset;
    const runEnd = offset + runText.length;
    offset = runEnd;

    if (runEnd <= range.start) {
      nextRuns.push(run);
      return;
    }

    if (runStart >= range.end) {
      if (!inserted) {
        nextRuns.push(...insertedRuns);
        inserted = true;
      }
      nextRuns.push(run);
      return;
    }

    const before = runText.slice(0, Math.max(0, range.start - runStart));
    const after = runText.slice(Math.max(0, range.end - runStart));

    if (before) nextRuns.push({ ...run, text: before });
    if (!inserted) {
      nextRuns.push(...insertedRuns);
      inserted = true;
    }
    if (after) nextRuns.push({ ...run, text: after });
  });

  if (!inserted) {
    nextRuns.push(...insertedRuns);
  }

  const mergedRuns = mergeAdjacentRuns(nextRuns);
  const nextText = text.slice(0, range.start) + insertedText + text.slice(range.end);
  const caret = range.start + String(insertedText).length;

  return {
    text: nextText,
    richRuns: nextText.length ? mergedRuns : undefined,
    _editingSelectionStart: caret,
    _editingSelectionEnd: caret,
  };
};

export const richRunsToFabricStyles = (node) => {
  const styles = {};
  let line = 0;
  let char = 0;

  normalizeRichRuns(node).forEach((run) => {
    String(run.text || '').split('').forEach((ch) => {
      if (ch === '\n') {
        line += 1;
        char = 0;
        return;
      }
      if (!styles[line]) styles[line] = {};
      styles[line][char] = {
        fill: run.fill,
        fontFamily: run.fontFamily,
        fontSize: run.fontSize,
        fontWeight: run.fontWeight,
        fontStyle: resolveTextFontStyle(run),
        underline: run.textDecoration === 'underline',
        linethrough: run.textDecoration === 'line-through',
      };
      char += 1;
    });
  });

  return styles;
};
