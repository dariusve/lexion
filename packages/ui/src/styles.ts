import { lexionToolbarAppearance } from "./appearance.js";
import { lexionPopoverFormStyles } from "./popover-items.js";
import { lexionPopoverStyles } from "./popover.js";
import { lexionEditingItemStyles } from "./editing-items.js";
import { lexionFindReplaceStyles } from "./find-items.js";
import { lexionImageResizeStyles } from "./image-items.js";
import { lexionTableGridStyles } from "./table-items.js";
import { lexionColorPickerStyles } from "./text-style-items.js";
import { markLexionStyledDocument } from "./style-registry.js";
import type { LexionToolbarStyleInjectionOptions } from "./types.js";

const getDefaultDocument = (): Document => {
  if (typeof document !== "undefined") {
    return document;
  }

  throw new Error(
    "A DOM Document is required. Pass { document } when running outside the browser."
  );
};

const {
  className: toolbarCls,
  buttonClassName: btnCls,
  dropdownClassName: ddCls,
  dropdownCaretClassName: caretCls,
  dropdownMenuClassName: menuCls,
  dropdownOpenClassName: openCls,
  dropdownItemClassName: itemCls,
  dropdownItemCheckedClassName: checkedCls,
  separatorClassName: sepCls,
  buttonEnabledClassName: enabledCls,
  buttonDisabledClassName: disabledCls,
  buttonHiddenClassName: hiddenCls,
  buttonActiveClassName: activeCls,
  iconClassName: iconCls,
  labelClassName: labelCls,
  badgeClassName: badgeCls,
  readOnlyClassName: roCls,
  tooltipAttribute: tipAttr,
  stateAttribute: stateAttr
} = lexionToolbarAppearance;

/**
 * The toolbar, popover and popover form styles that `injectLexionToolbarStyles()` adds. Picker
 * styles (colors, table grid and properties, special characters, list properties, image
 * resize) are added by each picker the first time it is used.
 */
