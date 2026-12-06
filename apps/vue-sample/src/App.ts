import { LexionEditor, type JSONDocument } from "@lexion-rte/core";
import { starterKitCommandNames, starterKitExtension } from "@lexion-rte/starter-kit";
import { LexionEditorView } from "@lexion-rte/vue";
import { defineComponent, h, onBeforeUnmount, ref, shallowRef } from "vue";

interface ToolbarButtonConfig {
  readonly label: string;
  readonly command: string;
  readonly args?: readonly unknown[];
}

const LINK_ATTRIBUTES = {
  href: "https://lexion.app",
  title: "Lexion"
} as const;

const toolbarButtons: readonly ToolbarButtonConfig[] = [
  { label: "Paragraph", command: starterKitCommandNames.setParagraph },
  { label: "H1", command: starterKitCommandNames.toggleHeading, args: [1] },
  { label: "H2", command: starterKitCommandNames.toggleHeading, args: [2] },
  { label: "H3", command: starterKitCommandNames.toggleHeading, args: [3] },
  { label: "Bold", command: starterKitCommandNames.toggleBold },
  { label: "Italic", command: starterKitCommandNames.toggleItalic },
  { label: "Code", command: starterKitCommandNames.toggleCode },
  { label: "Strike", command: starterKitCommandNames.toggleStrike },
  { label: "Underline", command: starterKitCommandNames.toggleUnderline },
  { label: "Quote", command: starterKitCommandNames.toggleBlockquote },
  { label: "Code Block", command: starterKitCommandNames.toggleCodeBlock },
  { label: "Bullet List", command: starterKitCommandNames.wrapBulletList },
  { label: "Ordered List", command: starterKitCommandNames.wrapOrderedList },
  { label: "Outdent", command: starterKitCommandNames.liftListItem },
  { label: "Indent", command: starterKitCommandNames.sinkListItem },
  { label: "Set Link", command: starterKitCommandNames.setLink, args: [LINK_ATTRIBUTES] },
  { label: "Unset Link", command: starterKitCommandNames.unsetLink },
  { label: "Rule", command: starterKitCommandNames.insertHorizontalRule },
  { label: "Break", command: starterKitCommandNames.insertHardBreak },
  { label: "Undo", command: starterKitCommandNames.undo },
  { label: "Redo", command: starterKitCommandNames.redo }
];

const createParagraphDoc = (): JSONDocument => ({
  type: "doc",
  content: [
    {
      type: "paragraph",
      content: [
        { type: "text", text: "Select text to try inline marks, links, and block transforms." }
      ]
    },
    {
      type: "paragraph",
      content: [
        { type: "text", text: "Use the toolbar to compare the full starter-kit command set." }
      ]
    },
    {
      type: "bullet_list",
      content: [
        {
          type: "list_item",
          content: [
            {
              type: "paragraph",
              content: [{ type: "text", text: "Parent list item" }]
            }
          ]
        },
        {
          type: "list_item",
          content: [
            {
              type: "paragraph",
              content: [
                { type: "text", text: "Place the cursor here to test indent, then outdent." }
              ]
            }
          ]
        }
      ]
    }
  ]
});

/** Nested lists to persist: the example from the comment, then a deeper mixed one. */
const nestedListHtml = [
  "<ul><li>Parent<ul><li>Child</li></ul></li></ul>",
  "<ol><li>Level 1<ul><li>Level 2<ol><li>Level 3</li></ol></li><li>Level 2, second item</li></ul></li><li>Level 1, second item</li></ol>"
].join("");

const createEditor = (doc: JSONDocument): LexionEditor =>
  new LexionEditor({ doc, extensions: [starterKitExtension] });

/** What a save, then a recreated editor, gives back. */
interface RoundTrip {
  readonly savedJson: string;
  readonly savedHtml: string;
  readonly reloadedJson: string;
  readonly reloadedHtml: string;
}

const roundTripSummary = (roundTrip: RoundTrip): string =>
  roundTrip.savedJson === roundTrip.reloadedJson && roundTrip.savedHtml === roundTrip.reloadedHtml
    ? "Reloaded document matches the saved JSON and HTML."
    : `Reloaded document differs: JSON ${
        roundTrip.savedJson === roundTrip.reloadedJson ? "matches" : "differs"
      }, HTML ${roundTrip.savedHtml === roundTrip.reloadedHtml ? "matches" : "differs"}.`;

