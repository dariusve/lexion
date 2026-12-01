import type { JSONDocument, LexionEditor } from "@lexion-rte/core";
import type { Schema } from "prosemirror-model";

/** Tiptap node name → Lexion node name, for the nodes whose names differ. */
export const tiptapNodeNames: Readonly<Record<string, string>> = {
  bulletList: "bullet_list",
  orderedList: "ordered_list",
  listItem: "list_item",
  codeBlock: "code_block",
  hardBreak: "hard_break",
  horizontalRule: "horizontal_rule",
  taskList: "task_list",
  taskItem: "task_item",
  tableRow: "table_row",
  tableHeader: "table_header",
  tableCell: "table_cell"
};

/** Tiptap mark name → Lexion mark name, for the marks whose names differ. */
export const tiptapMarkNames: Readonly<Record<string, string>> = {
  bold: "strong",
  italic: "em"
};

/** Per Lexion type name: Tiptap attribute name → Lexion attribute name. */
export const tiptapAttributeNames: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  ordered_list: { start: "order" }
};

export interface TiptapJSONOptions {
  /**
   * The Lexion schema (`editor.schema`). With it, names the schema already has are kept (a
   * custom `codeBlock` node keeps its name), and attributes the target type does not declare
   * (Tiptap's image `width`, link `target`…) are dropped.
   */
  readonly schema?: Schema;
  /** Extra Tiptap → Lexion node names; they win over `tiptapNodeNames`. */
  readonly nodes?: Readonly<Record<string, string>>;
  /** Extra Tiptap → Lexion mark names; they win over `tiptapMarkNames`. */
  readonly marks?: Readonly<Record<string, string>>;
  /** Extra attribute renames per Lexion type name; they win over `tiptapAttributeNames`. */
  readonly attributes?: Readonly<Record<string, Readonly<Record<string, string>>>>;
}

type JSONRecord = Record<string, unknown>;
type NameMap = Readonly<Record<string, string>>;

interface Mapping {
  readonly nodes: NameMap;
  readonly marks: NameMap;
  /** Keyed by the Lexion type name; source attribute → target attribute. */
  readonly attributes: Readonly<Record<string, NameMap>>;
  /** Attribute renames are keyed by the Lexion name: the target on import, the source on export. */
  readonly direction: "import" | "export";
  readonly schema: Schema | undefined;
}

const isRecord = (value: unknown): value is JSONRecord =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const invert = (map: NameMap): Record<string, string> =>
  Object.fromEntries(Object.entries(map).map(([key, value]) => [value, key]));

const mappingFor = (options: TiptapJSONOptions, direction: Mapping["direction"]): Mapping => {
  const nodes = { ...tiptapNodeNames, ...options.nodes };
  const marks = { ...tiptapMarkNames, ...options.marks };
  const attributes: Record<string, NameMap> = { ...tiptapAttributeNames };
  for (const [type, renames] of Object.entries(options.attributes ?? {})) {
    attributes[type] = { ...attributes[type], ...renames };
  }
  return direction === "import"
    ? { nodes, marks, attributes, direction, schema: options.schema }
    : {
        nodes: invert(nodes),
        marks: invert(marks),
        attributes: Object.fromEntries(
          Object.entries(attributes).map(([type, renames]) => [type, invert(renames)])
        ),
        direction,
        // The schema describes Lexion types, so it only guides the import.
        schema: undefined
      };
};

/**
 * The target name of `name`. With a schema, names that are already types of it are kept, so
 * custom types named like Tiptap's keep working.
 */
const rename = (
  name: string,
  map: NameMap,
  known: ((name: string) => boolean) | undefined
): string => {
  const target = map[name];
  if (target === undefined || target === name) {
    return name;
  }
  if (known?.(name)) {
    return name;
  }
  return target;
};

const mapAttributes = (
  attrs: unknown,
  renames: NameMap | undefined,
  declared: Readonly<Record<string, unknown>> | undefined
): JSONRecord | undefined => {
  if (!isRecord(attrs)) {
    return undefined;
  }
  const result: JSONRecord = {};
  for (const [key, value] of Object.entries(attrs)) {
    const name = renames?.[key] ?? key;
    if (declared && !Object.hasOwn(declared, name)) {
      continue;
    }
    result[name] = value;
  }
  return result;
};

const withAttrs = (record: JSONRecord, attrs: JSONRecord | undefined): JSONRecord => {
  if (attrs && Object.keys(attrs).length > 0) {
    record["attrs"] = attrs;
  }
  return record;
};

const convertMark = (mark: unknown, mapping: Mapping): unknown => {
  if (!isRecord(mark) || typeof mark["type"] !== "string") {
    return mark;
  }
  const { schema } = mapping;
  const type = rename(
    mark["type"],
    mapping.marks,
    schema ? (name) => Object.hasOwn(schema.marks, name) : undefined
  );
  const lexionName = mapping.direction === "import" ? type : mark["type"];
  const declared = schema?.marks[type]?.spec.attrs;
  const { type: _type, attrs, ...rest } = mark;
  return withAttrs(
    { ...rest, type },
    mapAttributes(attrs, mapping.attributes[lexionName], declared)
  );
};

const convertNode = (node: unknown, mapping: Mapping): unknown => {
  if (!isRecord(node) || typeof node["type"] !== "string") {
    return node;
  }
  const { schema } = mapping;
  const type = rename(
    node["type"],
    mapping.nodes,
    schema ? (name) => Object.hasOwn(schema.nodes, name) : undefined
  );
  const lexionName = mapping.direction === "import" ? type : node["type"];
  const declared = schema?.nodes[type]?.spec.attrs;
  const { type: _type, attrs, content, marks, ...rest } = node;
  const result = withAttrs(
    { ...rest, type },
    mapAttributes(attrs, mapping.attributes[lexionName], declared)
  );
  if (Array.isArray(content)) {
    result["content"] = content.map((child) => convertNode(child, mapping));
  }
  if (Array.isArray(marks)) {
    result["marks"] = marks.map((mark) => convertMark(mark, mapping));
  }
  return result;
};

/**
 * Tiptap JSON (`editor.getJSON()` in Tiptap) → Lexion JSON: renames camelCase node types
 * (`bulletList` → `bullet_list`…), `bold`/`italic` → `strong`/`em` and `orderedList.start` →
 * `ordered_list.order`. Types and attributes without a mapping are kept as they are. The input
 * is not modified.
 */
export const fromTiptapJSON = (json: unknown, options: TiptapJSONOptions = {}): JSONDocument =>
  convertNode(json, mappingFor(options, "import")) as JSONDocument;

/**
 * Lexion JSON → Tiptap JSON: the reverse of `fromTiptapJSON` (same `nodes` / `marks` /
 * `attributes` options, inverted; `schema` is not used). Attributes are kept as they are.
 */
export const toTiptapJSON = (
  json: JSONDocument,
  options: Omit<TiptapJSONOptions, "schema"> = {}
): JSONRecord => convertNode(json, mappingFor(options, "export")) as JSONRecord;

/** Loads Tiptap JSON into the editor (`fromTiptapJSON` with the editor's schema). */
export const setTiptapJSON = (
  editor: LexionEditor,
  json: unknown,
  options: Omit<TiptapJSONOptions, "schema"> = {}
): void => {
  editor.setJSON(fromTiptapJSON(json, { ...options, schema: editor.schema }));
};

/** The editor's document as Tiptap JSON. */
export const getTiptapJSON = (
  editor: LexionEditor,
  options: Omit<TiptapJSONOptions, "schema"> = {}
): JSONRecord => toTiptapJSON(editor.getJSON(), options);
