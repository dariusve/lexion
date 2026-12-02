import { describe, expect, test } from "vitest";
import { DOMParser as PMDOMParser } from "prosemirror-model";

import {
  Extension,
  Node,
  composeSchema,
  mergeDOMOutputAttributes,
  type LexionGlobalAttribute
} from "@lexion-rte/core";

const Box = Node.create({
  name: "box",
  spec: () => ({
    group: "block",
    content: "inline*",
    attrs: { tone: { default: null } },
    parseDOM: [
      { tag: "div.box", getAttrs: (dom: HTMLElement) => ({ tone: dom.getAttribute("data-tone") }) }
    ],
    toDOM: (node) => [
      "div",
      {
        class: "box",
        ...(node.attrs["tone"] ? { "data-tone": node.attrs["tone"], style: "color: red" } : {})
      },
      0
    ]
  })
});

const attribute = (name: string, global: LexionGlobalAttribute) =>
  Extension.create({
    name,
    addGlobalAttributes: () => [{ types: ["box"], attributes: { [name]: global } }]
  });

/** Stores the element's whole class / style / data-tone, like a catch-all would. */
const catchAll = (keepExisting: boolean, prune: boolean) =>
  attribute("extra", {
    keepExisting,
    parseDOM: (element) => ({
      class: element.getAttribute("class") ?? "",
      style: element.getAttribute("style") ?? "",
      tone: element.getAttribute("data-tone") ?? ""
    }),
    renderDOM: (value) => {
      const extra = value as { class: string; style: string; tone: string } | null;
      return extra
        ? {
            ...(extra.class ? { class: extra.class } : {}),
            ...(extra.style ? { style: extra.style } : {}),
            ...(extra.tone ? { "data-tone": extra.tone } : {})
          }
        : null;
    },
    ...(prune
      ? {
          prune: (value, rendered) => {
            const extra = value as { class: string; style: string; tone: string };
            return {
              class: extra.class
                .split(" ")
                .filter((name) => !(rendered["class"] ?? "").split(" ").includes(name))
                .join(" "),
              style: rendered["style"] ? "" : extra.style,
              tone: "data-tone" in rendered ? "" : extra.tone
            };
          }
        }
      : {})
  });

describe("mergeDOMOutputAttributes", () => {
  test("classes are not repeated; a repeated style property takes the new value", () => {
    expect(
      mergeDOMOutputAttributes(["p", { class: "a b", style: "color: red; margin: 0" }, 0], {
        class: "b c",
        style: "color: blue"
      })
    ).toEqual(["p", { class: "a b c", style: "margin: 0; color: blue" }, 0]);
  });

  test("keepExisting never replaces values", () => {
    expect(
      mergeDOMOutputAttributes(
        ["p", { class: "a", style: "color: red", title: "own" }, 0],
        { class: "a z", style: "color: blue; margin: 0", title: "extra", lang: "en" },
        { keepExisting: true }
      )
    ).toEqual(["p", { class: "a z", style: "color: red; margin: 0", title: "own", lang: "en" }, 0]);
  });

  test("without overlaps styles are appended as before", () => {
    expect(
      mergeDOMOutputAttributes(["p", { style: "color: red" }, 0], { style: "margin: 0" })
    ).toEqual(["p", { style: "color: red; margin: 0" }, 0]);
  });
});

describe("keepExisting and prune", () => {
  const parseBox = (html: string, extensions: Parameters<typeof composeSchema>[0]) => {
    const schema = composeSchema(extensions);
    const container = document.createElement("div");
    container.innerHTML = html;
    const doc = PMDOMParser.fromSchema(schema).parse(container);
    return { schema, box: doc.firstChild };
  };

  test("a keepExisting attribute does not override the node's own output", () => {
    const { schema, box } = parseBox(`<div class="box" data-tone="x">t</div>`, [
      Box,
      catchAll(true, false)
    ]);
    const spec = schema.nodes["box"]?.spec.toDOM?.(box!);
    expect(spec).toEqual(["div", { class: "box", "data-tone": "x", style: "color: red" }, 0]);
  });

  test("prune drops what the node renders anyway, after every attribute is parsed", () => {
    const { box } = parseBox(`<div class="box extra" data-tone="x" style="color: red">t</div>`, [
      Box,
      catchAll(true, true)
    ]);
    expect(box?.attrs["extra"]).toEqual({ class: "extra", style: "", tone: "" });
  });

  test("without prune the whole value is kept", () => {
    const { box } = parseBox(`<div class="box extra" data-tone="x">t</div>`, [
      Box,
      catchAll(true, false)
    ]);
    expect(box?.attrs["extra"]).toEqual({ class: "box extra", style: "", tone: "x" });
  });
});
