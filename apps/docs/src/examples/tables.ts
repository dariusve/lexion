import { StarterKit, Table, TableCell, TableHeader, TableRow } from "@lexion-rte/starter-kit";
import { createTableToolbarItems } from "@lexion-rte/ui";

import { createDemo, doc, p, type Demo } from "./demo.js";

export const mount = (host: HTMLElement): Demo => {
  const demo = createDemo(host, {
    extensions: [StarterKit, Table, TableRow, TableHeader, TableCell],
    toolbar: createTableToolbarItems(),
    outputs: ["html", "markdown", "json"],
    doc: doc(
      p(
        "Insert a table from the Table menu. Tab moves between cells; drag column borders to resize."
      )
    )
  });
  demo.editor.commands.insertTable({ rows: 3, cols: 3, withHeaderRow: true });
  return demo;
};
