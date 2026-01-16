export function importSvgString(svgString) {
  const parser = new DOMParser();
  const doc = parser.parseFromString(svgString, "image/svg+xml");
  const svg = doc.querySelector("svg");
  if (!svg) throw new Error("Invalid SVG");

  const nodes = [];
  const num = (v, fallback = 0) => {
    const n = parseFloat(v);
    return Number.isFinite(n) ? n : fallback;
  };

  const walk = (el) => {
    const tag = el.tagName?.toLowerCase();
    if (!tag) return;

    if (tag === "text") {
      nodes.push({
        type: "text",
        name: "SVG Text",
        text: el.textContent || "Text",
        x: num(el.getAttribute("x")),
        y: num(el.getAttribute("y")),
        fontSize: num(el.getAttribute("font-size"), 24),
        fontFamily: el.getAttribute("font-family") || "Inter",
        fill: el.getAttribute("fill") || "#111827",
      });
    }

    if (tag === "rect") {
      nodes.push({
        type: "rect",
        name: "SVG Rect",
        x: num(el.getAttribute("x")),
        y: num(el.getAttribute("y")),
        w: num(el.getAttribute("width"), 200),
        h: num(el.getAttribute("height"), 120),
        fill: el.getAttribute("fill") || "#111827",
        stroke: el.getAttribute("stroke") || "transparent",
        strokeWidth: num(el.getAttribute("stroke-width"), 0),
      });
    }

    if (tag === "circle") {
      nodes.push({
        type: "circle",
        name: "SVG Circle",
        x: num(el.getAttribute("cx")),
        y: num(el.getAttribute("cy")),
        radius: num(el.getAttribute("r"), 60),
        fill: el.getAttribute("fill") || "#111827",
        stroke: el.getAttribute("stroke") || "transparent",
        strokeWidth: num(el.getAttribute("stroke-width"), 0),
      });
    }

    if (tag === "line") {
      nodes.push({
        type: "line",
        name: "SVG Line",
        x: num(el.getAttribute("x1")),
        y: num(el.getAttribute("y1")),
        x2: num(el.getAttribute("x2")),
        y2: num(el.getAttribute("y2")),
        stroke: el.getAttribute("stroke") || "#111827",
        strokeWidth: num(el.getAttribute("stroke-width"), 2),
      });
    }
    
    // Path support (Basic)
    if (tag === "path") {
         // Konva Path not yet fully supported in this starter store (needs 'data' prop)
         // Skipping for now or TODO
    }

    Array.from(el.children || []).forEach(walk);
  };

  walk(svg);
  return nodes;
}
