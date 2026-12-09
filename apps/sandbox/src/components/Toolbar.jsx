import { useEffect, useRef } from "react";
import { CubeIcon, MoonIcon, MoreIcon, RefreshIcon, SunIcon } from "./Icons";

const WIDTH_PRESETS = [
  { width: 240, label: "XS", title: "Extra small (240px), a narrow dashboard column" },
  { width: 360, label: "S", title: "Small (360px)" },
  { width: 480, label: "M", title: "Medium (480px)" },
  { width: 720, label: "L", title: "Large (720px)" },
];

/**
 * Preview controls. On a desktop they sit in the bar; on a phone or tablet (`compact`) they
 * fold into an overflow panel behind the "More controls" button.
 */
export default function Toolbar({
  theme,
  onToggleTheme,
  language,
  onToggleLanguage,
  onReload,
  previewWidth,
  onSetPreviewWidth,
  widgetName,
  compact,
  panel,
  onTogglePanel,
  onClosePanel,
  showWidgetsToggle,
}) {
  const toolsOpen = panel === "tools";
  const toolbarRef = useRef(null);
  const toolsToggleRef = useRef(null);

  // Like any menu, the open overflow panel closes on a tap outside it and on Escape.
  useEffect(() => {
    if (!toolsOpen) return;
    const onPointerDown = (event) => {
      if (!toolbarRef.current?.contains(event.target)) onClosePanel();
    };
    const onKeyDown = (event) => {
      if (event.key !== "Escape") return;
      const hadFocus = toolbarRef.current?.contains(document.activeElement);
      onClosePanel();
      if (hadFocus) toolsToggleRef.current?.focus();
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [toolsOpen, onClosePanel]);

  return (
    <header className={`preview-toolbar ${compact ? "compact" : ""}`} ref={toolbarRef}>
      {showWidgetsToggle && (
        <button
          type="button"
          className="toolbar-btn widgets-toggle"
          aria-haspopup="dialog"
          aria-expanded={panel === "widgets"}
          aria-controls="widgets-sheet"
          onClick={() => onTogglePanel("widgets")}
        >
          <CubeIcon />
          <span>Widgets</span>
        </button>
      )}
      {!compact && (
        <div className="toolbar-left">
          <span className="status-pill">{theme.toUpperCase()}</span>
        </div>
      )}

      <div className="toolbar-title">{widgetName || "Select Widget"}</div>

      {compact && (
        <button
          type="button"
          ref={toolsToggleRef}
          className="toolbar-btn tools-toggle"
          aria-label="More controls"
          aria-expanded={toolsOpen}
          aria-controls="toolbar-tools"
          onClick={() => onTogglePanel("tools")}
        >
          <MoreIcon />
        </button>
      )}

      <div
        id="toolbar-tools"
        className={`toolbar-right ${compact ? "toolbar-menu" : ""}`}
        hidden={compact && !toolsOpen}
      >
        {/* biome-ignore lint/a11y/useSemanticElements: a fieldset would restyle the desktop bar */}
        <div className="width-switcher" role="group" aria-label="Preview width">
          {compact && <span className="tool-label">Width</span>}
          {WIDTH_PRESETS.map(({ width, label, title }) => (
            <button
              type="button"
              key={width}
              className={`toolbar-btn width-btn ${previewWidth === width ? "active" : ""}`}
              aria-pressed={previewWidth === width}
              onClick={() => onSetPreviewWidth(width)}
              title={title}
            >
              {label}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={onToggleLanguage}
          title="Switch language (English / Dutch)"
          className="toolbar-btn"
        >
          {compact && <span className="tool-label">Language</span>}
          {language.toUpperCase()}
        </button>
        <button type="button" onClick={onToggleTheme} title="Toggle Theme" className="toolbar-btn">
          {compact && <span className="tool-label">Theme</span>}
          {theme === "dark" ? <MoonIcon /> : <SunIcon />}
        </button>
        <button type="button" onClick={onReload} title="Reload Widget" className="toolbar-btn">
          {compact && <span className="tool-label">Reload</span>}
          <RefreshIcon />
        </button>
      </div>
    </header>
  );
}
