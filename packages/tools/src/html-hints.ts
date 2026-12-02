import { DOMSerializer, type Node as DocNode, type Schema } from "prosemirror-model";

/**
 * Output hints a node spec can carry as `lexionHTML`, honored by every HTML writer in this
 * package (`toHTML`, `renderHTML`, `generateHTML`). They change only the HTML, never the
 * document or the editor's DOM.
 */
export interface LexionHTMLHints {
  /**
   * When the node holds exactly one `paragraph` that renders without attributes, write the
   * paragraph's content directly (`<td>text</td>` instead of `<td><p>text</p></td>`).
   */
  readonly unwrapSingleParagraph?: boolean;
  /**
   * With `unwrapSingleParagraph`: node types that may follow the paragraph, such as nested
   * lists (`<li>text<ul>…</ul></li>`). They are written after the paragraph's content.
   */
  readonly paragraphFollowers?: readonly string[];
  /**
   * For a table whose content hole is inside a section (`["table", ["tbody", 0]]`): leading
   * rows made only of header cells (`tableRole: "header_cell"`) go in a `<thead>` before it.
   */
  readonly headerRowsInThead?: boolean;
}

export const htmlHints = (node: DocNode): LexionHTMLHints =>
  ((node.type.spec as { lexionHTML?: LexionHTMLHints }).lexionHTML ?? {}) as LexionHTMLHints;

/**
 * The node's only child when it is a paragraph, else `null`. With `followers`, the paragraph
 * may be followed by nodes of those types (and no other paragraph).
 */
export const soleParagraph = (node: DocNode, followers: readonly string[] = []): DocNode | null => {
  const child = node.firstChild;
  if (!child || child.type.name !== "paragraph" || !child.type.spec.toDOM) {
    return null;
  }
  for (let index = 1; index < node.childCount; index += 1) {
    if (!followers.includes(node.child(index).type.name)) {
      return null;
    }
  }
  return child;
};

const isHeaderRow = (row: DocNode): boolean => {
  if (row.childCount === 0) {
    return false;
  }
  let headers = true;
  row.forEach((cell) => {
    headers &&= cell.type.spec["tableRole"] === "header_cell";
  });
  return headers;
};

/** How many rows at the start of `table` are made only of header cells. */
export const leadingHeaderRows = (table: DocNode): number => {
  let count = 0;
  while (count < table.childCount && isHeaderRow(table.child(count))) {
    count += 1;
  }
  return count;
};

/** Content offset in `table` after its first `rows` rows. */
export const rowsEnd = (table: DocNode, rows: number): number => {
  let offset = 0;
  for (let index = 0; index < rows; index += 1) {
    offset += table.child(index).nodeSize;
  }
  return offset;
};

/**
 * A `DOMSerializer` for `schema` that writes into `doc` and follows `lexionHTML` hints. Without
 * hints in the schema it is the plain `DOMSerializer.fromSchema(schema)`.
 */
export const createHTMLSerializer = (schema: Schema, doc: Document): DOMSerializer => {
  const base = DOMSerializer.fromSchema(schema);
  const hinted = Object.values(schema.nodes).filter((type) => {
    const hints = (type.spec as { lexionHTML?: LexionHTMLHints }).lexionHTML;
    return Boolean(hints?.unwrapSingleParagraph || hints?.headerRowsInThead);
  });
  if (hinted.length === 0) {
    return base;
  }
  const nodes = { ...base.nodes };
  const serializer = new DOMSerializer(nodes, base.marks);
  const options = { document: doc };
  for (const type of hinted) {
    const render = base.nodes[type.name];
    if (!render) {
      continue;
    }
    nodes[type.name] = (node) => {
      const { dom, contentDOM } = DOMSerializer.renderSpec(doc, render(node));
      if (!contentDOM) {
        return { dom };
      }
      const hints = htmlHints(node);
      const paragraph = hints.unwrapSingleParagraph
        ? soleParagraph(node, hints.paragraphFollowers)
        : null;
      const paragraphRender = paragraph && base.nodes[paragraph.type.name];
      if (paragraph && paragraphRender) {
        const rendered = DOMSerializer.renderSpec(doc, paragraphRender(paragraph));
        if (
          rendered.contentDOM === rendered.dom &&
          (rendered.dom as Element).attributes.length === 0
        ) {
          serializer.serializeFragment(paragraph.content, options, contentDOM);
          if (node.childCount > 1) {
            serializer.serializeFragment(node.content.cut(paragraph.nodeSize), options, contentDOM);
          }
          return { dom };
        }
      }
      const headerRows = hints.headerRowsInThead ? leadingHeaderRows(node) : 0;
      const section = contentDOM.parentNode;
      if (headerRows === 0 || !section || contentDOM === dom) {
        serializer.serializeFragment(node.content, options, contentDOM);
        return { dom };
      }
      const head = doc.createElement("thead");
      serializer.serializeFragment(node.content.cut(0, rowsEnd(node, headerRows)), options, head);
      section.insertBefore(head, contentDOM);
      if (headerRows < node.childCount) {
        serializer.serializeFragment(
          node.content.cut(rowsEnd(node, headerRows)),
          options,
          contentDOM
        );
      } else {
        section.removeChild(contentDOM);
      }
      return { dom };
    };
  }
  return serializer;
};
