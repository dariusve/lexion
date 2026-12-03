import { afterEach, describe, expect, test, vi } from "vitest";

import { LexionEditor } from "@lexion-rte/core";
import { StarterKit } from "@lexion-rte/starter-kit";
import { createLexionToolbar, lexionToolbarAppearance } from "@lexion-rte/ui";
import { createLexionWebEditor, type LexionWebEditor } from "@lexion-rte/web";
import {
  WProofreader,
  createWProofreaderToolbarItems,
  getWProofreader,
  isWProofreaderEnabled,
  loadWebSpellChecker,
  type WProofreaderInstance,
  type WProofreaderOptions,
  type WebSpellCheckerGlobal
} from "@lexion-rte/wproofreader";

interface FakeInstance extends WProofreaderInstance {
  readonly container: HTMLElement;
  readonly options: Readonly<Record<string, unknown>>;
  readonly calls: string[];
  destroyed: boolean;
}

/** A stand-in for `window.WEBSPELLCHECKER` that records instances and calls. */
const fakeWebSpellChecker = (
  settings: { readonly fail?: boolean; readonly manual?: boolean } = {}
) => {
  const instances: FakeInstance[] = [];
  const pending: (() => void)[] = [];
  const wsc: WebSpellCheckerGlobal = {
    init: (options, onSuccess, onError) => {
      if (settings.fail) {
        onError?.(new Error("bad service id"));
        return;
      }
      let disabled = false;
      const instance: FakeInstance = {
        container: options.container,
        options,
        calls: [],
        destroyed: false,
        destroy() {
          this.calls.push("destroy");
          this.destroyed = true;
        },
        disable() {
          this.calls.push("disable");
          disabled = true;
        },
        enable() {
          this.calls.push("enable");
          disabled = false;
        },
        isDisabled: () => disabled,
        openDialog() {
          this.calls.push("openDialog");
        },
        openSettings() {
          this.calls.push("openSettings");
        }
      };
      instances.push(instance);
      const ready = () => onSuccess?.(instance);
      if (settings.manual) {
        pending.push(ready);
      } else {
        ready();
      }
    }
  };
  return { wsc, instances, readyAll: () => pending.splice(0).forEach((ready) => ready()) };
};

const cleanups: (() => void)[] = [];
afterEach(() => {
  cleanups.splice(0).forEach((cleanup) => cleanup());
  document.body.innerHTML = "";
  document.head.querySelectorAll("script").forEach((script) => script.remove());
  const win = window as unknown as Record<string, unknown>;
  delete win["WEBSPELLCHECKER"];
  delete win["WEBSPELLCHECKER_CONFIG"];
});

const setup = (
  wsc: WebSpellCheckerGlobal | Promise<WebSpellCheckerGlobal>,
  options: WProofreaderOptions = {}
): { editor: LexionEditor; mount: () => LexionWebEditor } => {
  const editor = new LexionEditor({
    extensions: [
      StarterKit.configure({ trailingNode: false }),
      WProofreader.configure({ load: () => Promise.resolve(wsc), ...options })
    ]
  });
  const webs: LexionWebEditor[] = [];
  const mount = (): LexionWebEditor => {
    const element = document.createElement("div");
    document.body.appendChild(element);
    const web = createLexionWebEditor({ element, editor });
    webs.push(web);
    return web;
  };
  cleanups.push(() => {
    webs.forEach((web) => web.destroy());
    editor.destroy();
  });
  return { editor, mount };
};

