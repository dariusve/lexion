import {
  Fragment,
  type Mark,
  type MarkType,
  type Node as DocNode,
  type NodeType,
  type Schema
} from "prosemirror-model";

import { parseJSONDocument } from "./document.js";
import type { JSONDocument } from "./types.js";

/** One thing `repairJSONDocument` changed, with where it was (`content[1].content[0]`). */
export interface ContentProblem {
  readonly path: string;
  readonly message: string;
}

export interface RepairResult {
  /** A valid document of the schema. */
  readonly doc: DocNode;
  /** What was dropped, unwrapped, wrapped or filled in; empty when the input was valid. */
  readonly problems: readonly ContentProblem[];
}

interface AttributeLike {
  readonly hasDefault: boolean;
  readonly validate?: (value: unknown) => void;
}

type AttributeMap = Readonly<Record<string, AttributeLike>>;

// `NodeType.attrs` / `MarkType.attrs` hold the attribute specs with their compiled `validate`.
const attributesOf = (type: NodeType | MarkType): AttributeMap =>
  (type as unknown as { attrs: AttributeMap }).attrs;

const join = (path: string, part: string): string => (path ? `${path}.${part}` : part);

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

class Repairer {
  public readonly problems: ContentProblem[] = [];

  public constructor(private readonly schema: Schema) {}

  private report(path: string, message: string): void {
    this.problems.push({ path: path || "(root)", message });
  }

  /** Known, valid attributes; `null` when a required attribute is missing or invalid. */
  private attrs(
    type: NodeType | MarkType,
    raw: unknown,
    path: string
  ): Record<string, unknown> | null {
    const specs = attributesOf(type);
    const result: Record<string, unknown> = {};
    if (raw !== undefined && raw !== null && !isRecord(raw)) {
      this.report(path, `invalid attrs on "${type.name}"`);
    }
    for (const [name, value] of Object.entries(isRecord(raw) ? raw : {})) {
      const spec = specs[name];
      if (!spec) {
        this.report(path, `unknown attribute "${name}" on "${type.name}" dropped`);
        continue;
      }
      try {
        spec.validate?.(value);
        result[name] = value;
      } catch {
        this.report(path, `invalid attribute "${name}" on "${type.name}" reset to its default`);
      }
    }
    for (const [name, spec] of Object.entries(specs)) {
      if (!(name in result) && !spec.hasDefault) {
        this.report(path, `required attribute "${name}" missing on "${type.name}"`);
        return null;
      }
    }
    return result;
  }

  private marks(raw: unknown, path: string): Mark[] {
    if (raw === undefined) {
      return [];
    }
    if (!Array.isArray(raw)) {
      this.report(path, "invalid marks dropped");
      return [];
    }
    let marks: readonly Mark[] = [];
    raw.forEach((item: unknown, index) => {
      const markPath = join(path, `marks[${index}]`);
      const typeName = isRecord(item) ? item["type"] : undefined;
      const type = typeof typeName === "string" ? this.schema.marks[typeName] : undefined;
      if (!type) {
        this.report(markPath, `unknown mark "${String(typeName)}" dropped`);
        return;
      }
      const attrs = this.attrs(type, (item as Record<string, unknown>)["attrs"], markPath);
      if (attrs) {
        marks = type.create(attrs).addToSet(marks);
      }
    });
    return [...marks];
  }

  /** Repairs one JSON node into zero or more nodes (unknown wrappers are unwrapped). */
  public node(raw: unknown, path: string): DocNode[] {
    if (!isRecord(raw) || typeof raw["type"] !== "string") {
      this.report(path, "not a node, dropped");
      return [];
    }
    const typeName = raw["type"];
    if (typeName === "text") {
      const text = raw["text"];
      if (typeof text !== "string" || text.length === 0) {
        this.report(path, "empty or invalid text dropped");
        return [];
      }
      return [this.schema.text(text, this.marks(raw["marks"], path))];
    }
    const children = this.children(raw["content"], path);
    const type = this.schema.nodes[typeName];
    if (!type) {
      this.report(path, `unknown node "${typeName}" ${children.length ? "unwrapped" : "dropped"}`);
      return children;
    }
    const attrs = this.attrs(type, raw["attrs"], path);
    if (!attrs) {
      this.report(path, `"${typeName}" ${children.length ? "unwrapped" : "dropped"}`);
      return children;
    }
    const content = this.fit(type, children, path);
    if (!content) {
      this.report(path, `"${typeName}" cannot hold its content; unwrapped`);
      return children;
    }
    const marks = this.marks(raw["marks"], path);
    return [type.create(attrs, content, marks)];
  }

