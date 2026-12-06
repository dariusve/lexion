import Vue from "vue";

import { HtmlKit } from "@lexion-rte/starter-kit";
import {
  createStarterKitToolbarItems,
  ptFontSizes,
  createFontSizeToolbarItem
} from "@lexion-rte/ui";
import { LexionEditorComponent } from "@lexion-rte/vue2";

const initialHtml = [
  "<h2>Quarterly report</h2>",
  '<p>Select text to try the toolbar. <span style="font-size: 12pt; color: #c00000">Sizes in pt</span> and colors are kept.</p>',
  "<ul><li><p>Edit here, and the HTML below follows</p></li><li><p>Change the HTML from the parent with the buttons</p></li></ul>"
].join("");

type AppVm = Vue & {
  html: string;
  readOnly: boolean;
};

const toolbar = {
  items: [...createStarterKitToolbarItems(), createFontSizeToolbarItem({ sizes: ptFontSizes })]
};

export const App = Vue.extend({
  name: "LexionVue2SampleApp",
  components: { LexionEditor: LexionEditorComponent },
  data() {
    return {
      html: initialHtml,
      readOnly: false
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
        }),
        button("Clear", () => {
          vm.html = "";
        })
      ]),
      h("lexion-editor", {
        class: "editor",
        props: {
          value: vm.html,
          extensions: [HtmlKit],
          readOnly: vm.readOnly,
          toolbar,
          ariaLabel: "Report"
        },
        on: {
          input: (html: string) => {
            vm.html = html;
          }
        }
      }),
      h("pre", { class: "state" }, vm.html)
    ]);
  }
});
