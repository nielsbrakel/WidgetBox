import apps from "virtual:widget-sandbox/apps";
import sandboxConfig from "virtual:widget-sandbox/config";
import plugins from "virtual:widget-sandbox/plugins";
import registry from "virtual:widget-sandbox/registry";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import AppPicker from "./components/AppPicker";
import BottomBar from "./components/BottomBar";
import SettingsPanel from "./components/SettingsPanel";
import Sheet from "./components/Sheet";
import Sidebar, { WidgetList } from "./components/Sidebar";
import Toolbar from "./components/Toolbar";
import WidgetPreview from "./components/WidgetPreview";
import { categorize, resolveView, viewSearch } from "./lib/catalog";
import { setIframeTheme } from "./lib/homeyStyles";
import MockHomey from "./lib/MockHomey";
import { DEFAULT_SCENARIO } from "./lib/scenarios";
import useLayout from "./useLayout";
import "./index.css";

const LANGUAGES = sandboxConfig.languages;

/** The debug scenarios of a widget, from its app's sandbox plugin. */
const scenariosOf = (widget) => (widget && plugins[widget.app]?.scenarios?.[widget.id]) || null;

/** An app's widgets in the groups of its `sandbox/categories.json`. */
const groupsOf = (app, language = "en") =>
  categorize(
    registry.filter((widget) => widget.app === app),
    apps.find((entry) => entry.app === app)?.categories,
    language,
  );
const firstWidgetOf = (app) => groupsOf(app)[0]?.widgets[0];
/** The view the address bar asks for: an app and widget, or the picker. */
const viewFromUrl = () =>
  resolveView(new URLSearchParams(window.location.search), apps, registry, firstWidgetOf);

