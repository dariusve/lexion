/** Whether the platform uses Cmd (not Ctrl) for `Mod`. */
export const isApplePlatform = (): boolean => {
  const nav = typeof navigator === "undefined" ? undefined : navigator;
  const platform =
    (nav as { userAgentData?: { platform?: string } } | undefined)?.userAgentData?.platform ??
    nav?.platform ??
    "";
  return /mac|iphone|ipad|ipod/i.test(platform);
};

interface ParsedShortcut {
  readonly key: string;
  readonly ctrl: boolean;
  readonly meta: boolean;
  readonly shift: boolean;
  readonly alt: boolean;
}

/** Parses a ProseMirror-style shortcut such as `"Mod-k"` or `"Shift-Mod-x"`. */
export const parseShortcut = (shortcut: string, apple = isApplePlatform()): ParsedShortcut => {
  const parts = shortcut.split(/-(?!$)/);
  const key = parts.pop() ?? "";
  let ctrl = false;
  let meta = false;
  let shift = false;
  let alt = false;
  for (const part of parts) {
    const modifier = part.toLowerCase();
    if (modifier === "mod") {
      if (apple) meta = true;
      else ctrl = true;
    } else if (modifier === "ctrl" || modifier === "control") ctrl = true;
    else if (modifier === "cmd" || modifier === "meta") meta = true;
    else if (modifier === "shift") shift = true;
    else if (modifier === "alt" || modifier === "option") alt = true;
    else throw new Error(`Unknown modifier in shortcut "${shortcut}": ${part}`);
  }
  return { key: key.toLowerCase(), ctrl, meta, shift, alt };
};

export const matchesShortcut = (
  event: KeyboardEvent,
  shortcut: string,
  apple = isApplePlatform()
): boolean => {
  const parsed = parseShortcut(shortcut, apple);
  return (
    event.key.toLowerCase() === parsed.key &&
    event.ctrlKey === parsed.ctrl &&
    event.metaKey === parsed.meta &&
    event.shiftKey === parsed.shift &&
    event.altKey === parsed.alt
  );
};

/** The `aria-keyshortcuts` value for a shortcut, e.g. `"Control+K"` or `"Meta+K"`. */
export const toAriaKeyShortcut = (shortcut: string, apple = isApplePlatform()): string => {
  const parsed = parseShortcut(shortcut, apple);
  const parts = [
    ...(parsed.ctrl ? ["Control"] : []),
    ...(parsed.alt ? ["Alt"] : []),
    ...(parsed.shift ? ["Shift"] : []),
    ...(parsed.meta ? ["Meta"] : []),
    parsed.key.length === 1 ? parsed.key.toUpperCase() : parsed.key
  ];
  return parts.join("+");
};

/** A short label for tooltips, e.g. `"Ctrl+K"` or `"⌘K"`. */
export const formatShortcut = (shortcut: string, apple = isApplePlatform()): string => {
  const parsed = parseShortcut(shortcut, apple);
  const key = parsed.key.length === 1 ? parsed.key.toUpperCase() : parsed.key;
  if (apple) {
    return `${parsed.ctrl ? "⌃" : ""}${parsed.alt ? "⌥" : ""}${parsed.shift ? "⇧" : ""}${parsed.meta ? "⌘" : ""}${key}`;
  }
  return [
    ...(parsed.ctrl ? ["Ctrl"] : []),
    ...(parsed.alt ? ["Alt"] : []),
    ...(parsed.shift ? ["Shift"] : []),
    ...(parsed.meta ? ["Meta"] : []),
    key
  ].join("+");
};
