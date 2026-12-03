export const lexionPopoverClassName = "lexion-popover-ui";

export type LexionPopoverCloseReason = "escape" | "outside" | "api";

export interface LexionPopoverOptions {
  /**
   * The element the popover opens from. A function is read whenever it is needed, so it may
   * return a new element after the anchor is re-rendered (as toolbar buttons are).
   */
  readonly anchor: HTMLElement | (() => HTMLElement | null);
  /** Content shown inside the popover. */
  readonly content: HTMLElement;
  /** Accessible name of the popover (`aria-label`). */
  readonly label: string;
  /** Below the anchor (default) or above it; flips when there is no room. */
  readonly placement?: "bottom" | "top";
  /** Align the popover's start (default) or end edge with the anchor's. */
  readonly align?: "start" | "end";
  /** Distance from the anchor in pixels. Default `4`. */
  readonly offset?: number;
  readonly className?: string;
  /** Where the popover element lives. Default: the anchor document's `body`. */
  readonly container?: HTMLElement;
  /** Element focused on open. Default: the first focusable element, else the popover itself. */
  readonly initialFocus?: HTMLElement | (() => HTMLElement | null);
  readonly onClose?: (reason: LexionPopoverCloseReason) => void;
}

export interface LexionPopoverCloseOptions {
  /** Move focus back to the anchor (default `true`). */
  readonly returnFocus?: boolean;
}

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

let popoverCount = 0;

/**
 * A non-modal dialog anchored to an element: `role="dialog"`, labelled, focus moved in on open
 * and kept inside with Tab, closed by Escape (focus returns to the anchor) or a click outside.
 * The anchor gets `aria-haspopup` and `aria-expanded`, plus `aria-controls` while open.
 */
export class LexionPopover {
  private readonly options: LexionPopoverOptions;
  private readonly popoverElement: HTMLDivElement;
  private readonly documentNode: Document;
  private opened = false;
  private destroyed = false;

  public constructor(options: LexionPopoverOptions) {
    this.options = options;
    const anchor = this.getAnchor();
    this.documentNode = options.container?.ownerDocument ?? anchor?.ownerDocument ?? document;
    popoverCount += 1;
    this.popoverElement = this.documentNode.createElement("div");
    this.popoverElement.id = `lexion-popover-${popoverCount}`;
    this.popoverElement.className = options.className
      ? `${lexionPopoverClassName} ${options.className}`
      : lexionPopoverClassName;
    this.popoverElement.setAttribute("role", "dialog");
    this.popoverElement.setAttribute("aria-modal", "false");
    this.popoverElement.setAttribute("aria-label", options.label);
    this.popoverElement.tabIndex = -1;
    this.popoverElement.hidden = true;
    this.popoverElement.appendChild(options.content);
    this.popoverElement.addEventListener("keydown", this.handleKeydown);
    this.syncAnchor();
  }

  public get element(): HTMLDivElement {
    return this.popoverElement;
  }

  public get id(): string {
    return this.popoverElement.id;
  }

  public get isOpen(): boolean {
    return this.opened;
  }

  public open(): void {
    this.assertNotDestroyed();
    if (this.opened) {
      return;
    }
    const container = this.options.container ?? this.documentNode.body;
    container.appendChild(this.popoverElement);
    this.popoverElement.hidden = false;
    this.opened = true;
    this.syncAnchor();
    this.update();
    this.documentNode.addEventListener("pointerdown", this.handleDocumentPointerDown, true);
    this.documentNode.defaultView?.addEventListener("resize", this.handleReposition);
    this.documentNode.addEventListener("scroll", this.handleReposition, true);
    this.getInitialFocus().focus();
  }

  public close(options: LexionPopoverCloseOptions = {}): void {
    this.closeWithReason("api", options.returnFocus ?? true);
  }

  public toggle(): void {
    if (this.opened) {
      this.close();
    } else {
      this.open();
    }
  }

  /** Re-applies `aria-*` to the anchor (call after the anchor element is re-rendered). */
  public syncAnchor(): void {
    const anchor = this.getAnchor();
    if (!anchor) {
      return;
    }
    anchor.setAttribute("aria-haspopup", "dialog");
    anchor.setAttribute("aria-expanded", this.opened ? "true" : "false");
    // Only reference the popover while it is in the document.
    if (this.opened) {
      anchor.setAttribute("aria-controls", this.popoverElement.id);
    } else {
      anchor.removeAttribute("aria-controls");
    }
  }