function App() {
  const layout = useLayout();
  const settingsToggleRef = useRef(null);
  const [selectedWidget, setSelectedWidget] = useState(null);
  // The open app's folder; null shows the app picker.
  const [appId, setAppId] = useState(null);
  const [mockHomeyInstance, setMockHomeyInstance] = useState(null);
  const iframeRef = useRef(null);
  const [widgetHeight, setWidgetHeight] = useState(160);
  // A phone previews the Small preset, the width of a widget on a phone dashboard.
  const [previewWidth, setPreviewWidth] = useState(() =>
    layout.breakpoint === "phone" ? 360 : 480,
  );
  const [settingsValues, setSettingsValues] = useState({});
  // Latest values for async callbacks (iframe load awaits the locale fetch).
  const settingsRef = useRef(settingsValues);
  settingsRef.current = settingsValues;
  const mockRef = useRef(null);
  const [key, setKey] = useState(0);
  const [theme, setTheme] = useState(() => {
    try {
      return localStorage.getItem("sandbox-theme") || "dark";
    } catch {
      return "dark"; // storage can be blocked in sandboxed frames (static build)
    }
  });
  const [activeScenario, setActiveScenario] = useState(DEFAULT_SCENARIO);
  const [language, setLanguage] = useState(
    () => new URLSearchParams(window.location.search).get("lang") ?? LANGUAGES[0],
  );

  const currentApp = useMemo(() => apps.find((app) => app.app === appId) ?? null, [appId]);
  const groups = useMemo(() => (appId ? groupsOf(appId, language) : []), [appId, language]);

  // Update mock instance when scenario changes
  useEffect(() => {
    if (mockHomeyInstance?.setScenario) {
      mockHomeyInstance.setScenario(activeScenario);
    }
  }, [activeScenario, mockHomeyInstance]);

  const selectWidget = useCallback((widget) => {
    setAppId(widget.app);
    setSelectedWidget(widget);
    const defaults = {};
    widget.settings.forEach((s) => {
      defaults[s.id] = s.value;
    });
    setSettingsValues(defaults);
    setKey((prev) => prev + 1);
    setWidgetHeight(widget.height || 160);
    setActiveScenario(DEFAULT_SCENARIO);
  }, []);

  /** Shows the view the address bar holds after the browser's back and forward. */
  const showUrlView = useCallback(() => {
    const view = viewFromUrl();
    if (view.widget) selectWidget(view.widget);
    else {
      setAppId(null);
      setSelectedWidget(null);
    }
  }, [selectWidget]);

  // Read once: the effect below rewrites the address bar, and React's strict mode runs this
  // component's effects twice in development.
  const [initialView] = useState(viewFromUrl);
  useEffect(() => {
    if (initialView.widget) selectWidget(initialView.widget);
  }, [initialView, selectWidget]);

  useEffect(() => {
    window.addEventListener("popstate", showUrlView);
    return () => window.removeEventListener("popstate", showUrlView);
  }, [showUrlView]);

  // The address bar follows the view, so a link or reload opens the same app and widget. Only
  // a choice the user makes adds a history entry (pushView); this keeps the entry up to date.
  useEffect(() => {
    const search = viewSearch({ app: appId, widget: selectedWidget, language });
    if (search !== window.location.search) window.history.replaceState({}, "", search);
  }, [appId, selectedWidget, language]);

  /** A history entry for a view the user opens, so the back button returns to the last one. */
  const pushView = useCallback(
    (app, widget) => window.history.pushState({}, "", viewSearch({ app, widget, language })),
    [language],
  );

  // Theme effect
  useEffect(() => {
    document.body.dataset.theme = theme;
    try {
      localStorage.setItem("sandbox-theme", theme);
    } catch {}

    if (iframeRef.current?.contentDocument) {
      setIframeTheme(iframeRef.current.contentDocument, theme);
    }
  }, [theme]);

  const reloadWidget = useCallback(() => {
    setKey((prev) => prev + 1);
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === "dark" ? "light" : "dark"));
  }, []);

  const toggleLanguage = useCallback(() => {
    setLanguage((prev) => LANGUAGES[(LANGUAGES.indexOf(prev) + 1) % LANGUAGES.length]);
    setKey((prev) => prev + 1);
  }, []);

  const handleIframeLoad = useCallback(async () => {
    if (!iframeRef.current?.contentWindow) return;

    const win = iframeRef.current.contentWindow;
    const doc = win.document;

    setIframeTheme(doc, theme);

    // Fetch locale data
    let localeData = null;
    const localeUrl = selectedWidget.locales?.[language];
    if (localeUrl) {
      try {
        const res = await fetch(localeUrl);
        localeData = await res.json();
      } catch (err) {
        console.error("[App] Failed to load locale", err);
      }
    }

    const mock = new MockHomey({
      onHeightChange: (h) => setWidgetHeight(h),
      widgetId: selectedWidget.id,
      plugin: plugins[selectedWidget.app],
    });

    if (localeData) {
      mock.setLocaleData(localeData);
    }

    mock.settings = { ...settingsRef.current };
    mockRef.current = mock;
    setMockHomeyInstance(mock);

    if (mock.setScenario) {
      mock.setScenario(activeScenario);
    }

    win.Homey = mock;

    // Globals the active debug scenario sets for the page, such as a platform flag.
    Object.assign(win, scenariosOf(selectedWidget)?.[activeScenario]?.globals);

    if (typeof win.onHomeyReady === "function") {
      try {
        win.onHomeyReady(mock);
      } catch (err) {
        console.error("Error calling onHomeyReady:", err);
      }
    }
  }, [theme, selectedWidget, activeScenario, language]);

  const updateSetting = useCallback((id, value) => {
    const newSettings = { ...settingsRef.current, [id]: value };
    settingsRef.current = newSettings;
    setSettingsValues(newSettings);
    mockRef.current?.updateSettings({ ...newSettings });
  }, []);

  const { breakpoint, panel, tools, toggle: togglePanel, close: closePanel } = layout;
  const isPhone = breakpoint === "phone";

  const chooseWidget = useCallback(
    (widget) => {
      pushView(widget.app, widget);
      selectWidget(widget);
      closePanel("widgets");
    },
    [selectWidget, closePanel, pushView],
  );

  const closeSettings = useCallback(() => {
    closePanel("settings");
    settingsToggleRef.current?.focus();
  }, [closePanel]);
  const closeWidgets = useCallback(() => closePanel("widgets"), [closePanel]);
  const closeTools = useCallback(() => closePanel("tools"), [closePanel]);

  const pickApp = useCallback(
    (app) => {
      const widget = firstWidgetOf(app);
      if (!widget) return;
      pushView(app, widget);
      selectWidget(widget);
    },
    [selectWidget, pushView],
  );

  const showPicker = useCallback(() => {
    pushView(null, null);
    closePanel("widgets");
    setAppId(null);
    setSelectedWidget(null);
  }, [closePanel, pushView]);

  const widgetListProps = {
    app: currentApp,
    groups,
    language,
    selectedWidget,
    onSelectWidget: chooseWidget,
    onBack: apps.length > 1 ? showPicker : undefined,
  };

  if (!appId) {
    return (
      <AppPicker
        apps={apps}
        groupsOf={groupsOf}
        language={language}
        theme={theme}
        onPick={pickApp}
        onToggleLanguage={toggleLanguage}
        onToggleTheme={toggleTheme}
      />
    );
  }

  return (
    <div className={`app-container layout-${breakpoint}`}>
      {breakpoint === "desktop" ? (
        <Sidebar {...widgetListProps} />
      ) : (
        <Sheet
          id="widgets-sheet"
          className="widgets-sheet"
          title="Widgets"
          open={panel === "widgets"}
          onClose={closeWidgets}
        >
          <WidgetList {...widgetListProps} />
        </Sheet>
      )}

      <div className="preview-area">
        <Toolbar
          theme={theme}
          onToggleTheme={toggleTheme}
          language={language}
          onToggleLanguage={toggleLanguage}
          onReload={reloadWidget}
          previewWidth={previewWidth}
          onSetPreviewWidth={setPreviewWidth}
          widgetName={selectedWidget?.name?.[language] ?? selectedWidget?.name?.en}
          compact={breakpoint !== "desktop"}
          showWidgetsToggle={breakpoint === "tablet"}
          panel={panel}
          toolsOpen={tools}
          onTogglePanel={togglePanel}
          onCloseTools={closeTools}
        />
        <WidgetPreview
          ref={iframeRef}
          selectedWidget={selectedWidget}
          widgetHeight={widgetHeight}
          previewWidth={previewWidth}
          iframeKey={key}
          onIframeLoad={handleIframeLoad}
        />
      </div>

      <SettingsPanel
        selectedWidget={selectedWidget}
        scenarios={scenariosOf(selectedWidget)}
        settingsValues={settingsValues}
        onUpdateSetting={updateSetting}
        activeScenario={activeScenario}
        onSetScenario={setActiveScenario}
        onReload={reloadWidget}
        hidden={isPhone && panel !== "settings"}
        onClose={isPhone ? closeSettings : undefined}
        compact={breakpoint !== "desktop"}
      />

      {isPhone && (
        <BottomBar
          panel={panel}
          onToggle={togglePanel}
          onCloseSettings={closeSettings}
          settingsToggleRef={settingsToggleRef}
        />
      )}

      {tools && (
        // Under the open overflow: a tap anywhere else, the widget included, only closes it.
        // Pointer only; Escape closes the menu from the keyboard (Toolbar.jsx).
        <div className="menu-scrim" aria-hidden="true" onClick={closeTools} />
      )}
    </div>
  );
}

export default App;
