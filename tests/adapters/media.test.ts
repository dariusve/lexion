import { afterEach, describe, expect, test, vi } from "vitest";
import { Slice } from "prosemirror-model";

import { LexionEditor, type JSONDocument } from "@lexion-rte/core";
import { StarterKit } from "@lexion-rte/starter-kit";
import {
  Audio,
  Video,
  getVideoEmbedUrl,
  type VideoOptions,
  type VideoProvider
} from "@lexion-rte/starter-kit/media";
import { LexionViewController } from "@lexion-rte/web";

const controllers: LexionViewController[] = [];
afterEach(() => {
  for (const controller of controllers.splice(0)) {
    controller.editor.destroy();
    controller.destroy();
  }
  document.body.innerHTML = "";
});

const id = "dQw4w9WgXcQ";
const nocookie = `https://www.youtube-nocookie.com/embed/${id}`;

const mount = (video: Partial<VideoOptions> = {}) => {
  const editor = new LexionEditor({
    doc: { type: "doc", content: [{ type: "paragraph" }] } as JSONDocument,
    extensions: [StarterKit.configure({ trailingNode: false }), Video.configure(video), Audio]
  });
  const element = document.createElement("div");
  document.body.appendChild(element);
  const controller = new LexionViewController({ element, editor });
  controllers.push(controller);
  return { editor, view: controller.view };
};

describe("getVideoEmbedUrl", () => {
  test("YouTube page, short, embed and shorts URLs become privacy-enhanced embeds", () => {
    for (const url of [
      `https://www.youtube.com/watch?v=${id}`,
      `https://youtu.be/${id}`,
      `https://m.youtube.com/watch?v=${id}&feature=share`,
      `https://www.youtube.com/embed/${id}`,
      `https://www.youtube-nocookie.com/embed/${id}`,
      `https://www.youtube.com/shorts/${id}`,
      `//www.youtube.com/embed/${id}`
    ]) {
      expect(getVideoEmbedUrl(url), url).toBe(nocookie);
    }
    expect(getVideoEmbedUrl(`https://youtu.be/${id}?t=1m30s`)).toBe(`${nocookie}?start=90`);
    expect(getVideoEmbedUrl(`https://youtu.be/${id}?t=42`, { privacy: false })).toBe(
      `https://www.youtube.com/embed/${id}?start=42`
    );
  });

  test("Vimeo URLs; dnt=1 unless privacy is off", () => {
    expect(getVideoEmbedUrl("https://vimeo.com/76979871")).toBe(
      "https://player.vimeo.com/video/76979871?dnt=1"
    );
    expect(getVideoEmbedUrl("https://vimeo.com/76979871/abc123ef", { privacy: false })).toBe(
      "https://player.vimeo.com/video/76979871?h=abc123ef"
    );
    expect(getVideoEmbedUrl("https://player.vimeo.com/video/76979871?h=ab12")).toBe(
      "https://player.vimeo.com/video/76979871?h=ab12&dnt=1"
    );
  });

  test("other hosts, bad ids and unsafe schemes are refused", () => {
    for (const url of [
      "https://evil.example/embed/dQw4w9WgXcQ",
      "https://www.youtube.com.evil.example/watch?v=dQw4w9WgXcQ",
      "https://www.youtube.com/watch?v=short",
      'https://www.youtube.com/embed/dQw4w9WgXcQ"onload="x',
      "javascript:alert(1)//youtube.com/embed/dQw4w9WgXcQ",
      "https://vimeo.com/abc",
      "https://vimeo.com/123/<script>",
      "not a url",
      42
    ]) {
      expect(getVideoEmbedUrl(url), String(url)).toBeNull();
    }
  });

  test("custom providers replace the allowlist", () => {
    const provider: VideoProvider = {
      name: "example",
      embedUrl: (url) =>
        url.hostname === "video.example.com"
          ? `https://video.example.com/embed${url.pathname}`
          : null
    };
    expect(getVideoEmbedUrl("https://video.example.com/42", { providers: [provider] })).toBe(
      "https://video.example.com/embed/42"
    );
    expect(getVideoEmbedUrl(`https://youtu.be/${id}`, { providers: [provider] })).toBeNull();
  });
});

