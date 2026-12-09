import { CubeIcon, SettingsIcon } from "./Icons";

/** The phone's thumb bar: opens the widget list sheet and the settings panel. */
export default function BottomBar({ panel, onToggle, onCloseSettings, settingsToggleRef }) {
  return (
    <nav className="bottom-bar" aria-label="Editor panels">
      <button
        type="button"
        className={`bottom-bar-btn ${panel === "widgets" ? "active" : ""}`}
        aria-haspopup="dialog"
        aria-expanded={panel === "widgets"}
        aria-controls="widgets-sheet"
        onClick={() => onToggle("widgets")}
      >
        <CubeIcon />
        <span>Widgets</span>
      </button>
      <button
        type="button"
        ref={settingsToggleRef}
        className={`bottom-bar-btn ${panel === "settings" ? "active" : ""}`}
        aria-expanded={panel === "settings"}
        aria-controls="settings-panel"
        onClick={() => onToggle("settings")}
        onKeyDown={(event) => {
          if (event.key === "Escape" && panel === "settings") onCloseSettings();
        }}
      >
        <SettingsIcon />
        <span>Settings</span>
      </button>
    </nav>
  );
}
