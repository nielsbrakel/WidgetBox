import sandboxConfig from "virtual:widget-sandbox/config";
import { shortName } from "@homey-widgets/workspace/short-name";
import { CubeIcon } from "./Icons";

/** The widget list column on a desktop. */
export default function Sidebar(props) {
  return (
    <nav className="sidebar" aria-label="Widgets">
      <div className="sidebar-header">
        <CubeIcon />
        <span>WidgetSandbox</span>
      </div>
      <WidgetList {...props} />
    </nav>
  );
}

/** Every widget, grouped by app; the desktop sidebar and the phone/tablet sheet both show it. */
export function WidgetList({ groupedWidgets, selectedWidget, onSelectWidget }) {
  return (
    <div className="widget-list">
      {Object.entries(groupedWidgets).map(([appId, widgets]) => (
        <div key={appId} className="widget-group">
          <div className="widget-group-label">{shortName(appId, sandboxConfig.stripPrefixes)}</div>
          {widgets.map((w) => {
            const active = selectedWidget?.id === w.id;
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
                <span className="widget-name">{w.name?.en || w.id}</span>
                <span className="widget-app">{w.id}</span>
              </button>
            );
          })}
        </div>
      ))}
    </div>
  );
}
