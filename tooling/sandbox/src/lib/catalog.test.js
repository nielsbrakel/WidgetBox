import { describe, expect, it } from "vitest";
import { categorize, categoryProblems, resolveView, textIn, viewSearch } from "./catalog.js";

const w = (app, id) => ({ app, id, name: { en: id } });
const registry = [
  w("com.a", "alarm"),
  w("com.a", "clock"),
  w("com.a", "timer"),
  w("com.b", "radar"),
  w("com.c", "clock"),
];
const apps = [{ app: "com.a" }, { app: "com.b" }, { app: "com.c" }];
const categories = [
  { id: "time", label: { en: "Time", nl: "Tijd" }, widgets: ["clock", "alarm"] },
  { id: "empty", label: "Nothing here", widgets: [] },
];

describe("REQ-SBX-009 textIn", () => {
  it("picks the language, then English, then any text", () => {
    expect(textIn({ en: "Time", nl: "Tijd" }, "nl")).toBe("Tijd");
    expect(textIn({ en: "Time" }, "nl")).toBe("Time");
    expect(textIn({ de: "Zeit" }, "nl")).toBe("Zeit");
    expect(textIn("Plain", "nl")).toBe("Plain");
    expect(textIn(undefined, "en")).toBe("");
  });
});

describe("REQ-SBX-009 categorize", () => {
  const ofA = registry.filter((widget) => widget.app === "com.a");

  it("groups widgets in the order of the categories and leaves out empty ones", () => {
    expect(categorize(ofA, categories, "nl")).toEqual([
      { id: "time", label: "Tijd", widgets: [ofA[1], ofA[0]] },
      { id: "other", label: "Other", widgets: [ofA[2]] },
    ]);
  });

  it("puts every widget in one group when the app has no categories", () => {
    expect(categorize(ofA, undefined, "en")).toEqual([
      { id: "other", label: "Widgets", widgets: ofA },
    ]);
    expect(categorize([], [], "en")).toEqual([]);
  });
});

describe("REQ-SBX-009 categoryProblems", () => {
  it("accepts categories that hold each widget once", () => {
    expect(categoryProblems(categories, ["clock", "alarm"])).toEqual([]);
    expect(categoryProblems(undefined, [])).toEqual([]);
  });

  it("names what is wrong", () => {
    const bad = [
      { id: "time", label: "Time", widgets: ["clock", "toaster"] },
      { id: "time", label: " ", widgets: ["clock"] },
      { label: "No id" },
    ];
    expect(categoryProblems(bad, ["clock", "alarm"])).toEqual([
      "time: id used twice",
      "time: label missing",
      "category 3: id missing",
      "category 3: widgets missing",
      "time: no such widget toaster",
      "clock: in more than one category",
      "alarm: in no category",
    ]);
    expect(categoryProblems({}, [])).toEqual(["categories must be a list"]);
  });
});

describe("REQ-SBX-001 resolveView", () => {
  const firstOf = (app) => registry.find((widget) => widget.app === app);
  const view = (search, list = apps) =>
    resolveView(new URLSearchParams(search), list, registry, firstOf);

  it("shows the app picker when the URL names nothing", () => {
    expect(view("")).toEqual({ app: null, widget: null });
    expect(view("?app=nope&widget=nope")).toEqual({ app: null, widget: null });
  });

  it("opens the widget the URL names, in the app it names when two apps share the id", () => {
    expect(view("?widget=radar")).toEqual({ app: "com.b", widget: registry[3] });
    expect(view("?widget=clock")).toEqual({ app: "com.a", widget: registry[1] });
    expect(view("?app=com.c&widget=clock")).toEqual({ app: "com.c", widget: registry[4] });
    expect(view("?app=com.b&widget=clock")).toEqual({ app: "com.a", widget: registry[1] });
  });

  it("opens an app at its first widget", () => {
    expect(view("?app=com.b")).toEqual({ app: "com.b", widget: registry[3] });
  });

  it("skips the picker when there is only one app", () => {
    expect(view("", [{ app: "com.c" }])).toEqual({ app: "com.c", widget: registry[4] });
  });
});

describe("REQ-SBX-001 viewSearch", () => {
  it("writes the view into the query string", () => {
    expect(viewSearch({ app: "com.a", widget: registry[1], language: "nl" })).toBe(
      "?app=com.a&widget=clock&lang=nl",
    );
    expect(viewSearch({ app: null, widget: null, language: "en" })).toBe("?lang=en");
  });
});
