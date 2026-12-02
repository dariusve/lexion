import { describe, expect, test } from "vitest";

import {
  compareHTML,
  expandStyle,
  formatHTMLDifferences,
  normalizeHTML
} from "@lexion-rte/tools/compare";

const equal = (a: string, b: string, options = {}): boolean => compareHTML(a, b, options).equal;

describe("expandStyle", () => {
  test("sorts declarations and normalizes values", () => {
    expect(expandStyle("Color: RED; font-family: 'Times New Roman',Arial; width:50%")).toEqual({
      color: "red",
      "font-family": '"Times New Roman", arial',
      width: "50%"
    });
    expect(Object.keys(expandStyle("width: 1px; color: red; align-items: x"))).toEqual([
      "align-items",
      "color",
      "width"
    ]);
  });

  test("normalizes spacing in functions, zero lengths and short hex colors", () => {
    expect(expandStyle("color: hsl( 0 ,75%,  60% )")).toEqual({ color: "rgb(230, 77, 77)" });
    expect(expandStyle("margin-top: 0px; padding-top: 0.0em; top: -0; color: #ABC")).toEqual({
      color: "rgb(170, 187, 204)",
      "margin-top": "0",
      "padding-top": "0",
      top: "0"
    });
    expect(expandStyle("aspect-ratio: 200 / 100")).toEqual({ "aspect-ratio": "200/100" });
  });

  test("writes colors the way browsers serialize them", () => {
    const colors = (value: string): string | undefined => expandStyle(`color: ${value}`)["color"];
    expect(colors("#f00")).toBe("rgb(255, 0, 0)");
    expect(colors("#FF000080")).toBe("rgba(255, 0, 0, 0.502)");
    expect(colors("#f008")).toBe("rgba(255, 0, 0, 0.533)");
    expect(colors("rgb(255,0,0)")).toBe("rgb(255, 0, 0)");
    expect(colors("rgb(100% 0% 0% / 50%)")).toBe("rgba(255, 0, 0, 0.5)");
    expect(colors("rgba(1, 2, 3, 1)")).toBe("rgb(1, 2, 3)");
    expect(colors("hsl(120deg, 100%, 25%)")).toBe("rgb(0, 128, 0)");
    expect(colors("hsla(240, 100%, 50%, 0.5)")).toBe("rgba(0, 0, 255, 0.5)");
    expect(colors("hsl(-120, 100%, 50%)")).toBe("rgb(0, 0, 255)");
    for (const [hue, expected] of [
      [30, "rgb(255, 128, 0)"],
      [90, "rgb(128, 255, 0)"],
      [180, "rgb(0, 255, 255)"],
      [270, "rgb(128, 0, 255)"],
      [330, "rgb(255, 0, 128)"]
    ] as const) {
      expect(colors(`hsl(${hue}, 100%, 50%)`)).toBe(expected);
    }
    expect(colors("Red")).toBe("red");
    expect(colors("rgb(1, 2)")).toBe("rgb(1, 2)");
    expect(colors("rgb(a, b, c)")).toBe("rgb(a, b, c)");
    expect(colors("hsl(x, 1%, 1%)")).toBe("hsl(x, 1%, 1%)");
    expect(colors("hsl(0 100% 50% / 1)")).toBe("rgb(255, 0, 0)");
    expect(colors("lab(1 2 3)")).toBe("lab(1 2 3)");
    expect(equal('<p style="color:#ff0000">x</p>', '<p style="color: rgb(255, 0, 0);">x</p>')).toBe(
      true
    );
  });

  test("expands margin and padding with one to four values", () => {
    expect(expandStyle("margin: 1px")).toEqual({
      "margin-bottom": "1px",
      "margin-left": "1px",
      "margin-right": "1px",
      "margin-top": "1px"
    });
    expect(expandStyle("padding: 1px 2px 3px")).toEqual({
      "padding-bottom": "3px",
      "padding-left": "2px",
      "padding-right": "2px",
      "padding-top": "1px"
    });
    expect(expandStyle("margin: 0 auto")).toMatchObject({
      "margin-left": "auto",
      "margin-top": "0"
    });
    expect(expandStyle("margin: 1px 2px 3px 4px 5px")).toEqual({
      margin: "1px 2px 3px 4px 5px"
    });
  });

  test("expands border, its sides and its box parts", () => {
    expect(expandStyle("border: 1px solid red")).toMatchObject({
      "border-top-width": "1px",
      "border-right-style": "solid",
      "border-left-color": "red"
    });
    expect(Object.keys(expandStyle("border: 1px solid red"))).toHaveLength(12);
    expect(expandStyle("border-left: dashed")).toEqual({
      "border-left-color": "currentcolor",
      "border-left-style": "dashed",
      "border-left-width": "medium"
    });
    expect(expandStyle("border-color: red blue")).toEqual({
      "border-bottom-color": "red",
      "border-left-color": "blue",
      "border-right-color": "blue",
      "border-top-color": "red"
    });
    expect(expandStyle("border: inherit")).toMatchObject({ "border-top-style": "inherit" });
    expect(expandStyle("border: 1px wavy red")).toEqual({ border: "1px wavy red" });
    expect(expandStyle("border: 1px solid red blue")).toEqual({ border: "1px solid red blue" });
  });

  test("expands a color-only background and keeps other shorthands", () => {
    expect(expandStyle("background: #fff")).toEqual({ "background-color": "rgb(255, 255, 255)" });
    expect(expandStyle("background: red no-repeat")).toEqual({ background: "red no-repeat" });
    expect(expandStyle("font: 12px/1.5 serif")).toEqual({ font: "12px/1.5 serif" });
  });

  test("a later declaration replaces an earlier one, longhand or shorthand", () => {
    expect(expandStyle("border: 1px solid red; border-left-color: blue")).toMatchObject({
      "border-left-color": "blue",
      "border-right-color": "red"
    });
    expect(expandStyle("margin-left: 4px; margin: 0")).toMatchObject({ "margin-left": "0" });
  });
});

