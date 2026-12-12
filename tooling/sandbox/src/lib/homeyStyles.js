/**
 * Injects Homey CSS variables and classes into an iframe document.
 * Mirrors the real Homey widget runtime styling environment.
 */
function injectHomeyStyles(doc) {
  let style = doc.getElementById("homey-mock-styles");
  if (!style) {
    style = doc.createElement("style");
    style.id = "homey-mock-styles";
    doc.head.appendChild(style);
  }

  style.textContent = `
    /*
     * Homey's documented widget variables (apps.developer.homey.app/the-basics/widgets/styling).
     * Palette and grey scales are the documented values. Values marked "assumed" are not
     * published by Athom: they were measured from the docs' example images or chosen to match.
     */
    body {
      /* Grey scale, light mode */
      --homey-color-mono-000: #ffffff;
      --homey-color-mono-010: #fbfbfd;
      --homey-color-mono-025: #f4f4fa;
      --homey-color-mono-050: #eaeaf1;
      --homey-color-mono-100: #dadae2;
      --homey-color-mono-200: #c8c8d0;
      --homey-color-mono-300: #b1b1b9;
      --homey-color-mono-400: #93939a;
      --homey-color-mono-500: #7a7a7f;
      --homey-color-mono-600: #626265;
      --homey-color-mono-700: #49494b;
      --homey-color-mono-800: #303031;
      --homey-color-mono-900: #1c1c1c;
      --homey-color-mono-1000: #000000;

      /* Palette: the same in light and dark mode */
      --homey-color-blue-050: #e6f3ff;
      --homey-color-blue-100: #cce6fe;
      --homey-color-blue-200: #99cdfd;
      --homey-color-blue-300: #66b4fc;
      --homey-color-blue-400: #339bfb;
      --homey-color-blue-500: #0082fa;
      --homey-color-blue-600: #0068c8;
      --homey-color-blue-700: #004e96;
      --homey-color-blue-800: #003464;
      --homey-color-blue-900: #001a32;
      --homey-color-green-050: #ecfae6;
      --homey-color-green-100: #d9f4cc;
      --homey-color-green-200: #b2e999;
      --homey-color-green-300: #8cdd66;
      --homey-color-green-400: #65d233;
      --homey-color-green-500: #3fc700;
      --homey-color-green-600: #329f00;
      --homey-color-green-700: #267700;
      --homey-color-green-800: #195000;
      --homey-color-green-900: #0d2800;
      --homey-color-orange-500: #ff8400;
      --homey-color-red-050: #fce9e9;
      --homey-color-red-100: #f7d2d2;
      --homey-color-red-200: #efa4a5;
      --homey-color-red-300: #e87777;
      --homey-color-red-400: #e0494a;
      --homey-color-red-500: #d81c1d;
      --homey-color-red-600: #ad1617;
      --homey-color-red-700: #821111;
      --homey-color-red-800: #560b0c;
      --homey-color-red-900: #2b0606;

      /* Semantic colors */
      --homey-color-white: #ffffff;
      --homey-color-blue: var(--homey-color-blue-500);
      --homey-color-green: var(--homey-color-green-500);
      --homey-color-orange: var(--homey-color-orange-500);
      --homey-color-red: var(--homey-color-red-500);
      --homey-color-highlight: var(--homey-color-blue-500);
      --homey-color-success: var(--homey-color-green-500);
      --homey-color-warning: var(--homey-color-orange-500);
      --homey-color-danger: var(--homey-color-red-500);

      /* Text and icon colors (text and light text measured from the docs' examples) */
      --homey-text-color: var(--homey-color-mono-900);
      --homey-text-color-light: var(--homey-color-mono-400);
      --homey-text-color-white: var(--homey-color-white);
      --homey-text-color-blue: var(--homey-color-blue);
      --homey-text-color-green: var(--homey-color-green);
      --homey-text-color-orange: var(--homey-color-orange);
      --homey-text-color-red: var(--homey-color-red);
      --homey-text-color-highlight: var(--homey-color-highlight);
      --homey-text-color-success: var(--homey-color-success);
      --homey-text-color-warning: var(--homey-color-warning);
      --homey-text-color-danger: var(--homey-color-danger);
      --homey-icon-color: var(--homey-text-color);
      --homey-icon-color-light: var(--homey-text-color-light);
      --homey-icon-color-dark: var(--homey-color-mono-900);
      --homey-icon-color-white: var(--homey-color-white);
      --homey-icon-color-blue: var(--homey-color-blue);
      --homey-icon-color-green: var(--homey-color-green);
      --homey-icon-color-orange: var(--homey-color-orange);
      --homey-icon-color-red: var(--homey-color-red);

      /* Background (white in light mode) and lines (line colors measured, assumed for light) */
      --homey-background-color: var(--homey-color-mono-000);
      --homey-line-color: var(--homey-color-mono-050);
      --homey-line-color-light: var(--homey-color-mono-025);
      --homey-line: 1px solid var(--homey-line-color);
      --homey-line-light: 1px solid var(--homey-line-color-light);

      /* Font sizes, line heights and weights */
      --homey-font-size-xxlarge: 32px;
      --homey-font-size-xlarge: 24px;
      --homey-font-size-large: 20px;
      --homey-font-size-default: 17px;
      --homey-font-size-small: 14px;
      --homey-line-height-xxlarge: 40px;
      --homey-line-height-xlarge: 32px;
      --homey-line-height-large: 28px;
      --homey-line-height-default: 24px;
      --homey-line-height-small: 20px;
      --homey-font-weight-bold: 700;
      --homey-font-weight-medium: 500;
      --homey-font-weight-regular: 400;
      /* Not documented by Athom; the font is assumed. */
      --homey-font-family: "Nunito", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;

      /* Spacing units */
      --homey-su: 4px;
      --homey-su-1: 4px;
      --homey-su-2: 8px;
      --homey-su-3: 12px;
      --homey-su-4: 16px;
      --homey-su-5: 20px;
      --homey-su-6: 24px;
      --homey-su-7: 28px;
      --homey-su-8: 32px;

      /* Radius (values assumed) and icon sizes */
      --homey-border-radius-default: 12px;
      --homey-border-radius-small: 8px;
      --homey-icon-size-medium: 20px;
      --homey-icon-size-regular: 16px;
      --homey-icon-size-small: 14px;
    }

    /* Dark mode: the grey scale flips (documented); text, background and lines assumed. */
    body.homey-dark-mode {
      --homey-color-mono-000: #000000;
      --homey-color-mono-010: #09090c;
      --homey-color-mono-025: #111218;
      --homey-color-mono-050: #1f2029;
      --homey-color-mono-100: #2b2c36;
      --homey-color-mono-200: #3b3d4a;
      --homey-color-mono-300: #4f515f;
      --homey-color-mono-400: #666875;
      --homey-color-mono-500: #80818e;
      --homey-color-mono-600: #999aa3;
      --homey-color-mono-700: #b2b3b8;
      --homey-color-mono-800: #cacace;
      --homey-color-mono-900: #e4e4e7;
      --homey-color-mono-1000: #ffffff;
      --homey-text-color: var(--homey-color-mono-1000);
      --homey-text-color-light: var(--homey-color-mono-600);
      --homey-icon-color-dark: var(--homey-color-mono-100);
      --homey-background-color: var(--homey-color-mono-050);
      --homey-line-color: var(--homey-color-mono-100);
      --homey-line-color-light: var(--homey-color-mono-050);
    }

    /* The widget card behind the (transparent) widget frame. */
    html:has(body.homey-theme-light) { background: #ffffff; }
    html:has(body.homey-theme-dark) { background: #1f2029; }

    body {
      font-family: var(--homey-font-family);
      color: var(--homey-text-color);
      margin: 0;
    }

    /* Padding classes: .homey-widget (16px) is the dashboard default. */
    body.homey-widget { padding: var(--homey-su-4); box-sizing: border-box; }
    body.homey-widget-small { padding: var(--homey-su-2); box-sizing: border-box; }
    body.homey-widget-full { padding: 0; }

    /* Text presets */
    .homey-text-bold { font-size: var(--homey-font-size-default); line-height: var(--homey-line-height-default); font-weight: var(--homey-font-weight-bold); color: var(--homey-text-color); }
    .homey-text-medium { font-size: var(--homey-font-size-default); line-height: var(--homey-line-height-default); font-weight: var(--homey-font-weight-medium); color: var(--homey-text-color); }
    .homey-text-regular { font-size: var(--homey-font-size-default); line-height: var(--homey-line-height-default); font-weight: var(--homey-font-weight-regular); color: var(--homey-text-color); }
    .homey-text-small { font-size: var(--homey-font-size-small); line-height: var(--homey-line-height-small); font-weight: var(--homey-font-weight-regular); color: var(--homey-text-color); }
    .homey-text-small-light { font-size: var(--homey-font-size-small); line-height: var(--homey-line-height-small); font-weight: var(--homey-font-weight-regular); color: var(--homey-text-color-light); }
    .homey-text-align-left { text-align: left; }
    .homey-text-align-center { text-align: center; }
    .homey-text-align-right { text-align: right; }

    /* Borders */
    .homey-border { border: var(--homey-line); }
    .homey-border-top { border-top: var(--homey-line); }
    .homey-border-right { border-right: var(--homey-line); }
    .homey-border-bottom { border-bottom: var(--homey-line); }
    .homey-border-left { border-left: var(--homey-line); }
  `;
}

/**
 * Applies the given theme to an iframe document.
 * Sets body classes and injects Homey CSS variables.
 */
export function setIframeTheme(doc, theme) {
  if (!doc?.body) return;

  doc.body.classList.remove("homey-theme-light", "homey-theme-dark");
  doc.body.classList.add(`homey-theme-${theme}`);
  // Real Homey dashboards mark dark mode with the homey-dark-mode class.
  doc.body.classList.toggle("homey-dark-mode", theme === "dark");
  doc.body.dataset.theme = theme;

  // The default layout class, unless the page chose another one.
  if (
    !doc.body.classList.contains("homey-widget-small") &&
    !doc.body.classList.contains("homey-widget-full")
  ) {
    doc.body.classList.add("homey-widget");
  }

  injectHomeyStyles(doc);
}