describe("WProofreader", () => {
  test("starts an instance on the mounted view with the instance options", async () => {
    const fake = fakeWebSpellChecker();
    const onReady = vi.fn();
    const { editor, mount } = setup(fake.wsc, {
      serviceId: "secret",
      lang: "en_GB",
      autocorrect: false,
      initOptions: { suggestionsCount: 3 },
      onReady
    });
    mount();
    const view = editor.view!;
    await vi.waitFor(() => expect(fake.instances).toHaveLength(1));
    const [instance] = fake.instances;
    expect(instance?.container).toBe(view.dom);
    expect(instance?.options).toEqual({
      lang: "en_GB",
      autocorrect: false,
      suggestionsCount: 3,
      container: view.dom
    });
    expect(getWProofreader(view)).toBe(instance);
    expect(onReady).toHaveBeenCalledWith(instance, view);
    expect(isWProofreaderEnabled(editor.state)).toBe(true);
  });

  test("follows read-only mode, unless disableWhenReadOnly is false", async () => {
    const fake = fakeWebSpellChecker();
    const web = setup(fake.wsc).mount();
    await vi.waitFor(() => expect(fake.instances).toHaveLength(1));
    const instance = fake.instances[0]!;
    web.setReadOnly(true);
    expect(instance.isDisabled()).toBe(true);
    web.setReadOnly(false);
    expect(instance.calls).toEqual(["disable", "enable"]);

    const other = fakeWebSpellChecker();
    const kept = setup(other.wsc, { disableWhenReadOnly: false }).mount();
    await vi.waitFor(() => expect(other.instances).toHaveLength(1));
    kept.setReadOnly(true);
    expect(other.instances[0]?.calls).toEqual([]);
  });

  test("a view mounted read-only starts disabled", async () => {
    const fake = fakeWebSpellChecker({ manual: true });
    const { editor } = setup(fake.wsc);
    const element = document.createElement("div");
    document.body.appendChild(element);
    const web = createLexionWebEditor({ element, editor, readOnly: true });
    cleanups.unshift(() => web.destroy());
    await vi.waitFor(() => expect(fake.instances).toHaveLength(1));
    fake.readyAll();
    expect(fake.instances[0]?.isDisabled()).toBe(true);
  });

  test("toggleWProofreader turns checking off and on, outside the undo history", async () => {
    const fake = fakeWebSpellChecker();
    const { editor, mount } = setup(fake.wsc);
    mount();
    await vi.waitFor(() => expect(fake.instances).toHaveLength(1));
    const instance = fake.instances[0]!;
    expect(editor.can("toggleWProofreader")).toBe(true);
    expect(editor.commands.toggleWProofreader()).toBe(true);
    expect(isWProofreaderEnabled(editor.state)).toBe(false);
    expect(instance.isDisabled()).toBe(true);
    expect(editor.can("undo")).toBe(false);
    editor.commands.toggleWProofreader(false);
    editor.commands.toggleWProofreader(true);
    expect(instance.calls).toEqual(["disable", "enable"]);
  });

  test("enabled: false starts with checking off", async () => {
    const fake = fakeWebSpellChecker();
    const { editor, mount } = setup(fake.wsc, { enabled: false });
    mount();
    await vi.waitFor(() => expect(fake.instances).toHaveLength(1));
    expect(fake.instances[0]?.isDisabled()).toBe(true);
    editor.commands.toggleWProofreader();
    expect(fake.instances[0]?.isDisabled()).toBe(false);
  });

  test("the dialog and settings commands need a ready, enabled instance", async () => {
    const fake = fakeWebSpellChecker({ manual: true });
    const { editor, mount } = setup(fake.wsc);
    mount();
    await vi.waitFor(() => expect(fake.instances).toHaveLength(1));
    expect(editor.can("openWProofreaderDialog")).toBe(false);
    fake.readyAll();
    const instance = fake.instances[0]!;
    expect(editor.can("openWProofreaderDialog")).toBe(true);
    expect(instance.calls).toEqual([]);
    expect(editor.commands.openWProofreaderDialog()).toBe(true);
    expect(editor.commands.openWProofreaderSettings()).toBe(true);
    expect(instance.calls).toEqual(["openDialog", "openSettings"]);
    editor.commands.toggleWProofreader();
    expect(editor.can("openWProofreaderSettings")).toBe(false);
  });

  test("each mounted view gets its own instance, destroyed with the view", async () => {
    const fake = fakeWebSpellChecker();
    const { editor, mount } = setup(fake.wsc);
    const first = mount();
    const firstView = editor.view;
    await vi.waitFor(() => expect(fake.instances).toHaveLength(1));
    first.destroy();
    expect(fake.instances[0]?.destroyed).toBe(true);
    expect(getWProofreader(firstView)).toBeNull();

    // A remount (a framework re-creating the view) starts a new instance.
    mount();
    await vi.waitFor(() => expect(fake.instances).toHaveLength(2));
    expect(fake.instances[1]?.container).toBe(editor.view?.dom);
    expect(getWProofreader(editor.view)).toBe(fake.instances[1]);
  });

  test("a view destroyed before WProofreader is ready leaves nothing behind", async () => {
    let resolveLoad: (wsc: WebSpellCheckerGlobal) => void = () => {};
    const loading = new Promise<WebSpellCheckerGlobal>((resolve) => {
      resolveLoad = resolve;
    });
    const fake = fakeWebSpellChecker({ manual: true });
    const { mount } = setup(loading);
    // Destroyed while the bundle loads: never initialized.
    mount().destroy();
    resolveLoad(fake.wsc);
    await loading;
    await Promise.resolve();
    expect(fake.instances).toHaveLength(0);

    // Destroyed while initializing: the instance is destroyed when it arrives.
    const web = mount();
    await vi.waitFor(() => expect(fake.instances).toHaveLength(1));
    web.destroy();
    fake.readyAll();
    expect(fake.instances[0]?.destroyed).toBe(true);
  });

  test("load and init failures go to onError", async () => {
    const onError = vi.fn();
    const failing = fakeWebSpellChecker({ fail: true });
    setup(failing.wsc, { onError }).mount();
    await vi.waitFor(() => expect(onError).toHaveBeenCalledTimes(1));
    expect((onError.mock.calls[0]?.[0] as Error).message).toBe("bad service id");

    const onLoadError = vi.fn();
    const editor = new LexionEditor({
      extensions: [
        StarterKit,
        WProofreader.configure({
          load: () => Promise.reject(new Error("offline")),
          onError: onLoadError
        })
      ]
    });
    const element = document.createElement("div");
    document.body.appendChild(element);
    const web = createLexionWebEditor({ element, editor });
    cleanups.push(() => {
      web.destroy();
      editor.destroy();
    });
    await vi.waitFor(() => expect(onLoadError).toHaveBeenCalledTimes(1));
    expect(editor.can("openWProofreaderDialog")).toBe(false);
  });

  test("without a view, the commands are harmless", () => {
    const fake = fakeWebSpellChecker();
    const { editor } = setup(fake.wsc);
    expect(editor.can("openWProofreaderDialog")).toBe(false);
    expect(editor.commands.toggleWProofreader()).toBe(true);
    expect(fake.instances).toHaveLength(0);
  });
});

