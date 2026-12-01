import { describe, expect, expectTypeOf, test } from "vitest";

import { LexionEditor, type LexionCommandArgs } from "@lexion-rte/core";
import { starterKitCommandNames as cmd, starterKitExtension } from "@lexion-rte/starter-kit";

import { createDoc } from "../helpers/documents.js";

// These assertions are checked by `pnpm typecheck` (tests/tsconfig.json); the runtime
// part only makes sure the calls behave.
describe("typed commands (LexionCommands)", () => {
  test("starter-kit commands are typed through declaration merging", () => {
    expectTypeOf<LexionCommandArgs<"toggleHeading">>().toEqualTypeOf<
      [level: 1 | 2 | 3 | 4 | 5 | 6]
    >();
    expectTypeOf<LexionCommandArgs<"toggleBold">>().toEqualTypeOf<[]>();
    expectTypeOf<LexionCommandArgs<"someExtensionCommand">>().toEqualTypeOf<readonly unknown[]>();

    const editor = new LexionEditor({ doc: createDoc("hi"), extensions: [starterKitExtension] });

    // @ts-expect-error toggleHeading takes a numeric level, not a string.
    expect(editor.execute("toggleHeading", "2")).toBe(false);
    // @ts-expect-error toggleHeading needs its level argument.
    expect(editor.can("toggleHeading")).toBe(false);
    // @ts-expect-error toggleBold takes no arguments.
    editor.can(cmd.toggleBold, true);
    // @ts-expect-error setLink needs an href.
    editor.can(cmd.setLink, { title: "x" });

    expect(editor.can(cmd.toggleHeading, 2)).toBe(true);
    expect(editor.can(cmd.setLink, { href: "https://example.com" })).toBe(false);

    // Unknown names and plain strings stay callable with any arguments.
    const dynamicName: string = cmd.toggleHeading;
    expect(editor.can(dynamicName, "2")).toBe(false);
    expect(editor.can("someExtensionCommand", 1, { any: "thing" })).toBe(false);
    editor.destroy();
  });
});
