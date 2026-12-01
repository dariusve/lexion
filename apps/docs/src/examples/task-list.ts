import { StarterKit, TaskItem, TaskList } from "@lexion-rte/starter-kit";

import { createDemo, doc, p, type Demo } from "./demo.js";

const task = (text: string, checked: boolean) => ({
  type: "task_item",
  attrs: { checked },
  content: [p(text)]
});

export const mount = (host: HTMLElement): Demo => {
  const demo = createDemo(host, {
    extensions: [StarterKit, TaskList, TaskItem],
    outputs: ["json", "markdown"],
    doc: doc(
      { type: "task_list", content: [task("Write the docs", true), task("Ship it", false)] },
      p("Type [ ] or [x] and a space to start a task list. Tab / Shift-Tab nest items.")
    )
  });
  demo.button("Toggle task list", () => demo.editor.commands.toggleTaskList());
  return demo;
};
