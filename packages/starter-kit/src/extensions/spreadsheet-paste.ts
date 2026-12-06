/** Where pasted HTML comes from, as far as the cleanup cares. */
export type PasteSource = "word" | "googleDocs" | "excel" | "googleSheets" | "other";

const excelPattern =
  /urn:schemas-microsoft-com:office:excel|ProgId\s*=\s*["']?Excel|\sx:(?:num|str|fmla)\b/i;
const sheetsPattern = /google-sheets-html-origin|data-sheets-(?:root|value)/i;
const wordPattern = /urn:schemas-microsoft-com:office|class="?Mso|mso-[a-z-]+\s*:/i;

/** Detects the program that put `html` on the clipboard. */
export const detectPasteSource = (html: string): PasteSource => {
  if (excelPattern.test(html)) {
    return "excel";
  }
  if (sheetsPattern.test(html)) {
    return "googleSheets";
  }
  if (wordPattern.test(html)) {
    return "word";
  }
  if (/id="?docs-internal-guid/i.test(html)) {
    return "googleDocs";
  }
  return "other";
};

/**
 * Class rules of the `<style>` blocks in `html` (`.xl65 { … }`, `td.xl65 { … }`), by class
 * name. Spreadsheets put cell formatting (bold, colors, borders, alignment) there instead of
 * inline. Other selectors are ignored.
 */
export const readClassStyles = (html: string): Map<string, string> => {
  const rules = new Map<string, string>();
  const blocks = html.match(/<style[^>]*>[\s\S]*?<\/style>/gi) ?? [];
  for (const block of blocks) {
    const css = block
      .replace(/^<style[^>]*>|<\/style>$/gi, "")
      .replace(/<!--|-->/g, "")
      .replace(/\/\*[\s\S]*?\*\//g, "");
    for (const [, selectors = "", body = ""] of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
      for (const selector of selectors.split(",")) {
        const name = /^\s*(?:[a-z]+)?\.([a-z_][\w-]*)\s*$/i.exec(selector)?.[1];
        if (name) {
          const previous = rules.get(name);
          const declarations = body.trim().replace(/;\s*$/, "");
          rules.set(name, previous ? `${previous}; ${declarations}` : declarations);
        }
      }
    }
  }
  return rules;
};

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

const removeDeclarations = (
  element: Element,
  drop: (property: string, value: string) => boolean
) => {
  const style = element.getAttribute("style");
  if (style === null) {
    return;
  }
  const kept = style
    .split(";")
    .map((declaration) => declaration.trim())
    .filter((declaration) => {
      const colon = declaration.indexOf(":");
      if (colon <= 0) {
        return false;
      }
      const property = declaration.slice(0, colon).trim().toLowerCase();
      return !drop(property, declaration.slice(colon + 1).trim());
    });
  if (kept.length > 0) {
    element.setAttribute("style", kept.join("; "));
  } else {
    element.removeAttribute("style");
  }
};

const zeroSize = /^0(?:\.0+)?(?:px|pt|em|rem|%)?$/i;

/** Layout declarations spreadsheets write that mean nothing in a document. */
const isSpreadsheetNoise = (property: string, value: string): boolean =>
  property.startsWith("mso-") ||
  property === "table-layout" ||
  property === "overflow" ||
  property === "white-space" ||
  property === "wrap-strategy" ||
  ((property === "width" || property === "height") && zeroSize.test(value));

/** Text formatting that a cell carries for its content; moved into a span (see below). */
const textProperties = new Set([
  "color",
  "font-family",
  "font-size",
  "font-style",
  "font-weight",
  "text-decoration"
]);

/**
 * Spreadsheet values the style parsers reject: `.5pt` (no leading zero) and the system
 * color `windowtext` (black). `auto` colors mean "default" and are dropped.
 */
const normalizeValue = (value: string): string =>
  value.replace(/(^|[\s(,])\.(\d)/g, "$10.$2").replace(/\bwindowtext\b/gi, "black");

const normalizeDeclarations = (element: Element): void => {
  const style = element.getAttribute("style");
  if (style === null) {
    return;
  }
  const kept: string[] = [];
  for (const declaration of style.split(";")) {
    const colon = declaration.indexOf(":");
    if (colon <= 0) {
      continue;
    }
    const property = declaration.slice(0, colon).trim().toLowerCase();
    const value = normalizeValue(declaration.slice(colon + 1).trim());
    if (/color$/.test(property) && /^auto$/i.test(value)) {
      continue;
    }
    kept.push(`${property}: ${value}`);
  }
  if (kept.length > 0) {
    element.setAttribute("style", kept.join("; "));
  } else {
    element.removeAttribute("style");
  }
};

/**
 * A cell's text formatting (color, font, weight…) applies to its content, but the schema
 * reads text styles from inline elements: move those declarations into a span around the
 * cell content.
 */
const moveCellTextStyles = (cell: Element): void => {
  const style = cell.getAttribute("style");
  if (style === null || (cell.textContent ?? "").trim() === "") {
    return;
  }
  const text: string[] = [];
  const rest: string[] = [];
  for (const declaration of style.split(";")) {
    const property = declaration.slice(0, declaration.indexOf(":")).trim().toLowerCase();
    if (!property) {
      continue;
    }
    (textProperties.has(property) ? text : rest).push(declaration.trim());
  }
  if (text.length === 0) {
    return;
  }
  const span = cell.ownerDocument.createElement("span");
  span.setAttribute("style", text.join("; "));
  while (cell.firstChild) {
    span.appendChild(cell.firstChild);
  }
  cell.appendChild(span);
  if (rest.length > 0) {
    cell.setAttribute("style", rest.join("; "));
  } else {
    cell.removeAttribute("style");
  }
};

/**
 * Cleans tables copied from a spreadsheet (desktop or web):
 * - inlines the cell formatting from `<style>` class rules (`classStyles`, see
 *   `readClassStyles`), so bold cells and colors survive;
 * - drops zero widths (`width: 0px`, `width="0"`), `table-layout`, `overflow`, `mso-*`
 *   declarations, spreadsheet classes, number and formula attributes (`x:num`, `x:str`,
 *   `x:fmla`) and `data-sheets-*` attributes;
 * - unwraps the web spreadsheet's `<google-sheets-html-origin>` wrapper;
 * - writes `.5pt` as `0.5pt` and `windowtext` as `black`, and moves a cell's text
 *   formatting (color, font, weight, style, decoration) into a span inside it.
 */
export const cleanSpreadsheetHTML = (root: Element, classStyles: Map<string, string>): void => {
  for (const wrapper of Array.from(root.querySelectorAll("google-sheets-html-origin"))) {
    unwrap(wrapper);
  }
  for (const element of Array.from(root.querySelectorAll("*"))) {
    const className = element.getAttribute("class");
    if (className !== null) {
      const inherited = className
        .split(/\s+/)
        .map((name) => classStyles.get(name))
        .filter((rule): rule is string => Boolean(rule));
      if (inherited.length > 0) {
        // Inline declarations come last, so they still win.
        const inline = element.getAttribute("style");
        element.setAttribute("style", [...inherited, ...(inline ? [inline] : [])].join("; "));
      }
      if (/^\s*(?:xl\d+\s*)+$/i.test(className) || inherited.length > 0) {
        element.removeAttribute("class");
      }
    }
    for (const attribute of Array.from(element.attributes)) {
      const name = attribute.name.toLowerCase();
      if (name.startsWith("x:") || name.startsWith("data-sheets-")) {
        element.removeAttribute(attribute.name);
      }
    }
    for (const sizeAttribute of ["width", "height"]) {
      const value = element.getAttribute(sizeAttribute);
      if (value !== null && zeroSize.test(value.trim())) {
        element.removeAttribute(sizeAttribute);
      }
    }
    removeDeclarations(element, isSpreadsheetNoise);
    normalizeDeclarations(element);
  }
  for (const cell of Array.from(root.querySelectorAll("td, th"))) {
    moveCellTextStyles(cell);
  }
};