export const lexionToolbarBaseStyles =
  `.${toolbarCls}{--lexion-toolbar-bg:linear-gradient(180deg,#fdfefe 0%,#eef2f7 100%);--lexion-toolbar-border:#cdd5df;--lexion-toolbar-button-bg:#fff;--lexion-toolbar-button-border:#c6cfda;--lexion-toolbar-button-border-hover:#95a7bc;--lexion-toolbar-button-bg-hover:#f2f5f9;--lexion-toolbar-button-bg-active:#e8edf4;--lexion-toolbar-focus:#3b82f6;--lexion-toolbar-text:#1f2937;display:flex;align-items:center;gap:0;flex-wrap:wrap;padding:0;border:1px solid var(--lexion-toolbar-border);border-radius:0;background:var(--lexion-toolbar-bg);box-shadow:inset 0 1px 0 rgba(255,255,255,.8),0 1px 2px rgba(15,23,42,.08)}` +
  `.${btnCls}{position:relative;display:inline-flex;align-items:center;justify-content:center;gap:5px;min-height:30px;min-width:30px;border:0;border-radius:0;background:var(--lexion-toolbar-button-bg);color:var(--lexion-toolbar-text);padding:0 8px;font:inherit;font-weight:500;cursor:pointer;user-select:none;transition:background-color 120ms ease,border-color 120ms ease,box-shadow 120ms ease}` +
  `.${ddCls}{position:relative;display:inline-flex}` +
  `.${caretCls}{font-size:10px;line-height:1;margin-left:2px}` +
  `.${btnCls}:hover:not(:disabled){background:var(--lexion-toolbar-button-bg-hover)}` +
  `.${btnCls}:active:not(:disabled){background:var(--lexion-toolbar-button-bg-active);box-shadow:inset 0 1px 2px rgba(15,23,42,.15)}` +
  `.${btnCls}:focus-visible{outline:none;box-shadow:0 0 0 2px rgba(59,130,246,.22)}` +
  `.${btnCls}::after{content:attr(${tipAttr});position:absolute;left:50%;top:calc(100% + 6px);transform:translateX(-50%) translateY(-2px);opacity:0;pointer-events:none;white-space:nowrap;font-size:11px;line-height:1;color:#f8fafc;background:#111827;border:1px solid #0b1220;border-radius:0;padding:4px 6px;z-index:20;transition:opacity 120ms ease,transform 120ms ease}` +
  `.${btnCls}:hover::after,.${btnCls}:focus-visible::after{opacity:1;transform:translateX(-50%) translateY(0)}` +
  `.${menuCls}{position:absolute;left:0;top:calc(100% + 2px);min-width:190px;display:none;flex-direction:column;border:1px solid #cdd5df;background:#fff;box-shadow:0 6px 18px rgba(15,23,42,.16);z-index:30}` +
  `.${openCls} .${menuCls}{display:flex}` +
  `.${itemCls}{display:flex;align-items:center;gap:8px;width:100%;min-height:32px;border:0;border-radius:0;padding:0 10px;text-align:left;font:inherit;font-size:12px;color:var(--lexion-toolbar-text);background:#fff;cursor:pointer}` +
  `.${itemCls}:hover:not(:disabled),.${itemCls}:focus-visible:not(:disabled){background:#eef2f7;outline:none}` +
  `.${itemCls}[${stateAttr}="disabled"]{opacity:.5;cursor:not-allowed}` +
  `.${sepCls}{width:1px;min-height:22px;margin:0 4px;background:#cdd5df}` +
  `.${sepCls}[${stateAttr}="disabled"]{opacity:.45}` +
  `.${enabledCls}{opacity:1}` +
  `.${disabledCls}{opacity:.45;filter:saturate(.7);cursor:not-allowed}` +
  `.${hiddenCls}{display:none!important}` +
  `.${iconCls}{font-size:19px;line-height:1}` +
  `.${labelCls}{font-size:12px;letter-spacing:.01em;line-height:1}` +
  `.${activeCls}{background:var(--lexion-toolbar-button-bg-active)}` +
  `.${btnCls}:focus-visible,.${itemCls}:focus-visible{outline:2px solid var(--lexion-toolbar-focus-ring,#2563eb);outline-offset:1px}` +
  `svg.${iconCls}{width:19px;height:19px;flex:none}` +
  `.${caretCls}.${iconCls}{font-size:14px;width:14px;height:14px;margin-left:0}` +
  `.${badgeCls}{font-size:9px;font-weight:700;line-height:1;letter-spacing:.04em;padding:2px 3px;color:#fff;background:#1d4ed8}` +
  `.${checkedCls}{font-weight:600;background:#e8edf4}` +
  `.${roCls}{opacity:.85}` +
  `${lexionPopoverStyles}${lexionPopoverFormStyles}`;

/**
 * Every toolbar style, pickers included: for apps that ship the CSS themselves instead of
 * calling `injectLexionToolbarStyles()` (for example under a Content Security Policy).
 */
export const lexionToolbarStyles = `${lexionToolbarBaseStyles}${lexionColorPickerStyles}${lexionTableGridStyles}${lexionImageResizeStyles}${lexionEditingItemStyles}${lexionFindReplaceStyles}`;

export const injectLexionToolbarStyles = (
  options: LexionToolbarStyleInjectionOptions = {}
): HTMLStyleElement => {
  const documentNode = options.document ?? getDefaultDocument();
  const styleId = options.id ?? "lexion-toolbar-ui-styles";
  const target = options.target ?? documentNode.head ?? documentNode.documentElement;
  markLexionStyledDocument(documentNode, target);
  const existing = documentNode.getElementById(styleId);
  if (existing && existing.tagName.toLowerCase() === "style") {
    return existing as HTMLStyleElement;
  }

  const style = documentNode.createElement("style");
  style.id = styleId;
  style.textContent = lexionToolbarBaseStyles;
  target.appendChild(style);
  return style;
};
