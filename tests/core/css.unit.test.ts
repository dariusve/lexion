import { describe, expect, test } from "vitest";

import {
  MAX_CSS_VALUE_LENGTH,
  cssValueRules,
  isSafeCssDeclaration,
  isSafeCssValue,
  parseStyle,
  sanitizeStyle,
  serializeStyle,
  splitCssTokens,
  type CssAllowlist
} from "@lexion-rte/core";

describe("isSafeCssValue", () => {
  test.each([
    "#e11d48",
    "rgb(1, 2, 3)",
    "rgba(0 0 0 / 50%)",
    "hsl(120deg, 50%, 50%)",
    '"Times New Roman", Georgia, serif',
    "'Segoe UI'",
    "18px",
    "12.5pt",
    "1.2em",
    "50%",
    "1px solid #000",
    "1px solid rgb(0, 0, 0)",
    "0 auto",
    "red",
    "decimal-leading-zero"
  ])("accepts %j", (value) => {
    expect(isSafeCssValue(value)).toBe(true);
  });

  test.each([
    // New declarations, rules, markup.
    ["semicolon", "red; position: fixed"],
    ["closing brace", "red}"],
    ["opening brace", "red{"],
    ["markup", "</style><script>"],
    // Resource loading and script.
    ["url()", "url(https://x)"],
    ["URL() upper case", "URL(https://x)"],
    ["url () with a space", "url (x)"],
    ["u r l split by whitespace", "u r l(x)"],
    ["url split by a tab", "ur\tl(x)"],
    ["url split by a newline", "ur\nl(x)"],
    ["expression()", "expression(alert(1))"],
    ["expression () with a space", "expression (alert(1))"],
    ["image-set()", 'image-set("x.png" 1x)'],
    ["-webkit-image-set()", '-webkit-image-set("x.png" 1x)'],
    ["image()", 'image("x.png")'],
    ["cross-fade()", 'cross-fade("a.png", "b.png", 50%)'],
    ["element()", "element(#x)"],
    ["paint()", "paint(worklet)"],
    // Values from elsewhere (and unsupported by old WebKit).
    ["var()", "var(--brand)"],
    ["var() inside a function", "rgb(var(--r), 0, 0)"],
    ["env()", "env(safe-area-inset-top)"],
    ["attr()", "attr(data-x)"],
    // Schemes.
    ["javascript:", "javascript:alert(1)"],
    ["JavaScript: mixed case", "JavaScript:alert(1)"],
    ["java script: split by a space", "java script:alert(1)"],
    ["java\\tscript:", "java\tscript:alert(1)"],
    ["vbscript:", "vbscript:x"],
    ["data:", "data:image/png;base64,AAAA"],
    // Obfuscation.
    ["backslash escape", "a\\62 c"],
    ["escaped url", "u\\72l(x)"],
    ["comment", "red/**/"],
    ["comment splitting a keyword", "expr/**/ession(x)"],
    ["comment end", "red*/"],
    ["NUL control character", "java\u0000script:x"],
    ["control character", "red\u0001"],
    ["DEL", "red\u007f"],
    ["C1 control", "red\u0085"],
    // At-rules and priority.
    ["@import", "@import 'x'"],
    ["!important", "red !important"],
    // Unbalanced.
    ["unbalanced double quote", '"Times New Roman'],
    ["unbalanced single quote", "'Times"],
    ["unbalanced bracket", "rgb(1, 2, 3"],
    ["extra closing bracket", "rgb(1, 2, 3))"],
    ["closing bracket first", ")("],
    // Shape.
    ["empty", ""],
    ["whitespace only", "   "],
    ["too long", "x".repeat(MAX_CSS_VALUE_LENGTH + 1)]
  ])("rejects %s", (_name, value) => {
    expect(isSafeCssValue(value)).toBe(false);
  });

  test("rejects non-strings", () => {
    for (const value of [42, null, undefined, {}, ["red"]]) {
      expect(isSafeCssValue(value)).toBe(false);
    }
  });

  test("accepts a value at the length limit", () => {
    expect(isSafeCssValue("x".repeat(MAX_CSS_VALUE_LENGTH))).toBe(true);
  });
});

