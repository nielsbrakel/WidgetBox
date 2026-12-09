import sandboxConfig from "virtual:widget-sandbox/config";
import plugins from "virtual:widget-sandbox/plugins";
import registry from "virtual:widget-sandbox/registry";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import BottomBar from "./components/BottomBar";
import SettingsPanel from "./components/SettingsPanel";
import Sheet from "./components/Sheet";
import Sidebar, { WidgetList } from "./components/Sidebar";
import Toolbar from "./components/Toolbar";
import WidgetPreview from "./components/WidgetPreview";
import { setIframeTheme } from "./lib/homeyStyles";
import MockHomey from "./lib/MockHomey";
import { DEFAULT_SCENARIO } from "./lib/scenarios";
import useLayout from "./useLayout";
import "./index.css";

// Opened when the URL names no widget (`sandbox.defaultWidget` in homey-widgets.config.json).
const DEFAULT_WIDGET_ID = sandboxConfig.defaultWidget;
const LANGUAGES = sandboxConfig.languages;

/** The debug scenarios of a widget, from its app's sandbox plugin. */
const scenariosOf = (widget) => (widget && plugins[widget.app]?.scenarios?.[widget.id]) || null;

function App() {
  const layout = useLayout();
  const settingsToggleRef = useRef(null);
  const [selectedWidget, setSelectedWidget] = useState(null);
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

  // Group widgets by app for sidebar
  const groupedWidgets = useMemo(
    () =>
      registry.reduce((acc, widget) => {
        if (!acc[widget.app]) acc[widget.app] = [];
        acc[widget.app].push(widget);
        return acc;
      }, {}),
    [],
  );

  // Update mock instance when scenario changes
  useEffect(() => {
    if (mockHomeyInstance?.setScenario) {
      mockHomeyInstance.setScenario(activeScenario);
    }
  }, [activeScenario, mockHomeyInstance]);

  const selectWidget = useCallback((widget) => {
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

  // Handle URL routing (once, on mount)
  // biome-ignore lint/correctness/useExhaustiveDependencies: initial selection must only run on mount
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const widgetId = params.get("widget");

    const widget =
      registry.find((w) => w.id === widgetId) ??
      registry.find((w) => w.id === DEFAULT_WIDGET_ID) ??
      registry[0];
    if (widget) selectWidget(widget);
  }, []);

  // Update URL when widget changes
  useEffect(() => {
    if (selectedWidget) {
      const url = new URL(window.location);
      url.searchParams.set("widget", selectedWidget.id);
      url.searchParams.set("lang", language);
      window.history.pushState({}, "", url);
    }
  }, [selectedWidget, language]);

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
      selectWidget(widget);
      closePanel("widgets");
    },
    [selectWidget, closePanel],
  );

  const closeSettings = useCallback(() => {
    closePanel("settings");
    settingsToggleRef.current?.focus();
  }, [closePanel]);
  const closeWidgets = useCallback(() => closePanel("widgets"), [closePanel]);
  const closeTools = useCallback(() => closePanel("tools"), [closePanel]);

  const widgetListProps = { groupedWidgets, selectedWidget, onSelectWidget: chooseWidget };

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