describe("loadWebSpellChecker", () => {
  const bundleScripts = (): HTMLScriptElement[] =>
    Array.from(document.head.querySelectorAll("script"));

  test("adds the bundle once, with the configuration set before it runs", async () => {
    const win = window as unknown as Record<string, unknown>;
    win["WEBSPELLCHECKER_CONFIG"] = { lang: "de_DE", autoSearch: true };
    const first = loadWebSpellChecker({
      bundleUrl: "https://wsc.example/wscbundle.js",
      config: { serviceId: "id" },
      nonce: "abc"
    });
    const second = loadWebSpellChecker({ bundleUrl: "https://wsc.example/wscbundle.js" });
    expect(bundleScripts()).toHaveLength(1);
    const script = bundleScripts()[0]!;
    expect(script.src).toBe("https://wsc.example/wscbundle.js");
    expect(script.nonce).toBe("abc");
    expect(win["WEBSPELLCHECKER_CONFIG"]).toEqual({
      lang: "de_DE",
      serviceId: "id",
      autoSearch: false
    });
    const { wsc } = fakeWebSpellChecker();
    win["WEBSPELLCHECKER"] = wsc;
    script.dispatchEvent(new Event("load"));
    await expect(first).resolves.toBe(wsc);
    await expect(second).resolves.toBe(wsc);
    // Once loaded, no script is added.
    await expect(loadWebSpellChecker()).resolves.toBe(wsc);
    expect(bundleScripts()).toHaveLength(1);
  });

  test("a failed load rejects and is retried by the next call", async () => {
    const first = loadWebSpellChecker({ bundleUrl: "https://wsc.example/missing.js" });
    bundleScripts()[0]?.dispatchEvent(new Event("error"));
    await expect(first).rejects.toThrow("could not load https://wsc.example/missing.js");
    expect(bundleScripts()).toHaveLength(0);

    const retry = loadWebSpellChecker({ bundleUrl: "https://wsc.example/missing.js" });
    expect(bundleScripts()).toHaveLength(1);
    // Loaded, but not the WebSpellChecker bundle.
    bundleScripts()[0]?.dispatchEvent(new Event("load"));
    await expect(retry).rejects.toThrow("did not define WEBSPELLCHECKER");
  });

  test("the extension loads the bundle with its service settings", async () => {
    const editor = new LexionEditor({
      extensions: [
        StarterKit,
        WProofreader.configure({
          serviceId: "id",
          serviceHost: "wsc.example",
          lang: "en_US",
          bundleUrl: "https://wsc.example/wscservice/wscbundle/wscbundle.js",
          config: { enableAutoSearchIn: [] }
        })
      ]
    });
    const element = document.createElement("div");
    document.body.appendChild(element);
    const web = createLexionWebEditor({ element, editor });
    cleanups.push(() => {
      web.destroy();
      editor.destroy();
    });
    expect(bundleScripts().map((script) => script.src)).toEqual([
      "https://wsc.example/wscservice/wscbundle/wscbundle.js"
    ]);
    expect((window as unknown as Record<string, unknown>)["WEBSPELLCHECKER_CONFIG"]).toEqual({
      serviceId: "id",
      serviceHost: "wsc.example",
      enableAutoSearchIn: [],
      autoSearch: false
    });
    const fake = fakeWebSpellChecker();
    (window as unknown as Record<string, unknown>)["WEBSPELLCHECKER"] = fake.wsc;
    bundleScripts()[0]?.dispatchEvent(new Event("load"));
    await vi.waitFor(() => expect(fake.instances).toHaveLength(1));
    expect(fake.instances[0]?.options).toEqual({ lang: "en_US", container: web.editor.view?.dom });
  });
});