describe("parseStyle", () => {
  test("splits declarations, lower-cases properties and trims values", () => {
    expect(parseStyle(" Color : Red ;BORDER-TOP:1px solid #000;; width:50%; ")).toEqual([
      ["color", "Red"],
      ["border-top", "1px solid #000"],
      ["width", "50%"]
    ]);
  });

  test("does not split on semicolons inside quotes or brackets", () => {
    expect(parseStyle("font-family: \"a;b\", serif; color: rgb(1;2;3); x: 'c;d'")).toEqual([
      ["font-family", '"a;b", serif'],
      ["color", "rgb(1;2;3)"],
      ["x", "'c;d'"]
    ]);
  });

  test("keeps a colon inside the value", () => {
    expect(parseStyle("background-image: url(https://x)")).toEqual([
      ["background-image", "url(https://x)"]
    ]);
  });

  test("leaves out custom properties, bad names and empty parts", () => {
    expect(
      parseStyle("--brand: red; 1x: 2; : red; color:; no-colon; -webkit-transform: none")
    ).toEqual([["-webkit-transform", "none"]]);
  });

  test("returns nothing for non-strings", () => {
    expect(parseStyle(null)).toEqual([]);
    expect(parseStyle(42)).toEqual([]);
  });
});

describe("sanitizeStyle", () => {
  const allowlist: CssAllowlist = {
    color: cssValueRules.color,
    "background-color": cssValueRules.color,
    width: cssValueRules.lengthOrAuto,
    border: cssValueRules.border,
    "vertical-align": cssValueRules.keywords("top", "middle", "bottom"),
    "font-family": true
  };

  test("keeps only allowed, safe declarations", () => {
    expect(
      sanitizeStyle(
        "color: #333; position: fixed; width: 50%; border: 1px solid #000; " +
          "vertical-align: Middle; font-family: Georgia, serif; background-color: url(x)",
        allowlist
      )
    ).toEqual({
      color: "#333",
      width: "50%",
      border: "1px solid #000",
      "vertical-align": "Middle",
      "font-family": "Georgia, serif"
    });
  });

  test("applies the property rule on top of the safety check", () => {
    expect(sanitizeStyle("width: wide; vertical-align: baseline; color: 12px", allowlist)).toEqual(
      {}
    );
  });

  test("a later declaration wins; an unsafe later one drops the property", () => {
    expect(sanitizeStyle("color: red; color: blue", allowlist)).toEqual({ color: "blue" });
    expect(sanitizeStyle("color: red; color: var(--x)", allowlist)).toEqual({});
  });

  test("ignores properties that only exist on Object.prototype", () => {
    expect(sanitizeStyle("constructor: red; __proto__: red; toString: red", allowlist)).toEqual({});
    expect(isSafeCssDeclaration("constructor", "red", allowlist)).toBe(false);
  });

  test("rejects the brief's attack values for every property", () => {
    const attacks = [
      "url(x)",
      "expression(x)",
      "var(--x)",
      "javascript:x",
      "@import 'x'",
      "\\75 rl(x)",
      "java\u0001script:x"
    ];
    for (const attack of attacks) {
      for (const property of Object.keys(allowlist)) {
        expect(sanitizeStyle(`${property}: ${attack}`, allowlist)).toEqual({});
      }
    }
  });

  test("returns nothing for a missing style", () => {
    expect(sanitizeStyle(undefined, allowlist)).toEqual({});
  });
});

describe("serializeStyle", () => {
  test("writes safe declarations and skips empty or unsafe ones", () => {
    expect(
      serializeStyle({
        color: "red",
        width: null,
        height: undefined,
        border: " 1px solid #000 ",
        background: "url(x)",
        "--brand": "red"
      })
    ).toBe("color: red; border: 1px solid #000");
  });

  test("returns an empty string when nothing is left", () => {
    expect(serializeStyle({})).toBe("");
    expect(serializeStyle({ color: "var(--x)" })).toBe("");
  });

  test("round-trips through sanitizeStyle", () => {
    const allowlist: CssAllowlist = { color: true, padding: cssValueRules.lengths };
    const declarations = sanitizeStyle("padding: 4px 8px; color: red", allowlist);
    expect(sanitizeStyle(serializeStyle(declarations), allowlist)).toEqual(declarations);
  });
});

