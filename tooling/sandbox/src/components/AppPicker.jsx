import { textIn } from "../lib/catalog";
import AppIcon from "./AppIcon";
import { CubeIcon, MoonIcon, SunIcon } from "./Icons";

/**
 * The first screen: every app of the repository as a card with its icon, store name and
 * description, how many widgets it has and their categories. Picking one opens its widgets.
 */
export default function AppPicker({
  apps,
  groupsOf,
  language,
  theme,
  onPick,
  onToggleLanguage,
  onToggleTheme,
}) {
  return (
    <main className="app-picker">
      <header className="picker-header">
        <div className="picker-brand">
          <CubeIcon />
          <span>WidgetSandbox</span>
        </div>
        <div className="picker-tools">
          <button
            type="button"
            onClick={onToggleLanguage}
            title="Switch language"
            className="toolbar-btn"
          >
            {language.toUpperCase()}
          </button>
          <button
            type="button"
            onClick={onToggleTheme}
            title="Toggle Theme"
            className="toolbar-btn"
          >
            {theme === "dark" ? <MoonIcon /> : <SunIcon />}
          </button>
        </div>
      </header>
      <div className="picker-body">
        <h1 className="picker-title">Pick an app</h1>
        <p className="picker-intro">
          Each app is published on its own. Open one to preview its widgets.
        </p>
        <ul className="app-grid">
          {apps.map((app) => {
            const name = textIn(app.name, language);
            const groups = groupsOf(app.app);
            const count = groups.reduce((sum, group) => sum + group.widgets.length, 0);
            return (
              <li key={app.app}>
                <button type="button" className="app-card" onClick={() => onPick(app.app)}>
                  <AppIcon app={app} name={name} size="lg" />
                  <span className="app-card-text">
                    <span className="app-card-name">{name}</span>
                    <span className="app-card-description">
                      {textIn(app.description, language)}
                    </span>
                    <span className="app-card-meta">
                      {count === 1 ? "1 widget" : `${count} widgets`}
                    </span>
                    <span className="app-card-categories">
                      {groups.map((group) => (
                        <span key={group.id} className="category-chip">
                          {group.label}
                        </span>
                      ))}
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </main>
  );
}