describe("createWProofreaderToolbarItems", () => {
  test("toggle, dialog and settings buttons; the toggle shows as pressed while checking", async () => {
    const fake = fakeWebSpellChecker({ manual: true });
    const { editor, mount } = setup(fake.wsc);
    mount();
    const host = document.createElement("div");
    document.body.appendChild(host);
    const toolbar = createLexionToolbar({
      element: host,
      editor,
      items: createWProofreaderToolbarItems()
    });
    cleanups.unshift(() => toolbar.destroy());
    const button = (id: string): HTMLButtonElement =>
      host.querySelector<HTMLButtonElement>(
        `button[${lexionToolbarAppearance.itemIdAttribute}="${id}"]`
      ) ?? (null as never);
    expect(button("wproofreader-toggle").getAttribute("aria-pressed")).toBe("true");
    expect(button("wproofreader-dialog").disabled).toBe(true);

    await vi.waitFor(() => expect(fake.instances).toHaveLength(1));
    fake.readyAll();
    // The ready transaction refreshes the toolbar.
    expect(button("wproofreader-dialog").disabled).toBe(false);
    button("wproofreader-toggle").click();
    expect(isWProofreaderEnabled(editor.state)).toBe(false);
    expect(button("wproofreader-toggle").getAttribute("aria-pressed")).toBe("false");
    expect(button("wproofreader-settings").disabled).toBe(true);
  });

  test("items, labels and withLabels", () => {
    const items = createWProofreaderToolbarItems({
      items: ["dialog"],
      labels: { dialog: "Prüfen" },
      withLabels: true
    });
    expect(items).toEqual([
      {
        id: "wproofreader-dialog",
        iconClass: "ri-file-search-line",
        title: "Prüfen",
        label: "Prüfen",
        command: "openWProofreaderDialog"
      }
    ]);
  });
});
