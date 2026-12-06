import Vue from "vue";

import type { ContentLossReport } from "@lexion-rte/tools";
import {
  DragHandle,
  createFontSizeToolbarItem,
  createStarterKitToolbarItems,
  injectLexionDragHandleStyles,
  ptFontSizes
} from "@lexion-rte/ui";
import { LexionEditorComponent } from "@lexion-rte/vue2";

import { extensions } from "./editor-config";

const initialHtml = [
  "<h2>Quarterly report</h2>",
  '<p>Select text to try the toolbar. <span style="font-size: 12pt; color: #c00000">Sizes in pt</span> and colors are kept.</p>',
  "<ul><li><p>Edit here, and the HTML below follows</p></li><li><p>Change the HTML from the parent with the buttons</p></li></ul>",
  "<p>Drag a block by the handle on its left to move it.</p>"
].join("");

/** HTML with a `<details>` element the configuration does not know: it is reported as lost. */
const unsupportedHtml =
  "<p>Pasted from another system.</p><details><summary>Hidden notes</summary><p>Kept as text</p></details>";

type AppVm = Vue & {
  html: string;
  readOnly: boolean;
  lossMessage: string;
};

const describeLoss = (report: ContentLossReport): string => {
  const parts = (["text", "images", "tables", "styles", "elements"] as const)
    .filter((key) => report[key].count > 0)
    .map((key) => `${key}: ${report[key].count} (e.g. ${report[key].example ?? "?"})`);
  return `Dropped while loading: ${parts.join(", ")}`;
};

// The drag handle is editor behavior only (no schema), so it is added here rather than in the
// shared configuration that servers use.
const editorExtensions = [...extensions, DragHandle];
injectLexionDragHandleStyles();

const toolbar = {
  items: [...createStarterKitToolbarItems(), createFontSizeToolbarItem({ sizes: ptFontSizes })]
};

export const App = Vue.extend({
  name: "LexionVue2SampleApp",
  components: { LexionEditor: LexionEditorComponent },
  data() {
    return {
      html: initialHtml,
      readOnly: false,
      lossMessage: ""
    };
  },
  render(h) {
    const vm = this as AppVm;
    const button = (label: string, onClick: () => void) =>
      h("button", { attrs: { type: "button" }, on: { click: onClick } }, label);

    return h("main", { class: "shell" }, [
      h("h1", "Vue 2 Sample"),
      h("p", [
        "A ",
        h("code", "<lexion-editor v-model>"),
        " bound to an HTML string, with HtmlKit and a toolbar."
      ]),
      h("div", { class: "toolbar" }, [
        button(vm.readOnly ? "Set Editable" : "Set Read Only", () => {
          vm.readOnly = !vm.readOnly;
        }),
        button("Reset from parent", () => {
          vm.html = initialHtml;
          vm.lossMessage = "";
        }),
        button("Clear", () => {
          vm.html = "";
          vm.lossMessage = "";
        }),
        button("Load unsupported HTML", () => {
          vm.html = unsupportedHtml;
        })
      ]),
      vm.lossMessage
        ? h("p", { class: "warning", attrs: { role: "status" } }, vm.lossMessage)
        : null,
      h("lexion-editor", {
        class: "editor",
        props: {
          value: vm.html,
          extensions: editorExtensions,
          readOnly: vm.readOnly,
          toolbar,
          ariaLabel: "Report"
        },
        on: {
          input: (html: string) => {
            vm.html = html;
          },
          "content-loss": (report: ContentLossReport) => {
            vm.lossMessage = describeLoss(report);
          }
        }
      }),
      h("pre", { class: "state" }, vm.html)
    ]);
  }
});