  public children(raw: unknown, path: string): DocNode[] {
    if (raw === undefined) {
      return [];
    }
    if (!Array.isArray(raw)) {
      this.report(path, "invalid content dropped");
      return [];
    }
    return raw.flatMap((child: unknown, index) =>
      this.node(child, join(path, `content[${index}]`))
    );
  }

  /** Arranges `nodes` into valid content for `type`; `null` when that is impossible. */
  public fit(type: NodeType, nodes: readonly DocNode[], path: string): Fragment | null {
    const queue = [...nodes];
    const output: DocNode[] = [];
    let match = type.contentMatch;

    while (queue.length > 0) {
      const child = queue.shift()!;
      const fitted = child.mark(type.allowedMarks(child.marks));
      if (fitted.marks.length !== child.marks.length) {
        this.report(path, `marks not allowed in "${type.name}" dropped`);
      }
      const next = match.matchType(fitted.type);
      if (next) {
        output.push(fitted);
        match = next;
        continue;
      }
      const wrapping = match.findWrapping(fitted.type);
      if (wrapping && wrapping.length > 0) {
        // Wrap this node and the following ones that fit the same wrapper (e.g. a run of
        // inline nodes into one paragraph).
        const innerType = wrapping[wrapping.length - 1]!;
        const run: DocNode[] = [fitted];
        let innerMatch = innerType.contentMatch.matchType(fitted.type);
        while (innerMatch && queue.length > 0) {
          const following = queue[0]!;
          const after = innerMatch.matchType(following.type);
          if (!after || !innerType.allowsMarks(following.marks)) {
            break;
          }
          run.push(queue.shift()!);
          innerMatch = after;
        }
        let wrapped: DocNode | null = innerType.createAndFill(null, run);
        for (let index = wrapping.length - 2; wrapped && index >= 0; index -= 1) {
          wrapped = wrapping[index]!.createAndFill(null, wrapped);
        }
        const afterWrap = wrapped ? match.matchType(wrapped.type) : null;
        if (wrapped && afterWrap) {
          this.report(
            path,
            `"${fitted.type.name}" wrapped in "${wrapping.map((t) => t.name).join(" > ")}"`
          );
          output.push(wrapped);
          match = afterWrap;
          continue;
        }
      }
      if (!fitted.isLeaf && fitted.childCount > 0) {
        this.report(path, `"${fitted.type.name}" not allowed in "${type.name}"; unwrapped`);
        const inner: DocNode[] = [];
        fitted.forEach((node) => inner.push(node));
        queue.unshift(...inner);
        continue;
      }
      this.report(path, `"${fitted.type.name}" not allowed in "${type.name}"; dropped`);
    }

    const fill = match.fillBefore(Fragment.empty, true);
    if (!fill) {
      return null;
    }
    if (fill.size > 0) {
      this.report(path, `required content added to "${type.name}"`);
    }
    return Fragment.fromArray(output).append(fill);
  }
}

/**
 * Turns any JSON into a valid document of `schema`, never throwing: unknown nodes are
 * unwrapped (or dropped when empty), unknown marks and invalid attributes dropped, content
 * that does not fit is wrapped (stray text gets a paragraph), unwrapped or dropped, and
 * required content is filled in. `problems` lists every change.
 */
export const repairJSONDocument = (schema: Schema, document: unknown): RepairResult => {
  const repairer = new Repairer(schema);
  const top = schema.topNodeType;
  let children: DocNode[];
  if (isRecord(document) && document["type"] === top.name) {
    children = repairer.children(document["content"], "");
  } else {
    repairer.problems.push({ path: "(root)", message: `top-level node is not "${top.name}"` });
    children = repairer.node(document, "");
  }
  const content = repairer.fit(top, children, "") ?? Fragment.empty;
  let doc = top.create(null, content);
  try {
    doc.check();
  } catch {
    doc = top.createAndFill() ?? top.create();
    repairer.problems.push({ path: "(root)", message: "content could not be repaired; emptied" });
  }
  return { doc, problems: repairer.problems };
};

/** Whether `document` is valid JSON for `schema` (what `parseJSONDocument` accepts). */
export const isValidJSONDocument = (schema: Schema, document: JSONDocument): boolean => {
  try {
    parseJSONDocument(schema, document);
    return true;
  } catch {
    return false;
  }
};
