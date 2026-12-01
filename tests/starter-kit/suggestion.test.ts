import { afterEach, describe, expect, test, vi } from "vitest";
import { DOMParser as SchemaDOMParser } from "prosemirror-model";
import { TextSelection } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";

import { Extension, LexionEditor, type JSONDocument, type LexionExtension } from "@lexion-rte/core";
import {
  Mention,
  SlashCommands,
  StarterKit,
  createSuggestionPlugin,
  filterSlashCommandItems,
  defaultSlashCommandItems,
  type MentionItem,
  type SuggestionProps,
  type SuggestionRenderer
} from "@lexion-rte/starter-kit";
import { LexionViewController } from "@lexion-rte/web";

const controllers: LexionViewController[] = [];
afterEach(() => {
  for (const controller of controllers.splice(0)) {
    controller.destroy();
  }
  document.body.innerHTML = "";
});

const emptyDoc: JSONDocument = { type: "doc", content: [{ type: "paragraph" }] };

const mount = (
  extensions: LexionExtension[],
  doc: JSONDocument = emptyDoc,
  starterKit: LexionExtension = StarterKit
) => {
  const editor = new LexionEditor({ doc, extensions: [starterKit, ...extensions] });
  const element = document.createElement("div");
  document.body.appendChild(element);
  const controller = new LexionViewController({ element, editor });
  controllers.push(controller);
  const view = controller.view;
  view.dispatch(view.state.tr.setSelection(TextSelection.atEnd(view.state.doc)));
  return { editor, view };
};

const type = (view: EditorView, text: string): void => {
  for (const char of text) {
    const { from, to } = view.state.selection;
    const handled = view.someProp("handleTextInput", (handler) =>
      handler(view, from, to, char, () => view.state.tr.insertText(char, from, to))
    );
    if (!handled) {
      view.dispatch(view.state.tr.insertText(char, from, to));
    }
  }
};

const press = (view: EditorView, key: string): boolean => {
  const event = new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true });
  view.dom.dispatchEvent(event);
  return event.defaultPrevented;
};

/** Lets async `items` resolve. */
const flush = async (): Promise<void> => {
  for (let index = 0; index < 5; index += 1) {
    await Promise.resolve();
  }
};

/** A renderer that records what it receives and picks with Enter. */
const recorder = <Item>() => {
  const calls: Array<{ phase: string; query: string; items: readonly Item[] }> = [];
  let latest: SuggestionProps<Item> | null = null;
  const render = (): SuggestionRenderer<Item> => ({
    onStart: (props) => {
      latest = props;
      calls.push({ phase: "start", query: props.query, items: props.items });
    },
    onUpdate: (props) => {
      latest = props;
      calls.push({ phase: "update", query: props.query, items: props.items });
    },
    onExit: (props) => {
      calls.push({ phase: "exit", query: props.query, items: props.items });
    },
    onKeyDown: ({ event }) => {
      if (event.key === "Enter" && latest && latest.items[0] !== undefined) {
        latest.command(latest.items[0]);
        return true;
      }
      return event.key === "ArrowDown";
    }
  });
  return { calls, render, latest: () => latest };
};

const users: MentionItem[] = [
  { id: "1", label: "Ada" },
  { id: "2", label: "Alan" },
  { id: "3", label: "Grace" }
];
const findUsers = ({ query }: { query: string }) =>
  users.filter((user) => user.label.toLowerCase().startsWith(query.toLowerCase()));

