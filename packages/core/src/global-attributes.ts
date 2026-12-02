import type {
  Attrs,
  AttributeSpec,
  DOMOutputSpec,
  MarkSpec,
  Mark as DocMark,
  Node as DocNode,
  NodeSpec,
  ParseRule,
  TagParseRule,
  Schema
} from "prosemirror-model";

import { parseStyle } from "./css.js";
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

/** Class lists joined without repeats. */
const mergeClasses = (existing: string, extra: string): string => {
  const names = existing.split(/\s+/).filter(Boolean);
  for (const name of extra.split(/\s+/)) {
    if (name && !names.includes(name)) {
      names.push(name);
    }
  }
  return names.join(" ");
};

/**
 * Style texts joined. When both set a property, `extra` wins (`keepExisting`: the existing
 * one stays), and the declarations are rewritten without the repeat.
 */
const mergeStyles = (existing: string, extra: string, keepExisting: boolean): string => {
  const before = parseStyle(existing);
  const added = parseStyle(extra);
  const overlaps = added.some(([property]) => before.some(([other]) => other === property));
  if (!overlaps) {
    return `${existing}; ${extra}`;
  }
  const declarations = new Map(before);
  for (const [property, value] of added) {
    if (!keepExisting || !declarations.has(property)) {
      declarations.delete(property);
      declarations.set(property, value);
    }
  }
  return [...declarations].map(([property, value]) => `${property}: ${value}`).join("; ");
};

const mergeRendered = (
  target: Record<string, unknown>,
  extra: Readonly<Record<string, string>>,
  keepExisting = false
): Record<string, unknown> => {
  const merged: Record<string, unknown> = { ...target };
  for (const [name, value] of Object.entries(extra)) {
    const existing = merged[name];
    if ((name === "class" || name === "style") && typeof existing === "string" && existing) {
      merged[name] =
        name === "class"
          ? mergeClasses(existing, value)
          : mergeStyles(existing, value, keepExisting);
    } else if (!keepExisting || existing === undefined || existing === null) {
      merged[name] = value;
    }
  }
  return merged;
};

interface RenderedAttributes {
  readonly rendered: Record<string, string>;
  /** From attributes with `keepExisting`: merged last, never replacing a value. */
  readonly fallback: Record<string, string>;
}

const renderAttributes = (
  entries: AttributeEntries,
  attrs: Readonly<AttrRecord>
): RenderedAttributes => {
  let rendered: Record<string, string> = {};
  let fallback: Record<string, string> = {};
  for (const [name, attribute] of entries) {
    const extra = attribute.renderDOM?.(attrs[name], attrs);
    if (!extra) {
      continue;
    }
    if (attribute.keepExisting) {
      fallback = mergeRendered(fallback, extra) as Record<string, string>;
    } else {
      rendered = mergeRendered(rendered, extra) as Record<string, string>;
    }
  }
  return { rendered, fallback };
};

const mergeOutput = (output: DOMOutputSpec, { rendered, fallback }: RenderedAttributes) =>
  mergeDOMOutputAttributes(mergeDOMOutputAttributes(output, rendered), fallback, {
    keepExisting: true
  });

/**
 * Merges DOM attributes into a `toDOM` result: into the attributes object of an array spec
 * (inserting one when missing) or onto a rendered element. `class` and `style` are appended
 * to existing values (without repeating a class or a property: the new value wins); other
 * attributes are replaced. With `keepExisting`, existing values always win: attributes and
 * style properties already set stay as they are.
 */
export const mergeDOMOutputAttributes = (
  output: DOMOutputSpec,
  rendered: Readonly<Record<string, string>>,
  { keepExisting = false }: { readonly keepExisting?: boolean } = {}
): DOMOutputSpec => {
  if (Object.keys(rendered).length === 0) {
    return output;
  }

  if (Array.isArray(output)) {
    const [tag, second, ...rest] = output as unknown as [string, ...unknown[]];
    if (isPlainAttrs(second)) {
      return [
        tag,
        mergeRendered(second, rendered, keepExisting),
        ...rest
      ] as unknown as DOMOutputSpec;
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
        String(mergeRendered({ [name]: existing }, { [name]: value }, keepExisting)[name])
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
          toDOM: (node: DocNode) => mergeOutput(toDOM(node), renderAttributes(entries, node.attrs))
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
            mergeOutput(toDOM(mark, inline), renderAttributes(entries, mark.attrs))
        }
      : {})
  };
};

/** The schema being composed, set once it exists (parse rules run only after that). */
export interface SchemaBinding {
  schema: Schema | null;
}

/** The attributes of a rendered `toDOM` result (array spec or element). */
const renderedAttributesOf = (output: DOMOutputSpec): Record<string, string> => {
  const result: Record<string, string> = {};
  if (Array.isArray(output)) {
    const second = (output as unknown[])[1];
    if (isPlainAttrs(second)) {
      for (const [name, value] of Object.entries(second)) {
        if (value !== null && value !== undefined) {
          result[name] = String(value);
        }
      }
    }
    return result;
  }
  const element =
    typeof output === "object" && output !== null && "dom" in output ? output.dom : output;
  const named = element as unknown as {
    getAttributeNames?: () => string[];
    getAttribute: (name: string) => string | null;
  };
  for (const name of named.getAttributeNames?.() ?? []) {
    result[name] = named.getAttribute(name) ?? "";
  }
  return result;
};

/**
 * Wraps the parse rules of a node or mark type so attributes with `prune` drop what the type
 * renders without them (its own attributes and the other global attributes), once all
 * attributes are parsed.
 */
export const applyAttributePruning = <Spec extends NodeSpec | MarkSpec>(
  kind: "node" | "mark",
  typeName: string,
  spec: Spec,
  entries: AttributeEntries,
  binding: SchemaBinding
): Spec => {
  const pruned = entries.filter(([, attribute]) => attribute.prune);
  if (pruned.length === 0 || !spec.parseDOM) {
    return spec;
  }
  const renderWith = (attrs: Attrs): Record<string, string> | null => {
    const schema = binding.schema;
    try {
      if (kind === "node") {
        const type = schema?.nodes[typeName];
        return type?.spec.toDOM ? renderedAttributesOf(type.spec.toDOM(type.create(attrs))) : null;
      }
      const type = schema?.marks[typeName];
      return type?.spec.toDOM
        ? renderedAttributesOf(type.spec.toDOM(type.create(attrs), true))
        : null;
    } catch {
      return null;
    }
  };
  const parseDOM = (spec.parseDOM as readonly ParseRule[]).map((rule) => {
    if (!isTagRule(rule)) {
      return rule;
    }
    const getAttrs = rule.getAttrs;
    const staticAttrs = rule.attrs;
    return {
      ...rule,
      getAttrs: (element: HTMLElement) => {
        const base = getAttrs ? getAttrs(element) : staticAttrs;
        if (!base) {
          return base ?? null;
        }
        const attrs: AttrRecord = { ...base };
        for (const [name, attribute] of pruned) {
          if (attrs[name] === undefined || attrs[name] === null) {
            continue;
          }
          const rendered = renderWith({ ...attrs, [name]: attribute.default ?? null });
          if (rendered) {
            attrs[name] = attribute.prune?.(attrs[name], rendered) ?? null;
          }
        }
        return attrs;
      }
    };
  });
  return { ...spec, parseDOM };
};
