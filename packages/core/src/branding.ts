import type { LexionBrandingOptions, LexionStatusBarItem } from "./types.js";

export const LEXION_BRANDING_CLASS_NAME = "lexion-editor-status-item--branding";

export const lexionBrandingStatusItem: LexionStatusBarItem = {
  key: "branding",
  text: "Powered by lexion",
  align: "end",
  className: LEXION_BRANDING_CLASS_NAME
};

/** Resolves the branding item for `LexionEditorOptions.branding`, or `null` when hidden. */
export const resolveBrandingStatusItem = (
  branding: boolean | LexionBrandingOptions | undefined
): LexionStatusBarItem | null => {
  if (branding === false) {
    return null;
  }
  if (branding === undefined || branding === true) {
    return lexionBrandingStatusItem;
  }

  const className = branding.className
    ? `${LEXION_BRANDING_CLASS_NAME} ${branding.className}`
    : LEXION_BRANDING_CLASS_NAME;
  return {
    ...lexionBrandingStatusItem,
    ...(branding.text !== undefined ? { text: branding.text } : {}),
    ...(branding.align !== undefined ? { align: branding.align } : {}),
    ...(branding.style !== undefined ? { style: branding.style } : {}),
    className
  };
};