  /** Moves the popover next to the anchor. Runs on open, scroll and resize. */
  public update(): void {
    const anchor = this.getAnchor();
    if (!this.opened || !anchor) {
      return;
    }
    const view = this.documentNode.defaultView;
    const viewportWidth = view?.innerWidth ?? 0;
    const viewportHeight = view?.innerHeight ?? 0;
    const offset = this.options.offset ?? 4;
    const anchorRect = anchor.getBoundingClientRect();
    const style = this.popoverElement.style;
    style.position = "fixed";
    style.top = "0px";
    style.left = "0px";
    const { width, height } = this.popoverElement.getBoundingClientRect();

    const below = anchorRect.bottom + offset;
    const above = anchorRect.top - offset - height;
    const wantsTop = this.options.placement === "top";
    const fitsBelow = below + height <= viewportHeight;
    const fitsAbove = above >= 0;
    const useTop = wantsTop ? fitsAbove || !fitsBelow : !fitsBelow && fitsAbove;
    const top = useTop ? above : below;

    const preferredLeft = this.options.align === "end" ? anchorRect.right - width : anchorRect.left;
    const maxLeft = Math.max(0, viewportWidth - width);
    const left = viewportWidth > 0 ? Math.min(Math.max(0, preferredLeft), maxLeft) : preferredLeft;

    style.top = `${Math.round(Math.max(0, top))}px`;
    style.left = `${Math.round(left)}px`;
  }

  public destroy(): void {
    if (this.destroyed) {
      return;
    }
    this.closeWithReason("api", false, false);
    this.popoverElement.removeEventListener("keydown", this.handleKeydown);
    const anchor = this.getAnchor();
    anchor?.removeAttribute("aria-haspopup");
    anchor?.removeAttribute("aria-expanded");
    anchor?.removeAttribute("aria-controls");
    this.destroyed = true;
  }

  private closeWithReason(
    reason: LexionPopoverCloseReason,
    returnFocus: boolean,
    notify = true
  ): void {
    if (!this.opened) {
      return;
    }
    this.opened = false;
    this.documentNode.removeEventListener("pointerdown", this.handleDocumentPointerDown, true);
    this.documentNode.defaultView?.removeEventListener("resize", this.handleReposition);
    this.documentNode.removeEventListener("scroll", this.handleReposition, true);
    const hadFocus = this.popoverElement.contains(this.documentNode.activeElement);
    this.popoverElement.hidden = true;
    this.popoverElement.remove();
    this.syncAnchor();
    if (returnFocus && (hadFocus || reason === "escape")) {
      this.getAnchor()?.focus();
    }
    if (notify) {
      this.options.onClose?.(reason);
    }
  }

  private getAnchor(): HTMLElement | null {
    const { anchor } = this.options;
    return typeof anchor === "function" ? anchor() : anchor;
  }

  private getFocusable(): HTMLElement[] {
    return Array.from(this.popoverElement.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
      (element) => element.tabIndex >= 0 && !element.closest("[hidden]")
    );
  }

  private getInitialFocus(): HTMLElement {
    const { initialFocus } = this.options;
    const preferred = typeof initialFocus === "function" ? initialFocus() : initialFocus;
    return preferred ?? this.getFocusable()[0] ?? this.popoverElement;
  }

  private readonly handleKeydown = (event: KeyboardEvent): void => {
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      this.closeWithReason("escape", true);
      return;
    }
    if (event.key !== "Tab") {
      return;
    }
    // Keep Tab inside the popover until it is closed.
    const focusable = this.getFocusable();
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    const active = this.documentNode.activeElement;
    if (!first || !last) {
      event.preventDefault();
      return;
    }
    if (event.shiftKey && (active === first || active === this.popoverElement)) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && active === last) {
      event.preventDefault();
      first.focus();
    }
  };

  private readonly handleDocumentPointerDown = (event: Event): void => {
    const target = event.target;
    if (!(target instanceof Node)) {
      return;
    }
    if (this.popoverElement.contains(target) || this.getAnchor()?.contains(target)) {
      return;
    }
    this.closeWithReason("outside", false);
  };

  private readonly handleReposition = (): void => {
    this.update();
  };

  private assertNotDestroyed(): void {
    if (this.destroyed) {
      throw new Error("LexionPopover has been destroyed.");
    }
  }
}

export const createPopover = (options: LexionPopoverOptions): LexionPopover =>
  new LexionPopover(options);

export const lexionPopoverStyles = `
.${lexionPopoverClassName} {
  z-index: 40;
  min-width: 200px;
  max-width: min(360px, calc(100vw - 16px));
  padding: 10px;
  border: 1px solid #cdd5df;
  background: #ffffff;
  color: #1f2937;
  box-shadow: 0 6px 18px rgba(15, 23, 42, 0.16);
  font: inherit;
  font-size: 13px;
}

.${lexionPopoverClassName}:focus-visible {
  outline: 2px solid #2563eb;
  outline-offset: 1px;
}
`;