describe("createSuggestionPlugin", () => {
  const withSuggestion = (
    render: () => SuggestionRenderer<string>,
    items: (props: { query: string }) => readonly string[] | Promise<readonly string[]>,
    extra: Record<string, unknown> = {}
  ) =>
    Extension.create({
      name: "test-suggestion",
      addEditorPlugins: ({ editor }) => [
        createSuggestionPlugin<string>({
          editor,
          char: "#",
          items,
          render,
          command: ({ range, props }) => {
            editor.dispatchTransaction(
              editor.state.tr.insertText(`<${props}>`, range.from, range.to)
            );
          },
          ...extra
        })
      ]
    });

  test("starts, updates with the query and exits", async () => {
    const rec = recorder<string>();
    const { view } = mount([withSuggestion(rec.render, ({ query }) => [`tag-${query}`])]);
    type(view, "a #");
    await flush();
    type(view, "l");
    await flush();
    type(view, "x");
    await flush();
    type(view, " ");
    await flush();
    expect(rec.calls.map(({ phase, query }) => `${phase}:${query}`)).toEqual([
      "start:",
      "update:l",
      "update:lx",
      "exit:lx"
    ]);
    expect(rec.calls[2]?.items).toEqual(["tag-lx"]);
  });

  test("decorates the trigger and exposes it for positioning", async () => {
    const rec = recorder<string>();
    const { view } = mount([withSuggestion(rec.render, () => ["x"])]);
    type(view, "#ab");
    await flush();
    const decoration = view.dom.querySelector("span.suggestion");
    expect(decoration?.textContent).toBe("#ab");
    expect(rec.latest()?.decorationNode).toBe(decoration);
    expect(rec.latest()?.clientRect()).not.toBeNull();
  });

  test("does not trigger after a word character (emails) unless allowed", async () => {
    const rec = recorder<string>();
    const { view } = mount([withSuggestion(rec.render, () => ["x"])]);
    type(view, "a#b");
    await flush();
    expect(rec.calls).toEqual([]);

    const anyPrefix = recorder<string>();
    const other = mount([withSuggestion(anyPrefix.render, () => ["x"], { allowedPrefixes: null })]);
    type(other.view, "a#b");
    await flush();
    expect(anyPrefix.calls[0]?.phase).toBe("start");
  });

  test("picking an item runs the command over the range", async () => {
    const rec = recorder<string>();
    const { editor, view } = mount([
      withSuggestion(rec.render, ({ query }) => [query.toUpperCase()])
    ]);
    type(view, "x #ok");
    await flush();
    expect(press(view, "Enter")).toBe(true);
    expect(editor.doc.textContent).toBe("x <OK>");
  });

  test("Escape closes it until the trigger moves; other keys go to the renderer", async () => {
    const rec = recorder<string>();
    const { view } = mount([withSuggestion(rec.render, () => ["x"])]);
    type(view, "#a");
    await flush();
    expect(press(view, "ArrowDown")).toBe(true);
    expect(press(view, "Escape")).toBe(true);
    expect(rec.calls.at(-1)?.phase).toBe("exit");
    type(view, "b");
    await flush();
    expect(rec.calls.at(-1)?.phase).toBe("exit");
    expect(view.dom.querySelector("span.suggestion")).toBeNull();

    // A new trigger starts a new session.
    type(view, " #");
    await flush();
    expect(rec.calls.at(-1)?.phase).toBe("start");
  });

  test("drops results of outdated async queries", async () => {
    const rec = recorder<string>();
    const resolvers: Array<(items: string[]) => void> = [];
    const { view } = mount([
      withSuggestion(
        rec.render,
        ({ query }) =>
          new Promise<string[]>((resolve) => {
            resolvers.push(() => resolve([`r-${query}`]));
          })
      )
    ]);
    type(view, "#a");
    type(view, "b");
    // Resolve the older "a" request after the newer "ab" one.
    resolvers[2]?.([]);
    await flush();
    resolvers[1]?.([]);
    await flush();
    resolvers[0]?.([]);
    await flush();
    const reported = rec.calls.map(({ query }) => query);
    expect(reported.at(-1)).toBe("ab");
    expect(reported).not.toContain("a");
  });

  test("allowSpaces and startOfLine", async () => {
    const spaced = recorder<string>();
    const first = mount([withSuggestion(spaced.render, () => ["x"], { allowSpaces: true })]);
    type(first.view, "#two words");
    await flush();
    expect(spaced.calls.at(-1)?.query).toBe("two words");

    const lineStart = recorder<string>();
    const second = mount([withSuggestion(lineStart.render, () => ["x"], { startOfLine: true })]);
    type(second.view, "a #b");
    await flush();
    expect(lineStart.calls).toEqual([]);
  });
});

