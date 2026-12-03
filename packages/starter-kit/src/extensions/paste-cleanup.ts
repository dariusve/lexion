import { Plugin, PluginKey } from "prosemirror-state";
import { Extension } from "@lexion-rte/core";

export interface PasteCleanupOptions {
  /**
   * Clean Microsoft Word / Outlook HTML: real lists from `mso-list` paragraphs, no `mso-*`
   * styles, and a paragraph's `font-size` moved onto its text. Default `true`.
   */
  readonly word: boolean;
  /** Clean Google Docs HTML: drop the bold wrapper Docs puts around everything. Default `true`. */
  readonly googleDocs: boolean;
  /** Drop Word's empty spacer paragraphs (`<p>&nbsp;</p>`). Default `true`. */
  readonly removeEmptyParagraphs: boolean;
  /** Your own last step, given the cleaned HTML. Default `null`. */
  readonly transform: ((html: string) => string) | null;
}

export const defaultPasteCleanupOptions: PasteCleanupOptions = {
  word: true,
  googleDocs: true,
  removeEmptyParagraphs: true,
  transform: null
};

const removedTags = new Set(["script", "style", "meta", "link", "title", "xml", "head"]);

const isWordHTML = (html: string): boolean =>
  /urn:schemas-microsoft-com:office|class="?Mso|mso-[a-z-]+\s*:/i.test(html);

const unwrap = (element: Element): void => {
  const parent = element.parentNode;
  if (!parent) {
    return;
  }
  while (element.firstChild) {
    parent.insertBefore(element.firstChild, element);
  }
  parent.removeChild(element);
};

/** Removes comments (incl. Word's `<!--[if …]>` blocks), non-content tags and Office XML tags. */
const removeNoise = (root: Element): void => {
  const walker = root.ownerDocument.createTreeWalker(root, 0x80 /* SHOW_COMMENT */);
  const comments: globalThis.Node[] = [];
  while (walker.nextNode()) {
    comments.push(walker.currentNode);
  }
  for (const comment of comments) {
    comment.parentNode?.removeChild(comment);
  }
  for (const element of Array.from(root.querySelectorAll("*"))) {
    const tag = element.tagName.toLowerCase();
    if (removedTags.has(tag)) {
      element.remove();
    } else if (tag.includes(":")) {
      // <o:p>, <w:sdt>, <v:shape>…: keep the text, drop the Office markup.
      unwrap(element);
    }
  }
  for (const br of Array.from(root.querySelectorAll("br.Apple-interchange-newline"))) {
    br.remove();
  }
};

interface WordListItem {
  readonly paragraph: Element;
  readonly level: number;
  readonly ordered: boolean;
}