describe("splitCssTokens", () => {
  test("splits on whitespace outside brackets", () => {
    expect(splitCssTokens("  1px   solid rgb(0, 0, 0) ")).toEqual(["1px", "solid", "rgb(0, 0, 0)"]);
    expect(splitCssTokens("")).toEqual([]);
  });
});

describe("cssValueRules", () => {
  test("color", () => {
    for (const value of [
      "#fff",
      "#ffff",
      "#ffffff",
      "#ffffff80",
      "rgb(1, 2, 3)",
      "rgb(1 2 3)",
      "rgba(1, 2, 3, 0.5)",
      "rgba(1 2 3 / 50%)",
      "hsl(120, 50%, 50%)",
      "hsla(120deg 50% 50% / .5)",
      "transparent",
      "Red"
    ]) {
      expect(cssValueRules.color(value)).toBe(true);
    }
    for (const value of [
      "dashed",
      "notacolor",
      "#ff",
      "#gggggg",
      "rgb(1, 2)",
      "rgb(a, b, c)",
      "12px",
      "red blue"
    ]) {
      expect(cssValueRules.color(value)).toBe(false);
    }
  });

  test("length, lengthOrAuto and lengths", () => {
    for (const value of ["0", "12px", "12.5pt", ".5em", "-10px", "50%", "2cm", "1in", "3rem"]) {
      expect(cssValueRules.length(value)).toBe(true);
    }
    for (const value of ["12", "px", "auto", "12 px", "1e3px", "calc(1px + 2px)"]) {
      expect(cssValueRules.length(value)).toBe(false);
    }
    expect(cssValueRules.lengthOrAuto("auto")).toBe(true);
    expect(cssValueRules.lengths("4px 8px")).toBe(true);
    expect(cssValueRules.lengths("0 auto")).toBe(true);
    expect(cssValueRules.lengths("1px 2px 3px 4px")).toBe(true);
    expect(cssValueRules.lengths("1px 2px 3px 4px 5px")).toBe(false);
    expect(cssValueRules.lengths("4px solid")).toBe(false);
  });

  test("border shorthand and its parts", () => {
    for (const value of [
      "1px solid #000",
      "solid 1px #000",
      "#000 dashed thin",
      "1px solid rgb(0, 0, 0)",
      "none",
      "solid",
      "2px double",
      "inherit"
    ]) {
      expect(cssValueRules.border(value)).toBe(true);
    }
    for (const value of [
      "1px 2px solid",
      "solid dashed",
      "1px solid #000 red",
      "1px wavy #000",
      ""
    ]) {
      expect(cssValueRules.border(value)).toBe(false);
    }
    expect(cssValueRules.borderStyle("Dotted")).toBe(true);
    expect(cssValueRules.borderStyles("solid none")).toBe(true);
    expect(cssValueRules.borderWidth("thick")).toBe(true);
    expect(cssValueRules.borderWidths("1px thin 0")).toBe(true);
    expect(cssValueRules.colors("#000 red rgb(1, 2, 3)")).toBe(true);
    expect(cssValueRules.colors("#000 12px")).toBe(false);
  });

  test("lineHeight", () => {
    for (const value of ["normal", "1.5", "1", "18px", "120%"]) {
      expect(cssValueRules.lineHeight(value)).toBe(true);
    }
    for (const value of ["tall", "1.5 2"]) {
      expect(cssValueRules.lineHeight(value)).toBe(false);
    }
  });

  test("keywords match case-insensitively", () => {
    const allowlist: CssAllowlist = {
      "list-style-type": cssValueRules.keywords("disc", "decimal-leading-zero")
    };
    expect(isSafeCssDeclaration("list-style-type", "DISC", allowlist)).toBe(true);
    expect(isSafeCssDeclaration("list-style-type", "square", allowlist)).toBe(false);
  });
});