describe("Video", () => {
  test("parses embeds from allowed hosts only, rewriting their src", () => {
    const { editor } = mount();
    editor.setContent(
      `<iframe src="https://www.youtube.com/embed/${id}?autoplay=1" title="Song" width="560"></iframe>` +
        '<iframe src="https://tracker.example/frame"></iframe>' +
        '<div data-type="video"><iframe src="https://vimeo.com/76979871"></iframe></div>'
    );
    const videos = editor.doc.content.content.filter((node) => node.type.name === "video");
    expect(videos.map((node) => [node.attrs["src"], node.attrs["title"]])).toEqual([
      [nocookie, "Song"],
      ["https://player.vimeo.com/video/76979871?dnt=1", null]
    ]);
    const html = editor.getHTML();
    expect(html).toContain(
      `<div data-type="video" class="lexion-video"><iframe src="${nocookie}" title="Song"`
    );
    expect(html).toContain('referrerpolicy="strict-origin-when-cross-origin"');
    expect(html).not.toContain("tracker.example");
  });

  test("a src from JSON is checked when written", () => {
    const editor = new LexionEditor({
      doc: {
        type: "doc",
        content: [{ type: "video", attrs: { src: "https://evil.example/x" } }]
      } as JSONDocument,
      extensions: [StarterKit, Video]
    });
    const element = document.createElement("div");
    document.body.appendChild(element);
    controllers.push(new LexionViewController({ element, editor }));
    expect(element.querySelector("iframe")?.hasAttribute("src")).toBe(false);
  });

  test("setVideo takes page URLs and refuses others", () => {
    const { editor } = mount();
    expect(editor.commands.setVideo({ src: "https://evil.example/v" })).toBe(false);
    expect(editor.commands.setVideo({ src: `https://youtu.be/${id}`, title: "Clip" })).toBe(true);
    const video = editor.doc.content.content.find((node) => node.type.name === "video");
    expect(video?.attrs).toEqual({ src: nocookie, title: "Clip" });
  });

  test("embedPastedLinks turns a pasted video link into an embed", () => {
    const paste = (options: Partial<VideoOptions>, text: string) => {
      const { editor, view } = mount(options);
      const event = {
        clipboardData: { getData: (type: string) => (type === "text/plain" ? text : "") },
        preventDefault: vi.fn()
      } as unknown as ClipboardEvent;
      const handled = view.someProp("handlePaste", (handler) => handler(view, event, Slice.empty));
      return { handled: Boolean(handled), editor };
    };
    const on = paste({ embedPastedLinks: true }, `https://youtu.be/${id}`);
    expect(on.handled).toBe(true);
    expect(on.editor.doc.content.content.some((node) => node.type.name === "video")).toBe(true);
    expect(paste({ embedPastedLinks: true }, `watch https://youtu.be/${id}`).handled).toBe(false);
    expect(paste({}, `https://youtu.be/${id}`).handled).toBe(false);
  });
});

describe("Audio", () => {
  test("parses <audio> with a safe src (or a <source>), writes controls", () => {
    const { editor } = mount();
    editor.setContent(
      '<audio src="/podcast.mp3" title="Episode 1"></audio>' +
        '<audio controls><source src="https://cdn.example.com/a.ogg" type="audio/ogg"></audio>' +
        '<audio src="javascript:alert(1)"></audio>'
    );
    const audios = editor.doc.content.content.filter((node) => node.type.name === "audio");
    expect(audios.map((node) => node.attrs["src"])).toEqual([
      "/podcast.mp3",
      "https://cdn.example.com/a.ogg"
    ]);
    expect(editor.getHTML()).toContain(
      '<audio src="/podcast.mp3" title="Episode 1" controls="" preload="metadata" class="lexion-audio"></audio>'
    );
  });

  test("setAudio checks the src", () => {
    const { editor } = mount();
    expect(editor.commands.setAudio({ src: "data:audio/mp3;base64,AAAA" })).toBe(false);
    expect(editor.commands.setAudio({ src: "https://cdn.example.com/a.mp3" })).toBe(true);
  });
});