const msoListPattern = /mso-list\s*:\s*([^;"]+)/i;

const wordListItem = (element: Element): WordListItem | null => {
  if (element.tagName.toLowerCase() !== "p") {
    return null;
  }
  const list = msoListPattern.exec(element.getAttribute("style") ?? "")?.[1]?.trim();
  if (!list || /^ignore$/i.test(list)) {
    return null;
  }
  const level = Number(/level(\d+)/i.exec(list)?.[1] ?? "1");
  // The marker ("1.", "a)", "·", "o", "§") is in a span styled `mso-list: Ignore`.
  const marker = Array.from(element.querySelectorAll("span")).find((span) =>
    /mso-list\s*:\s*ignore/i.test(span.getAttribute("style") ?? "")
  );
  const markerText = (marker?.textContent ?? "").replace(/ /g, " ").trim();
  marker?.remove();
  return {
    paragraph: element,
    level: Math.max(1, level),
    ordered: /^\(?[0-9a-z]{1,4}[.)]$/i.test(markerText)
  };
};

const isBlank = (node: globalThis.Node): boolean =>
  node.nodeType === 3 && (node.textContent ?? "").trim() === "";

/** Turns runs of Word list paragraphs into nested `<ul>` / `<ol>`. */
const convertWordLists = (root: Element): void => {
  const document = root.ownerDocument;
  const paragraphs = Array.from(root.querySelectorAll("p"));
  const handled = new Set<Element>();
  for (const first of paragraphs) {
    if (handled.has(first)) {
      continue;
    }
    const firstItem = wordListItem(first);
    if (!firstItem) {
      continue;
    }
    // Collect the following sibling list paragraphs (whitespace between them is ignored).
    const run: WordListItem[] = [firstItem];
    handled.add(first);
    let next = first.nextSibling;
    while (next) {
      if (isBlank(next)) {
        next = next.nextSibling;
        continue;
      }
      const item = next.nodeType === 1 ? wordListItem(next as Element) : null;
      if (!item) {
        break;
      }
      run.push(item);
      handled.add(item.paragraph);
      next = next.nextSibling;
    }

    const rootList = document.createElement(firstItem.ordered ? "ol" : "ul");
    first.parentNode?.insertBefore(rootList, first);
    // Open lists by level; each entry is the list and its last item.
    const stack: Array<{ list: Element; lastItem: Element | null; level: number }> = [
      { list: rootList, lastItem: null, level: firstItem.level }
    ];
    for (const item of run) {
      while (stack.length > 1 && item.level < stack[stack.length - 1]!.level) {
        stack.pop();
      }
      let top = stack[stack.length - 1]!;
      if (item.level > top.level && top.lastItem) {
        const nested = document.createElement(item.ordered ? "ol" : "ul");
        top.lastItem.appendChild(nested);
        top = { list: nested, lastItem: null, level: item.level };
        stack.push(top);
      }
      const listItem = document.createElement("li");
      const paragraph = document.createElement("p");
      while (item.paragraph.firstChild) {
        paragraph.appendChild(item.paragraph.firstChild);
      }
      listItem.appendChild(paragraph);
      top.list.appendChild(listItem);
      top.lastItem = listItem;
      item.paragraph.remove();
    }
  }
};

const fontSizeDeclaration = /^font-size\s*:\s*(.+)$/i;

/**
 * Word writes a paragraph's size on the block (`<p style="font-size:14.0pt">`), where the
 * schema has no place for it. Moves it into a span around the block's content, so it becomes
 * a `textStyle` font size; inner spans with their own size keep theirs.
 */
const moveBlockFontSize = (root: Element): void => {
  for (const block of Array.from(root.querySelectorAll("p, h1, h2, h3, h4, h5, h6, li"))) {
    const style = block.getAttribute("style");
    if (style === null) {
      continue;
    }
    let size: string | null = null;
    const kept = style
      .split(";")
      .map((declaration) => declaration.trim())
      .filter((declaration) => {
        const match = fontSizeDeclaration.exec(declaration);
        if (match) {
          size = match[1]?.trim() ?? null;
          return false;
        }
        return declaration !== "";
      });
    // Blocks that hold other blocks (a list item with paragraphs) are left alone.
    if (
      size === null ||
      (block.textContent ?? "").trim() === "" ||
      block.querySelector("p, h1, h2, h3, h4, h5, h6, ul, ol, table, div")
    ) {
      continue;
    }
    if (kept.length > 0) {
      block.setAttribute("style", kept.join("; "));
    } else {
      block.removeAttribute("style");
    }
    const span = block.ownerDocument.createElement("span");
    span.style.setProperty("font-size", size);
    if (!span.getAttribute("style")) {
      continue;
    }
    while (block.firstChild) {
      span.appendChild(block.firstChild);
    }
    block.appendChild(span);
  }
};

/** Drops `mso-*` declarations and `Mso*` classes; empty `style` / `class` attributes go too. */
const removeWordFormatting = (root: Element): void => {
  for (const element of Array.from(root.querySelectorAll("[style], [class], [lang]"))) {
    const style = element.getAttribute("style");
    if (style !== null) {
      const kept = style
        .split(";")
        .map((declaration) => declaration.trim())
        .filter((declaration) => declaration && !/^mso-/i.test(declaration));
      if (kept.length > 0) {
        element.setAttribute("style", kept.join("; "));
      } else {
        element.removeAttribute("style");
      }
    }
    const className = element.getAttribute("class");
    if (className !== null) {
      const kept = className.split(/\s+/).filter((name) => name && !/^Mso/i.test(name));
      if (kept.length > 0) {
        element.setAttribute("class", kept.join(" "));
      } else {
        element.removeAttribute("class");
      }
    }
    element.removeAttribute("lang");
  }
};

const removeEmptyParagraphs = (root: Element): void => {
  for (const paragraph of Array.from(root.querySelectorAll("p"))) {
    const text = (paragraph.textContent ?? "").replace(/ /g, " ").trim();
    if (text === "" && !paragraph.querySelector("img, br, input")) {
      paragraph.remove();
    }
  }
};

/** Google Docs wraps the whole clipboard in `<b style="font-weight:normal" id="docs-internal-guid-…">`. */
const cleanGoogleDocs = (root: Element): void => {
  for (const wrapper of Array.from(root.querySelectorAll('[id^="docs-internal-guid"]'))) {
    unwrap(wrapper);
  }
};

/**
 * Cleans pasted HTML from Word, Outlook and Google Docs, and drops comments, `<style>`,
 * `<script>`, `<meta>` and Office XML from any source. Parsing happens in an inert document
 * created from `documentNode` (nothing is loaded or run). Used by `PasteCleanup`; also
 * usable on its own (e.g. before `fromHTML`).
 */
export const cleanPastedHTML = (
  html: string,
  documentNode: Document,
  options: Partial<PasteCleanupOptions> = {}
): string => {
  const settings = { ...defaultPasteCleanupOptions, ...options };
  const inert = documentNode.implementation.createHTMLDocument("");
  const root = inert.createElement("div");
  // Keep only the body of full documents (Word puts styles in <head>).
  const body = /<body[^>]*>([\s\S]*)<\/body>/i.exec(html)?.[1] ?? html;
  root.innerHTML = body;

  removeNoise(root);
  if (settings.googleDocs) {
    cleanGoogleDocs(root);
  }
  if (settings.word && isWordHTML(html)) {
    moveBlockFontSize(root);
    convertWordLists(root);
    removeWordFormatting(root);
    if (settings.removeEmptyParagraphs) {
      removeEmptyParagraphs(root);
    }
  }
  const cleaned = root.innerHTML;
  return settings.transform ? settings.transform(cleaned) : cleaned;
};

/**
 * Cleans pasted HTML (see `cleanPastedHTML`): Word/Outlook lists become real lists and Office
 * styles are dropped, Google Docs' bold wrapper is removed, comments and `<style>` go. Part
 * of `StarterKit` (`StarterKit.configure({ pasteCleanup: false })` turns it off).
 */
export const PasteCleanup = Extension.create<PasteCleanupOptions>({
  name: "pasteCleanup",
  addOptions: () => ({ ...defaultPasteCleanupOptions }),
  addEditorPlugins: ({ options }) => [
    new Plugin({
      key: new PluginKey("lexion-paste-cleanup"),
      props: {
        transformPastedHTML: (html, view) => cleanPastedHTML(html, view.dom.ownerDocument, options)
      }
    })
  ]
});
