import { textIn } from "../lib/catalog";
import AppIcon from "./AppIcon";
import { BackIcon } from "./Icons";

/** The widget list column on a desktop. */
export default function Sidebar(props) {
  return (
    <nav className="sidebar" aria-label="Widgets">
      <WidgetList {...props} />
    </nav>
  );
}

/**
 * The open app and its widgets, grouped by category; the desktop sidebar and the phone/tablet
 * sheet both show it. "All apps" goes back to the picker (hidden when there is only one app).
 */
export function WidgetList({ app, groups, language, selectedWidget, onSelectWidget, onBack }) {
  const name = app ? textIn(app.name, language) : "";
  return (
    <div className="widget-list">
      {app && (
        <div className="app-switcher">
          {onBack && (
            <button type="button" className="back-btn" onClick={onBack}>
              <BackIcon />
              <span>All apps</span>
            </button>
          )}
          <div className="current-app">
            <AppIcon app={app} name={name} />
            <span className="current-app-name">{name}</span>
          </div>
        </div>
      )}
      {groups.map((group) => (
        <section key={group.id} className="widget-group" aria-label={group.label}>
          <h3 className="widget-group-label">{group.label}</h3>
          {group.widgets.map((w) => {
            const active = selectedWidget?.id === w.id && selectedWidget?.app === w.app;
            return (
              <button
                type="button"
                key={w.id}
                className={`widget-item ${active ? "active" : ""}`}
                aria-current={active ? "true" : undefined}
                // Sheet.jsx focuses the [data-autofocus] element when it opens.
                data-autofocus={active ? "" : undefined}
                onClick={() => onSelectWidget(w)}
              >
                <span className="widget-name">{textIn(w.name, "en") || w.id}</span>
                <span className="widget-app">{w.id}</span>
              </button>
            );
          })}
        </section>
      ))}
    </div>
  );
}