export const App = defineComponent({
  name: "LexionVueSampleApp",
  setup() {
    const editor = shallowRef(createEditor(createParagraphDoc()));
    const document = ref<JSONDocument>(editor.value.getJSON());
    const readOnly = ref(false);
    /** The saved document, as it would be stored: a JSON string and the HTML at that time. */
    const saved = ref<{ json: string; html: string } | null>(null);
    const roundTrip = ref<RoundTrip | null>(null);
    let reloading = false;

    const runCommand = (button: ToolbarButtonConfig): void => {
      editor.value.execute(button.command, ...(button.args ?? []));
      document.value = editor.value.getJSON();
    };

    const loadNestedLists = (): void => {
      editor.value.setContent(nestedListHtml);
      document.value = editor.value.getJSON();
      roundTrip.value = null;
    };

    const saveJson = (): void => {
      saved.value = {
        json: JSON.stringify(editor.value.getJSON()),
        html: editor.value.getHTML()
      };
      roundTrip.value = null;
    };

    /** Throws the editor away and builds a new one from the saved JSON string only. */
    const recreateFromSaved = (): void => {
      if (!saved.value) {
        return;
      }
      const previous = editor.value;
      const next = createEditor(JSON.parse(saved.value.json) as JSONDocument);
      reloading = true;
      editor.value = next;
      document.value = next.getJSON();
      previous.destroy();
    };

    // HTML needs the mounted view, so the new editor is compared once its view is ready.
    const onReady = (ready: LexionEditor): void => {
      if (!reloading || !saved.value) {
        return;
      }
      reloading = false;
      roundTrip.value = {
        savedJson: saved.value.json,
        savedHtml: saved.value.html,
        reloadedJson: JSON.stringify(ready.getJSON()),
        reloadedHtml: ready.getHTML()
      };
    };

    const toggleReadOnly = (): void => {
      readOnly.value = !readOnly.value;
    };

    onBeforeUnmount(() => {
      editor.value.destroy();
    });

    return () =>
      h("main", { class: "page" }, [
        h("h1", "Lexion Vue Local Sample"),
        h(
          "p",
          "Uses a shared toolbar plus the Vue 3 editor view to exercise the full starter-kit command set."
        ),
        h(
          "p",
          "Select text for inline marks and links. Place the cursor in the second list item to test indent, then outdent."
        ),
        h("div", { class: "toolbar" }, [
          ...toolbarButtons.map((button) =>
            h(
              "button",
              {
                type: "button",
                onMousedown: (event: MouseEvent) => event.preventDefault(),
                onClick: () => runCommand(button)
              },
              button.label
            )
          ),
          h(
            "button",
            {
              type: "button",
              onMousedown: (event: MouseEvent) => event.preventDefault(),
              onClick: toggleReadOnly
            },
            readOnly.value ? "Set Editable" : "Toggle Read Only"
          )
        ]),
        h("section", { class: "card" }, [
          h(LexionEditorView, {
            editor: editor.value,
            modelValue: document.value,
            onReady,
            readOnly: readOnly.value,
            "onUpdate:modelValue": (nextDocument: JSONDocument) => {
              document.value = nextDocument;
            }
          }),
          h("h3", "Current JSON"),
          h("pre", JSON.stringify(document.value, null, 2))
        ]),
        h("section", { class: "card", "aria-labelledby": "save-reload-title" }, [
          h("h2", { id: "save-reload-title" }, "Save & reload"),
          h(
            "p",
            "Checks that nesting survives persistence: load nested lists, save the JSON, then build a new editor from that JSON alone and compare."
          ),
          h("div", { class: "toolbar" }, [
            h("button", { type: "button", onClick: loadNestedLists }, "Load nested lists"),
            h("button", { type: "button", onClick: saveJson }, "Save JSON"),
            h(
              "button",
              { type: "button", disabled: !saved.value, onClick: recreateFromSaved },
              "Recreate editor from saved JSON"
            )
          ]),
          h(
            "p",
            { class: "round-trip", role: "status" },
            roundTrip.value
              ? roundTripSummary(roundTrip.value)
              : saved.value
                ? "Saved. Recreate the editor to compare."
                : "Nothing saved yet."
          ),
          saved.value
            ? h("details", [
                h("summary", "Saved JSON"),
                h(
                  "pre",
                  { class: "saved-json" },
                  JSON.stringify(JSON.parse(saved.value.json), null, 2)
                )
              ])
            : null
        ])
      ]);
  }
});
