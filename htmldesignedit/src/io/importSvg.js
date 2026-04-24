import { nanoid } from "nanoid";

export function importSvgString(svgString) {
  const parser = new DOMParser();
  const doc = parser.parseFromString(svgString, "image/svg+xml");
  const svg = doc.querySelector("svg");
  if (!svg) throw new Error("Invalid SVG");

  const nodes = [];

  // Helper to parse numbers safely
  const num = (v, fallback = 0) => {
    const n = parseFloat(v);
    return Number.isFinite(n) ? n : fallback;
  };

  // Helper to parse transforms
  const parseTransform = (transformStr) => {
    const result = { x: 0, y: 0, scaleX: 1, scaleY: 1, rotation: 0 };
    if (!transformStr) return result;

    const translateMatch = transformStr.match(/translate\(([^,)]+)[, ]?([^)]+)?\)/);
    if (translateMatch) {
      result.x = num(translateMatch[1]);
      result.y = num(translateMatch[2]);
    }

    const rotateMatch = transformStr.match(/rotate\(([^)]+)\)/);
    if (rotateMatch) {
      result.rotation = num(rotateMatch[1]);
    }

    const scaleMatch = transformStr.match(/scale\(([^,)]+)[, ]?([^)]+)?\)/);
    if (scaleMatch) {
      result.scaleX = num(scaleMatch[1], 1);
      result.scaleY = num(scaleMatch[2] || scaleMatch[1], 1);
    }

    return result;
  };

  // Recursive walker with transform stack
  const walk = (el, parentTransform = { x: 0, y: 0, scaleX: 1, scaleY: 1, rotation: 0 }, parentId = null) => {
    const tag = el.tagName?.toLowerCase();
    if (!tag || tag === 'defs' || tag === 'style' || tag === 'title' || tag === 'desc') return;

    // Parse attributes
    const getAttr = (name) => el.getAttribute(name);
    const styleStr = getAttr("style") || "";
    
    // Simple style parser
    const getStyle = (name) => {
      const styleMatch = styleStr.match(new RegExp(`${name}:\\s*([^;]+)`));
      return styleMatch ? styleMatch[1].trim() : null;
    };

    const fill = getAttr("fill") || getStyle("fill") || "#000000";
    const stroke = getAttr("stroke") || getStyle("stroke");
    const strokeWidth = num(getAttr("stroke-width") || getStyle("stroke-width"), 0);
    const opacity = num(getAttr("opacity") || getStyle("opacity"), 1);
    
    // Parse transform and combine with parent
    const localTransform = parseTransform(getAttr("transform"));
    const x = parentTransform.x + localTransform.x;
    const y = parentTransform.y + localTransform.y;
    // Rotation/Scale composition is complex, simplifying to local + offset
    // Ideally we use a matrix for full correctness, but this is a starter import
    
    const commonProps = {
      id: nanoid(),
      parentId, // Support grouping
      opacity,
      rotation: localTransform.rotation, // parent rotation not strictly cascaded here for simplicity
      scaleX: localTransform.scaleX,
      scaleY: localTransform.scaleY,
      visible: true
    };

    if (tag === "g") {
      const groupId = commonProps.id;
      nodes.push({
        ...commonProps,
        type: "group",
        name: getAttr("id") || "Group",
        x,
        y,
        // Group properties
      });
      
      Array.from(el.children || []).forEach(child => walk(child, {
         x, y, scaleX: 1, scaleY: 1, rotation: 0
      }, groupId));
      return;
    }

    if (tag === "path") {
      const d = getAttr("d");
      if (d) {
        nodes.push({
          ...commonProps,
          type: "path",
          name: "Path",
          x, 
          y,
          pathData: d,
          fill: fill === "none" ? null : fill,
          stroke: stroke === "none" ? null : stroke,
          strokeWidth,
        });
      }
    }

    if (tag === "rect") {
      nodes.push({
        ...commonProps,
        type: "rect",
        name: "Rect",
        x: x + num(getAttr("x")),
        y: y + num(getAttr("y")),
        w: num(getAttr("width")),
        h: num(getAttr("height")),
        fill: fill === "none" ? null : fill,
        stroke: stroke === "none" ? null : stroke,
        strokeWidth,
      });
    }

    if (tag === "circle") {
      nodes.push({
        ...commonProps,
        type: "circle",
        name: "Circle",
        x: x + num(getAttr("cx")),
        y: y + num(getAttr("cy")),
        radius: num(getAttr("r")),
        fill: fill === "none" ? null : fill,
        stroke: stroke === "none" ? null : stroke,
        strokeWidth,
      });
    }

    if (tag === "ellipse") {
      nodes.push({
        ...commonProps,
        type: "ellipse", // Needs CanvasStage support!
        name: "Ellipse",
        x: x + num(getAttr("cx")),
        y: y + num(getAttr("cy")),
        radiusX: num(getAttr("rx")),
        radiusY: num(getAttr("ry")),
        fill: fill === "none" ? null : fill,
        stroke: stroke === "none" ? null : stroke,
        strokeWidth,
      });
    }
    
    if (tag === "line") {
        nodes.push({
            ...commonProps,
            type: "line",
            name: "Line",
            x, y, // Line points are usually relative or absolute. Konva Lines use points array.
            // Simplified: we treat x,y as 0,0 offset for the points
            points: [
                num(getAttr("x1")) - (getAttr("x")||0), // Remove if x is applied
                num(getAttr("y1")) - (getAttr("y")||0),
                num(getAttr("x2")) - (getAttr("x")||0),
                num(getAttr("y2")) - (getAttr("y")||0)
            ],
            stroke: stroke || "#000",
            strokeWidth: strokeWidth || 1
        });
    }
    
    if (tag === "polygon" || tag === "polyline") {
        const pointsStr = getAttr("points");
        if (pointsStr) {
            const points = pointsStr.trim().split(/[\s,]+/).map(v => parseFloat(v));
             nodes.push({
                ...commonProps,
                type: "line", // Konva Line can be closed for polygon
                name: tag === "polygon" ? "Polygon" : "Polyline",
                x, y,
                points: points,
                closed: tag === "polygon",
                fill: fill === "none" ? null : fill,
                stroke: stroke === "none" ? null : stroke,
                strokeWidth,
            });
        }
    }
    
    // Text is complex due to tspan, anchor, fonts. Simplified here.
    if (tag === "text") {
         nodes.push({
            ...commonProps,
            type: "text",
            name: "Text",
            text: el.textContent,
            x: x + num(getAttr("x")),
            y: y + num(getAttr("y")),
            fontSize: num(getAttr("font-size") || getStyle("font-size"), 16),
            fontFamily: getAttr("font-family") || getStyle("font-family") || "Inter",
            fill: fill === "none" ? "#000" : fill,
        });
    }

    // Children of 'g' are handled above, but if we have nested structures not in 'g' (rare in SVG valid spec but possible)
    // we don't recurse generic tags.
  };

  walk(svg);
  return nodes;
}
