import React, { useEffect, useMemo, useRef, useState } from "react";

export default function QuickActionsPalette({ open, actions = [], onClose }) {
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return actions;
    return actions.filter((item) => {
      const hay = `${item.label || ""} ${item.description || ""} ${(item.keywords || []).join(" ")}`.toLowerCase();
      return hay.includes(q);
    });
  }, [actions, query]);

  useEffect(() => {
    if (!open) return;
    setQuery("");
    setActiveIndex(0);
    const t = window.setTimeout(() => {
      inputRef.current?.focus();
      inputRef.current?.select();
    }, 0);
    return () => window.clearTimeout(t);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    setActiveIndex((prev) => {
      if (!filtered.length) return 0;
      return Math.max(0, Math.min(prev, filtered.length - 1));
    });
  }, [filtered, open]);

  useEffect(() => {
    if (!open) return undefined;
    const onKeyDown = (e) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
        return;
      }
      if (e.key === "ArrowDown") {
        e.preventDefault();
        setActiveIndex((prev) =>
          filtered.length ? (prev + 1) % filtered.length : 0,
        );
        return;
      }
      if (e.key === "ArrowUp") {
        e.preventDefault();
        setActiveIndex((prev) =>
          filtered.length ? (prev - 1 + filtered.length) % filtered.length : 0,
        );
        return;
      }
      if (e.key === "Enter") {
        e.preventDefault();
        const item = filtered[activeIndex];
        if (item?.run) {
          item.run();
          onClose();
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [activeIndex, filtered, onClose, open]);

  if (!open) return null;

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        background: "rgba(0,0,0,0.6)",
        zIndex: 12000,
        display: "flex",
        justifyContent: "center",
        alignItems: "flex-start",
        paddingTop: "9vh",
      }}
      onClick={onClose}
    >
      <div
        style={{
          width: "min(680px, calc(100vw - 28px))",
          maxHeight: "72vh",
          display: "flex",
          flexDirection: "column",
          border: "1px solid #454545",
          borderRadius: 8,
          overflow: "hidden",
          background: "#232323",
          boxShadow: "0 20px 40px rgba(0,0,0,0.55)",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ padding: 10, borderBottom: "1px solid #3d3d3d" }}>
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Quick actions... (try: select subject, export png, auto fix)"
            style={{
              width: "100%",
              background: "#121212",
              border: "1px solid #444",
              color: "#e8eaed",
              borderRadius: 6,
              padding: "10px 12px",
              fontSize: 13,
              outline: "none",
            }}
          />
        </div>
        <div style={{ overflowY: "auto", maxHeight: "calc(72vh - 98px)" }}>
          {filtered.length === 0 && (
            <div style={{ padding: "28px 18px", color: "#9aa0a6", fontSize: 12, textAlign: "center" }}>
              <div style={{ fontSize: 28, marginBottom: 8, opacity: 0.5 }}>
                <i className="ri-search-eye-line" />
              </div>
              <div style={{ fontSize: 13, fontWeight: 600, color: "#c9cdd4", marginBottom: 4 }}>
                No action matches "{query}"
              </div>
              <div style={{ fontSize: 11, opacity: 0.7 }}>
                Try: "export", "select", "crop", "new layer", or "flatten"
              </div>
            </div>
          )}
          {filtered.map((item, idx) => (
            <button
              key={item.id || `${item.label}-${idx}`}
              onClick={() => {
                item.run?.();
                onClose();
              }}
              style={{
                width: "100%",
                textAlign: "left",
                padding: "10px 12px",
                border: "none",
                borderBottom: "1px solid #2f2f2f",
                background: idx === activeIndex ? "#1a73e8" : "transparent",
                color: idx === activeIndex ? "#fff" : "#e8eaed",
                cursor: "pointer",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                gap: 10,
              }}
              onMouseEnter={() => setActiveIndex(idx)}
            >
              <span style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                <span style={{ fontSize: 13, fontWeight: 600 }}>{item.label}</span>
                {item.description && (
                  <span
                    style={{
                      fontSize: 11,
                      opacity: idx === activeIndex ? 0.92 : 0.75,
                    }}
                  >
                    {item.description}
                  </span>
                )}
              </span>
              {item.shortcut && (
                <span
                  style={{
                    fontSize: 10,
                    border: "1px solid rgba(255,255,255,0.35)",
                    borderRadius: 999,
                    padding: "3px 8px",
                    whiteSpace: "nowrap",
                  }}
                >
                  {item.shortcut}
                </span>
              )}
            </button>
          ))}
        </div>
        <div
          style={{
            padding: "8px 12px",
            borderTop: "1px solid #3d3d3d",
            color: "#9aa0a6",
            fontSize: 11,
          }}
        >
          ↑↓ navigate, Enter run, Esc close
        </div>
      </div>
    </div>
  );
}