describe("Mention", () => {
  test("inserts a mention node with a trailing space", async () => {
    const rec = recorder<MentionItem>();
    const { editor, view } = mount([Mention.configure({ items: findUsers, render: rec.render })]);
    type(view, "Hi @a");
    await flush();
    expect(rec.calls.at(-1)?.items.map((user) => user.label)).toEqual(["Ada", "Alan"]);
    press(view, "Enter");

    expect(editor.getJSON()["content"]).toEqual([
      {
        type: "paragraph",
        content: [
          { type: "text", text: "Hi " },
          { type: "mention", attrs: { id: "1", label: "Ada" } },
          { type: "text", text: " " }
        ]
      }
    ]);
    expect(editor.doc.textContent).toBe("Hi @Ada ");
    const span = view.dom.querySelector("span.mention");
    expect(span?.getAttribute("data-id")).toBe("1");
    expect(span?.textContent).toBe("@Ada");
  });

  test("parses its HTML and supports another trigger character", () => {
    const editor = new LexionEditor({
      extensions: [StarterKit, Mention.configure({ char: "+" })],
      doc: {
        type: "doc",
        content: [
          { type: "paragraph", content: [{ type: "mention", attrs: { id: "7", label: "Team" } }] }
        ]
      }
    });
    expect(editor.doc.textContent).toBe("+Team");
    const html = document.createElement("div");
    html.innerHTML = '<p><span data-mention data-id="9" data-label="Bo">@Bo</span></p>';
    const parsed = SchemaDOMParser.fromSchema(editor.schema).parse(html);
    expect(parsed.firstChild?.firstChild?.type.name).toBe("mention");
    expect(parsed.firstChild?.firstChild?.attrs).toEqual({ id: "9", label: "Bo" });
    editor.destroy();
  });
});

describe("SlashCommands", () => {
  test("filters by title and keywords", () => {
    expect(filterSlashCommandItems(defaultSlashCommandItems, "head").map((i) => i.title)).toEqual([
      "Heading 1",
      "Heading 2",
      "Heading 3"
    ]);
    expect(filterSlashCommandItems(defaultSlashCommandItems, "h2").map((i) => i.title)).toEqual([
      "Heading 2"
    ]);
    expect(filterSlashCommandItems(defaultSlashCommandItems, "")).toHaveLength(
      defaultSlashCommandItems.length
    );
  });

  test("runs the command, removes the /query and is one undo step", async () => {
    const rec = recorder<(typeof defaultSlashCommandItems)[number]>();
    // "/h2" is already in the document, so the command is the only undo event. Moving the
    // cursor to its end activates the suggestion.
    const { editor, view } = mount([SlashCommands.configure({ render: rec.render })], {
      type: "doc",
      content: [{ type: "paragraph", content: [{ type: "text", text: "/h2" }] }]
    });
    await flush();
    expect(rec.calls.at(-1)?.items.map((item) => item.title)).toEqual(["Heading 2"]);
    press(view, "Enter");

    expect(editor.doc.firstChild?.type.name).toBe("heading");
    expect(editor.doc.firstChild?.attrs["level"]).toBe(2);
    expect(editor.doc.firstChild?.textContent).toBe("");

    editor.commands.undo();
    expect(editor.doc.firstChild?.type.name).toBe("paragraph");
    expect(editor.doc.firstChild?.textContent).toBe("/h2");
  });

  test("custom items and a divider", async () => {
    const ran = vi.fn();
    const rec = recorder<(typeof defaultSlashCommandItems)[number]>();
    const { editor, view } = mount([
      SlashCommands.configure({
        render: rec.render,
        items: [...defaultSlashCommandItems, { title: "Ping", command: ({ range }) => ran(range) }]
      })
    ]);
    type(view, "/div");
    await flush();
    press(view, "Enter");
    expect(editor.doc.firstChild?.type.name).toBe("horizontal_rule");

    view.dispatch(view.state.tr.setSelection(TextSelection.atEnd(view.state.doc)));
    type(view, "/ping");
    await flush();
    press(view, "Enter");
    expect(ran).toHaveBeenCalledTimes(1);
  });
});

describe("deleteRange", () => {
  test("is a built-in command that validates its range", () => {
    const editor = new LexionEditor({
      extensions: [StarterKit],
      doc: {
        type: "doc",
        content: [{ type: "paragraph", content: [{ type: "text", text: "abc" }] }]
      }
    });
    expect(editor.can().deleteRange({ from: 5, to: 2 })).toBe(false);
    expect(editor.commands.deleteRange({ from: 1, to: 3 })).toBe(true);
    expect(editor.doc.textContent).toBe("c");
    editor.destroy();
  });
});
