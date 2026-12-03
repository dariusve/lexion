// Picker styles are added to a document the first time a picker is used there, instead of
// being part of the toolbar stylesheet, so apps that never use a picker do not ship its CSS.
// Only documents where `injectLexionToolbarStyles()` ran get them: an app that ships the CSS
// itself (`lexionToolbarStyles`, for example under a Content Security Policy) gets no
// `<style>` elements.

const styledDocuments = new WeakMap<Document, Node>();

/** Records that `injectLexionToolbarStyles()` ran for `documentNode`, appending to `target`. */
export const markLexionStyledDocument = (documentNode: Document, target: Node): void => {
  styledDocuments.set(documentNode, target);
};

/** Adds `css` to `documentNode` once, under `lexion-toolbar-ui-styles-<key>`. */
export const ensureLexionPickerStyles = (
  documentNode: Document,
  key: string,
  css: string
): void => {
  const target = styledDocuments.get(documentNode);
  const id = `lexion-toolbar-ui-styles-${key}`;
  if (!target || documentNode.getElementById(id)) {
    return;
  }
  const style = documentNode.createElement("style");
  style.id = id;
  style.textContent = css;
  target.appendChild(style);
};
