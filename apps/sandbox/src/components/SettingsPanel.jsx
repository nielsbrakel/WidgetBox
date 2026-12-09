import { useEffect, useRef } from "react";
import { SCENARIOS } from "../lib/scenarios";
import { BugIcon, CloseIcon, SettingsIcon } from "./Icons";

/**
 * The widget's settings. A column on tablet and desktop; on a phone a panel docked above the
 * bottom bar (`onClose` given) that leaves the preview in view while a setting changes. Opening
 * the docked panel moves focus to its heading, so the next Tab reaches its first control.
 * A `compact` (phone or tablet) panel is too narrow for a long hint as a placeholder, so a text
 * setting's hint shows in full under the field instead.
 */
export default function SettingsPanel({
  selectedWidget,
  settingsValues,
  onUpdateSetting,
  activeScenario,
  onSetScenario,
  onReload,
  hidden,
  onClose,
  compact,
}) {
  const hasScenarios = selectedWidget && SCENARIOS[selectedWidget.id];
  const headingRef = useRef(null);
  const docked = Boolean(onClose);

  useEffect(() => {
    if (docked && !hidden) headingRef.current?.focus();
  }, [docked, hidden]);

  return (
    <section
      id="settings-panel"
      className="settings-panel"
      aria-labelledby="settings-panel-title"
      hidden={hidden}
      onKeyDown={onClose ? (event) => event.key === "Escape" && onClose() : undefined}
    >
      <div className="sidebar-header">
        <SettingsIcon />
        <h2 id="settings-panel-title" className="panel-title" ref={headingRef} tabIndex={-1}>
          Settings
        </h2>
        {onClose && (
          <button
            type="button"
            className="toolbar-btn panel-close"
            onClick={onClose}
            aria-label="Close settings"
          >
            <CloseIcon />
          </button>
        )}
      </div>

      <div className="settings-content">
        {/* Debug Scenarios */}
        {hasScenarios && (
          <div className="setting-group debug-section">
            <div className="debug-header">
              <BugIcon />
              <span>Debug Scenarios</span>
            </div>

            <div className="setting-row">
              <select
                value={activeScenario}
                onChange={(e) => {
                  onSetScenario(e.target.value);
                  setTimeout(onReload, 100);
                }}
              >
                {(() => {
                  const scenarios = SCENARIOS[selectedWidget.id];
                  const entries = Object.entries(scenarios);
                  const hasGroups = entries.some(([, def]) => def.group);
                  if (!hasGroups) {
                    return entries.map(([key, def]) => (
                      <option key={key} value={key}>
                        {def.label}
                      </option>
                    ));
                  }
                  const groups = {};
                  const ungrouped = [];
                  entries.forEach(([key, def]) => {
                    if (def.group) {
                      if (!groups[def.group]) groups[def.group] = [];
                      groups[def.group].push([key, def]);
                    } else {
                      ungrouped.push([key, def]);
                    }
                  });
                  return (
                    <>
                      {ungrouped.map(([key, def]) => (
                        <option key={key} value={key}>
                          {def.label}
                        </option>
                      ))}
                      {Object.entries(groups).map(([group, items]) => (
                        <optgroup key={group} label={group}>
                          {items.map(([key, def]) => (
                            <option key={key} value={key}>
                              {def.label}
                            </option>
                          ))}
                        </optgroup>
                      ))}
                    </>
                  );
                })()}
              </select>
            </div>

            {SCENARIOS[selectedWidget.id][activeScenario]?.type === "real" && (
              <div className="setting-hint warning">
                Warning: Fetching real data may fail due to browser CORS restrictions.
              </div>
            )}
          </div>
        )}

        {/* Widget Settings */}
        {selectedWidget?.settings.length > 0 ? (
          selectedWidget.settings.map((setting) => (
            <div key={setting.id} className="setting-group">
              {setting.type === "checkbox" ? (
                <label className="checkbox-row">
                  <span className="setting-label">{setting.label?.en || setting.id}</span>
                  <input
                    id={`setting-${setting.id}`}
                    type="checkbox"
                    checked={!!settingsValues[setting.id]}
                    onChange={(e) => onUpdateSetting(setting.id, e.target.checked)}
                  />
                </label>
              ) : (
                <>
                  <label className="setting-label" htmlFor={`setting-${setting.id}`}>
                    {setting.label?.en || setting.id}
                  </label>

                  {setting.type === "text" && (
                    <input
                      id={`setting-${setting.id}`}
                      type="text"
                      value={settingsValues[setting.id] || ""}
                      onChange={(e) => onUpdateSetting(setting.id, e.target.value)}
                      placeholder={compact ? undefined : setting.hint?.en}
                      aria-describedby={
                        compact && setting.hint?.en ? `setting-${setting.id}-hint` : undefined
                      }
                    />
                  )}
                  {setting.type === "number" && (
                    <input
                      id={`setting-${setting.id}`}
                      type="number"
                      value={settingsValues[setting.id] || ""}
                      onChange={(e) => onUpdateSetting(setting.id, Number(e.target.value))}
                      min={setting.min}
                      max={setting.max}
                      step={setting.step}
                    />
                  )}
                  {setting.type === "dropdown" && (
                    <select
                      id={`setting-${setting.id}`}
                      value={settingsValues[setting.id] || ""}
                      onChange={(e) => onUpdateSetting(setting.id, e.target.value)}
                    >
                      {setting.values?.map((opt) => (
                        <option key={opt.id} value={opt.id}>
                          {opt.label?.en || opt.id}
                        </option>
                      ))}
                    </select>
                  )}
                </>
              )}

              {/* Hint text */}
              {setting.hint?.en && (setting.type !== "text" || compact) && (
                <div id={`setting-${setting.id}-hint`} className="setting-hint">
                  {setting.hint.en}
                </div>
              )}
            </div>
          ))
        ) : (
          <div className="empty-state">No settings available</div>
        )}
      </div>
    </section>
  );
}
