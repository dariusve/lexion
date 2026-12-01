import type {
  AttributeSpec,
  DOMOutputSpec,
  MarkSpec,
  Mark as DocMark,
  Node as DocNode,
  NodeSpec,
  ParseRule,
  TagParseRule
} from "prosemirror-model";

import type { LexionGlobalAttribute } from "./types.js";

type AttributeEntries = ReadonlyArray<readonly [string, LexionGlobalAttribute]>;
type AttrRecord = Record<string, unknown>;

/** The element methods used here (core is compiled without the DOM lib). */
interface AttributeTarget {
  getAttribute(name: string): string | null;
  setAttribute(name: string, value: string): void;
}

const isTagRule = (rule: ParseRule): rule is TagParseRule => "tag" in rule;

const isPlainAttrs = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" &&
  value !== null &&
  !Array.isArray(value) &&
  !("nodeType" in value) &&
  !("dom" in value);

const mergeRendered = (
  target: Record<string, unknown>,
  extra: Readonly<Record<string, string>>
): Record<string, unknown> => {
  const merged: Record<string, unknown> = { ...target };
  for (const [name, value] of Object.entries(extra)) {
    const existing = merged[name];
    if ((name === "class" || name === "style") && typeof existing === "string" && existing) {
      merged[name] = name === "class" ? `${existing} ${value}` : `${existing}; ${value}`;
    } else {
      merged[name] = value;
    }
  }
  return merged;
};

const renderAttributes = (
  entries: AttributeEntries,
  attrs: Readonly<AttrRecord>
): Record<string, string> => {
  let rendered: Record<string, string> = {};
  for (const [name, attribute] of entries) {
    const extra = attribute.renderDOM?.(attrs[name], attrs);
    if (extra) {
      rendered = mergeRendered(rendered, extra) as Record<string, string>;
    }
  }
  return rendered;
};

/**
 * Merges DOM attributes into a `toDOM` result: into the attributes object of an array spec
 * (inserting one when missing) or onto a rendered element. `class` and `style` are appended
 * to existing values; other attributes are replaced.
 */
export const mergeDOMOutputAttributes = (
  output: DOMOutputSpec,
  rendered: Readonly<Record<string, string>>
): DOMOutputSpec => {
  if (Object.keys(rendered).length === 0) {
    return output;
  }

  if (Array.isArray(output)) {
    const [tag, second, ...rest] = output as unknown as [string, ...unknown[]];
    if (isPlainAttrs(second)) {
      return [tag, mergeRendered(second, rendered), ...rest] as unknown as DOMOutputSpec;
    }
    const tail = second === undefined ? rest : [second, ...rest];
    return [tag, { ...rendered }, ...tail] as unknown as DOMOutputSpec;
  }

  const element =
    typeof output === "object" && output !== null && "dom" in output ? output.dom : output;
  if (typeof element === "object" && element !== null && "setAttribute" in element) {
    const target = element as unknown as AttributeTarget;
    for (const [name, value] of Object.entries(rendered)) {
      const existing = target.getAttribute(name) ?? undefined;
      target.setAttribute(
        name,
        String(mergeRendered({ [name]: existing }, { [name]: value })[name])
      );
    }
  }
  return output;
};

const wrapParseRules = (rules: readonly ParseRule[], entries: AttributeEntries): ParseRule[] =>
  rules.map((rule) => {
    if (!isTagRule(rule)) {
      return rule;
    }
    const getAttrs = rule.getAttrs;
    const staticAttrs = rule.attrs;
    return {
      ...rule,
      getAttrs: (element: HTMLElement) => {
        const base = getAttrs ? getAttrs(element) : staticAttrs;
        if (base === false) {
          return false;
        }
        const attrs: AttrRecord = { ...(base ?? {}) };
        for (const [name, attribute] of entries) {
          const value = attribute.parseDOM?.(element);
          if (value !== undefined) {
            attrs[name] = value;
          }
        }
        return attrs;
      }
    };
  });

const addAttributeSpecs = (
  typeName: string,
  attrs: Readonly<Record<string, AttributeSpec>> | undefined,
  entries: AttributeEntries,
  owner: string
): Record<string, AttributeSpec> => {
  const next: Record<string, AttributeSpec> = { ...(attrs ?? {}) };
  for (const [name, attribute] of entries) {
    if (name in next) {
      throw new Error(
        `Extension "${owner}" adds global attribute "${name}" to "${typeName}", which already has it`
      );
    }
    next[name] = { default: attribute.default ?? null };
  }
  return next;
};

/** Returns `spec` with the global attributes added to its attrs, parse rules and `toDOM`. */
export const applyGlobalAttributesToNode = (
  typeName: string,
  spec: NodeSpec,
  entries: AttributeEntries,
  owner: string
): NodeSpec => {
  const toDOM = spec.toDOM;
  return {
    ...spec,
    attrs: addAttributeSpecs(typeName, spec.attrs, entries, owner),
    ...(spec.parseDOM
      ? { parseDOM: wrapParseRules(spec.parseDOM, entries) as TagParseRule[] }
      : {}),
    ...(toDOM
      ? {
          toDOM: (node: DocNode) =>
            mergeDOMOutputAttributes(toDOM(node), renderAttributes(entries, node.attrs))
        }
      : {})
  };
};

export const applyGlobalAttributesToMark = (
  typeName: string,
  spec: MarkSpec,
  entries: AttributeEntries,
  owner: string
): MarkSpec => {
  const toDOM = spec.toDOM;
  return {
    ...spec,
    attrs: addAttributeSpecs(typeName, spec.attrs, entries, owner),
    ...(spec.parseDOM ? { parseDOM: wrapParseRules(spec.parseDOM, entries) as ParseRule[] } : {}),
    ...(toDOM
      ? {
          toDOM: (mark: DocMark, inline: boolean) =>
            mergeDOMOutputAttributes(toDOM(mark, inline), renderAttributes(entries, mark.attrs))
        }
      : {})
  };
};