describe("compareHTML", () => {
  test("ignores attribute, class and style order, and how styles are written", () => {
    expect(
      equal(
        '<td style="border:1px solid red;padding:4px" class="b a a" colspan="2">x</td>',
        '<td colspan="2" class="a b" style="padding: 4px 4px; border-top: 1px solid red; border-right: 1px solid red; border-bottom: 1px solid red; border-left: 1px solid red">x</td>'
      )
    ).toBe(true);
    expect(
      equal('<p style="color:hsl(0,75%,60%);">x</p>', '<p style="color: hsl(0, 75%, 60%)">x</p>')
    ).toBe(true);
  });

  test("treats empty class and style attributes as absent", () => {
    expect(equal('<p class=" " style="">x</p>', "<p>x</p>")).toBe(true);
  });

  test("normalizes boolean attributes", () => {
    expect(equal('<ol reversed="reversed"><li>x</li></ol>', "<ol reversed><li>x</li></ol>")).toBe(
      true
    );
    expect(equal('<ol reversed="no"><li>x</li></ol>', "<ol reversed><li>x</li></ol>")).toBe(false);
  });

  test("collapses whitespace and ignores it at block edges", () => {
    expect(equal("<p>a   b</p>\n<p> c </p>", "<p>a b</p><p>c</p>")).toBe(true);
    expect(equal("<ul>\n  <li>x</li>\n</ul>", "<ul><li>x</li></ul>")).toBe(true);
    expect(equal("<p>a <b>b</b></p>", "<p>a<b>b</b></p>")).toBe(false);
    expect(equal("<p>&nbsp;</p>", "<p></p>")).toBe(false);
    expect(equal("<p>a&nbsp;b</p>", "<p>a\u00a0b</p>")).toBe(true);
  });

  test("keeps whitespace in <pre> and with whitespace: preserve", () => {
    expect(equal("<pre>a  b</pre>", "<pre>a b</pre>")).toBe(false);
    expect(equal("<p>a  b</p>", "<p>a b</p>", { whitespace: "preserve" })).toBe(false);
    expect(equal("<p>a b</p>", "<p>a b</p>", { whitespace: "preserve" })).toBe(true);
  });

  test("puts rows directly in a table in an implied tbody", () => {
    expect(
      equal(
        "<table><tr><td>x</td></tr></table>",
        "<table><tbody><tr><td>x</td></tr></tbody></table>"
      )
    ).toBe(true);
    expect(
      equal(
        "<table><caption>c</caption><tr><td>x</td></tr></table>",
        "<table><caption>c</caption><tbody><tr><td>x</td></tr></tbody></table>"
      )
    ).toBe(true);
  });

  test("ignores comments", () => {
    expect(equal("<p>a<!-- note -->b</p>", "<p>ab</p>")).toBe(true);
  });

  test("ignores attributes by name or pattern", () => {
    expect(
      equal('<li data-list-item-id="e1">x</li>', "<li>x</li>", {
        ignoreAttributes: ["data-list-item-id"]
      })
    ).toBe(true);
    expect(
      equal('<p data-a="1" data-b="2" id="x">x</p>', '<p id="x">x</p>', {
        ignoreAttributes: [/^data-/]
      })
    ).toBe(true);
    expect(equal('<p id="x">x</p>', "<p>x</p>", { ignoreAttributes: [/^data-/] })).toBe(false);
  });

  test("mergeNestedSpans merges style-only spans", () => {
    const nested =
      '<p><span style="color:red;font-size:10px"><span style="font-size:12pt">x</span></span></p>';
    const merged = '<p><span style="font-size: 12pt; color: red">x</span></p>';
    expect(equal(nested, merged)).toBe(false);
    expect(equal(nested, merged, { mergeNestedSpans: true })).toBe(true);
    expect(
      equal(
        '<p><span class="a" style="color:red"><span style="font-size:12pt">x</span></span></p>',
        merged,
        { mergeNestedSpans: true }
      )
    ).toBe(false);
    expect(
      equal(
        '<p><span style="color:red"><span style="font-size:12pt">x</span>y</span></p>',
        merged,
        {
          mergeNestedSpans: true
        }
      )
    ).toBe(false);
  });

  test("reports each kind of difference with a path", () => {
    const result = compareHTML(
      '<p class="a" id="x" style="color:red">one</p><ul><li>a</li><li>b</li></ul><h2>t</h2>',
      '<p class="b" title="t" style="color:blue">two</p><ul><li>a</li></ul><h3>t</h3><hr>'
    );
    expect(result.equal).toBe(false);
    expect(result.differences.map(({ kind, path, name }) => [kind, path, name])).toEqual([
      ["attribute", "/p[1]", "id"],
      ["attribute", "/p[1]", "title"],
      ["class", "/p[1]", "class"],
      ["style", "/p[1]", "color"],
      ["text", "/p[1]/text()[1]", undefined],
      ["missing", "/ul[1]/li[2]", undefined],
      ["tag", "/h2[1]", undefined],
      ["extra", "/hr[1]", undefined]
    ]);
    expect(result.differences[0]).toMatchObject({ expected: "x", actual: undefined });
    expect(formatHTMLDifferences(result).split("\n")).toEqual([
      '/p[1]: attribute id: expected "x", got absent',
      '/p[1]: attribute title: expected absent, got "t"',
      '/p[1]: class: expected "a", got "b"',
      '/p[1]: style color: expected "red", got "blue"',
      '/p[1]/text()[1]: expected "one", got "two"',
      "/ul[1]/li[2]: missing <li>",
      "/h2[1]: expected <h2>, got <h3>",
      "/hr[1]: unexpected <hr>"
    ]);
  });

  test("aligns children so one missing element is one difference", () => {
    const result = compareHTML(
      "<p>a</p><figure><img src=x></figure><p>b</p><p>c</p>",
      "<p>a</p><p>b</p><p>c</p>"
    );
    expect(formatHTMLDifferences(result)).toBe("/figure[1]: missing <figure>");
  });

  test("pairs same-tag elements that differ inside", () => {
    const result = compareHTML(
      "<p>a</p><table><tr><td>x</td></tr></table>",
      "<table><tr><td>y</td></tr></table>"
    );
    expect(formatHTMLDifferences(result)).toBe(
      '/p[1]: missing <p>\n/table[1]/tbody[1]/tr[1]/td[1]/text()[1]: expected "x", got "y"'
    );
  });

  test("reports text where an element was expected", () => {
    const result = compareHTML("<li>text</li>", "<li><p>text</p></li>");
    expect(formatHTMLDifferences(result)).toBe('/li[1]/text()[1]: expected "text", got <p>');
  });

  test("stops at maxDifferences and returns an empty report when equal", () => {
    expect(
      compareHTML("<p>a</p><p>b</p><p>c</p>", "", { maxDifferences: 2 }).differences
    ).toHaveLength(2);
    const same = compareHTML("<p>a</p>", "<p>a</p>");
    expect(same).toEqual({ equal: true, differences: [] });
    expect(formatHTMLDifferences(same)).toBe("");
  });

  test("shortens long text in messages", () => {
    const long = "x".repeat(60);
    expect(formatHTMLDifferences(compareHTML(`<p>${long}</p>`, "<p>y</p>"))).toBe(
      `/p[1]/text()[1]: expected "${"x".repeat(40)}…", got "y"`
    );
  });
});

describe("normalizeHTML", () => {
  test("writes one canonical spelling", () => {
    expect(
      normalizeHTML(
        '<P Style="padding:1px;color:RED" class="b a" id=x>a &amp; &lt;b&gt;&nbsp;<br/><img alt=\'"q"\' src=y></P>\n'
      )
    ).toBe(
      '<p class="a b" id="x" style="color: red; padding-bottom: 1px; padding-left: 1px; padding-right: 1px; padding-top: 1px">a &amp; &lt;b&gt;&nbsp;<br><img alt="&quot;q&quot;" src="y"></p>'
    );
    expect(normalizeHTML('<ol reversed="reversed"><li>x</li></ol>')).toBe(
      "<ol reversed><li>x</li></ol>"
    );
  });

  test("equal normalized forms mean equivalent HTML", () => {
    const a = '<td style="border:1px solid red">x</td>';
    const b = '<td style="border-width:1px;border-style:solid;border-color:red">x</td>';
    expect(normalizeHTML(a)).toBe(normalizeHTML(b));
    expect(equal(a, b)).toBe(true);
  });
});
