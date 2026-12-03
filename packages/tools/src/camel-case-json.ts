import type { JSONDocument, LexionEditor } from "@lexion-rte/core";
import type { Schema } from "prosemirror-model";

/**
 * camelCase node name → Lexion node name, for the nodes whose names differ. camelCase JSON is the
 * ProseMirror JSON shape several editors use: camelCase node types (`bulletList`, `codeBlock`…),
 * `bold` / `italic` marks and `orderedList.start`.
 */
export const camelCaseNodeNames: Readonly<Record<string, string>> = {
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

/** camelCase JSON mark name → Lexion mark name, for the marks whose names differ. */
export const camelCaseMarkNames: Readonly<Record<string, string>> = {
  bold: "strong",
  italic: "em"
};

/** Per Lexion type name: camelCase JSON attribute name → Lexion attribute name. */
export const camelCaseAttributeNames: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  ordered_list: { start: "order" }
};

export interface CamelCaseJSONOptions {
  /**
   * The Lexion schema (`editor.schema`). With it, names the schema already has are kept (a
   * custom `codeBlock` node keeps its name), and attributes the target type does not declare
   * (an image `width`, a link `target`…) are dropped.
   */
  readonly schema?: Schema;
  /** Extra camelCase → Lexion node names; they win over `camelCaseNodeNames`. */
  readonly nodes?: Readonly<Record<string, string>>;
  /** Extra camelCase → Lexion mark names; they win over `camelCaseMarkNames`. */
  readonly marks?: Readonly<Record<string, string>>;
  /** Extra attribute renames per Lexion type name; they win over `camelCaseAttributeNames`. */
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

const mappingFor = (options: CamelCaseJSONOptions, direction: Mapping["direction"]): Mapping => {
  const nodes = { ...camelCaseNodeNames, ...options.nodes };
  const marks = { ...camelCaseMarkNames, ...options.marks };
  const attributes: Record<string, NameMap> = { ...camelCaseAttributeNames };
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
 * custom types with camelCase names keep working.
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
 * camelCase JSON → Lexion JSON: renames camelCase node types
 * (`bulletList` → `bullet_list`…), `bold`/`italic` → `strong`/`em` and `orderedList.start` →
 * `ordered_list.order`. Types and attributes without a mapping are kept as they are. The input
 * is not modified.
 */
export const fromCamelCaseJSON = (
  json: unknown,
  options: CamelCaseJSONOptions = {}
): JSONDocument => convertNode(json, mappingFor(options, "import")) as JSONDocument;

/**
 * Lexion JSON → camelCase JSON: the reverse of `fromCamelCaseJSON` (same `nodes` / `marks` /
 * `attributes` options, inverted; `schema` is not used). Attributes are kept as they are.
 */
export const toCamelCaseJSON = (
  json: JSONDocument,
  options: Omit<CamelCaseJSONOptions, "schema"> = {}
): JSONRecord => convertNode(json, mappingFor(options, "export")) as JSONRecord;

/** Loads camelCase JSON into the editor (`fromCamelCaseJSON` with the editor's schema). */
export const setCamelCaseJSON = (
  editor: LexionEditor,
  json: unknown,
  options: Omit<CamelCaseJSONOptions, "schema"> = {}
): void => {
  editor.setJSON(fromCamelCaseJSON(json, { ...options, schema: editor.schema }));
};

/** The editor's document as camelCase JSON. */
export const getCamelCaseJSON = (
  editor: LexionEditor,
  options: Omit<CamelCaseJSONOptions, "schema"> = {}
): JSONRecord => toCamelCaseJSON(editor.getJSON(), options);

// Names before 0.3. Removed before 1.0.
/** @deprecated Use `camelCaseNodeNames`. */
export const tiptapNodeNames = camelCaseNodeNames;
/** @deprecated Use `camelCaseMarkNames`. */
export const tiptapMarkNames = camelCaseMarkNames;
/** @deprecated Use `camelCaseAttributeNames`. */
export const tiptapAttributeNames = camelCaseAttributeNames;
/** @deprecated Use `CamelCaseJSONOptions`. */
export type TiptapJSONOptions = CamelCaseJSONOptions;
/** @deprecated Use `fromCamelCaseJSON`. */
export const fromTiptapJSON = fromCamelCaseJSON;
/** @deprecated Use `toCamelCaseJSON`. */
export const toTiptapJSON = toCamelCaseJSON;
/** @deprecated Use `setCamelCaseJSON`. */
export const setTiptapJSON = setCamelCaseJSON;
/** @deprecated Use `getCamelCaseJSON`. */
export const getTiptapJSON = getCamelCaseJSON;
