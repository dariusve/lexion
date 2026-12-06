export { LexionEditor } from "./editor.js";
export { Extension, LexionExtensionDefinition, Mark, Node } from "./factories.js";
export type {
  DeepPartial,
  EmptyOptions,
  EventHookContext,
  ExtensionConfig,
  ExtensionHook,
  ExtensionHookContext,
  LifecycleHookContext,
  MarkConfig,
  NodeConfig,
  SchemaHookContext
} from "./factories.js";
export {
  LEXION_BRANDING_CLASS_NAME,
  lexionBrandingStatusItem,
  resolveBrandingStatusItem
} from "./branding.js";
// Deprecated: moved to `@lexion-rte/web`. Kept for at least one minor version.
export {
  getStatusBarGroupClassName,
  getStatusBarItemClassName,
  lexionStatusBarAppearance,
  lexionStatusBarStyles,
  splitStatusBarItems
} from "./status-bar.js";
export {
  findMarkRange,
  getAttributes,
  getSelectedTextblocks,
  isActive,
  isBlockActive,
  isMarkActive
} from "./state-helpers.js";
// Input rule building blocks, so extensions do not need their own prosemirror-inputrules dependency.
export {
  InputRule,
  textblockTypeInputRule,
  undoInputRule,
  wrappingInputRule
} from "prosemirror-inputrules";
export { markInputRule } from "./input-rules.js";
export type { MarkInputRuleOptions } from "./input-rules.js";
export type {
  InsertContentOptions,
  LexionBeforePasteEvent,
  LexionBeforePasteHook,
  LexionBeforePasteResult,
  LexionClipboardFile,
  LexionClipboardSnapshot,
  LexionPasteErrorEvent
} from "./paste.js";
export { createPasteRulesPlugin, markPasteRule } from "./paste-rules.js";
export type { MarkPasteRuleOptions, PasteRule, PasteRuleContext } from "./paste-rules.js";
export {
  MAX_CSS_VALUE_LENGTH,
  cssValueRules,
  isSafeCssDeclaration,
  isSafeCssValue,
  parseStyle,
  sanitizeStyle,
  serializeStyle,
  splitCssTokens
} from "./css.js";
export type { CssAllowlist, CssValueRule } from "./css.js";
export { mergeDOMOutputAttributes } from "./global-attributes.js";
export { LEXION_INIT_META, parseJSONDocument } from "./document.js";
export { isValidJSONDocument, repairJSONDocument } from "./repair.js";
export type { ContentProblem, RepairResult } from "./repair.js";
export { createCoreSchema, coreSchema } from "./schema.js";
export {
  DEFAULT_EXTENSION_PRIORITY,
  composeSchema,
  flattenExtensions,
  sortExtensionsByPriority
} from "./schema-composition.js";
export type {
  CanCommands,
  ChainedCommands,
  CommandHandler,
  CommandMap,
  EditorCommandContext,
  FocusPosition,
  JSONDocument,
  JSONArray,
  JSONObject,
  JSONPrimitive,
  JSONValue,
  LexionBrandingOptions,
  LexionCommandArgs,
  LexionCommands,
  LexionEditorEventHandler,
  LexionEditorEventName,
  LexionContentErrorEvent,
  LexionEditorEvents,
  LexionEditorOptions,
  LexionEditorUpdateEvent,
  LexionEditorUpdateListener,
  LexionEditorUpdateSource,
  LexionExtension,
  LexionGlobalAttribute,
  LexionGlobalAttributes,
  LexionHTMLConverter,
  LexionHTMLParseOptions,
  LexionPlugin,
  LexionStorage,
  LexionStatusBarAlignment,
  LexionStatusBarItem,
  PluginFactoryContext,
  PluginLifecycleContext,
  SingleCommands,
  StatusBarContext
} from "./types.js";
export type { LexionStatusBarAppearance, LexionStatusBarGroups } from "./status-bar.js";
