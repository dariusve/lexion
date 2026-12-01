import Fastify, { type FastifyInstance } from "fastify";

import { LexionEditor, type JSONDocument } from "@lexion-rte/core";
import { starterKitExtension } from "@lexion-rte/starter-kit";
import { fromText, toHTML, toText } from "@lexion-rte/tools";
import { setHTML } from "@lexion-rte/tools/server";

interface FromTextBody {
  readonly text: string;
}

interface ToTextBody {
  readonly document: JSONDocument;
}

interface FromHTMLBody {
  readonly html: string;
}

interface ToHTMLBody {
  readonly document: JSONDocument;
}

interface ExecuteCommandBody {
  readonly document: JSONDocument;
  readonly command: string;
  readonly args?: readonly unknown[];
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

const isString = (value: unknown): value is string => typeof value === "string";

const isJSONDocument = (value: unknown): value is JSONDocument =>
  isRecord(value) && isString(value.type);

const createEditor = (document?: JSONDocument): LexionEditor =>
  new LexionEditor(
    document
      ? { doc: document, extensions: [starterKitExtension] }
      : { extensions: [starterKitExtension] }
  );

const tryCreateEditor = (
  document: JSONDocument | undefined
): { readonly editor: LexionEditor } | { readonly error: string } => {
  try {
    return { editor: createEditor(document) };
  } catch {
    return { error: "Invalid document payload" };
  }
};

export const buildApiServer = (): FastifyInstance => {
  const app = Fastify({
    logger: true
  });

  app.get("/health", async () => ({
    status: "ok",
    service: "api"
  }));

  app.post<{ Body: FromTextBody }>("/documents/from-text", async (request, reply) => {
    if (!isRecord(request.body) || !isString(request.body.text)) {
      return reply.code(400).send({ error: "Invalid request body" });
    }

    const editor = createEditor();
    fromText(editor, request.body.text);
    const document = editor.getJSON();
    editor.destroy();

    return { document };
  });

  app.post<{ Body: ToTextBody }>("/documents/to-text", async (request, reply) => {
    if (!isRecord(request.body) || !isJSONDocument(request.body.document)) {
      return reply.code(400).send({ error: "Invalid request body" });
    }

    const result = tryCreateEditor(request.body.document);
    if ("error" in result) {
      return reply.code(400).send({ error: result.error });
    }

    const { editor } = result;
    const text = toText(editor);
    editor.destroy();

    return { text };
  });

  // HTML conversion runs without a browser DOM: `setHTML` parses with a server document,
  // and `toHTML` falls back to the DOM-free renderer.
  app.post<{ Body: FromHTMLBody }>("/documents/from-html", async (request, reply) => {
    if (!isRecord(request.body) || !isString(request.body.html)) {
      return reply.code(400).send({ error: "Invalid request body" });
    }

    const editor = createEditor();
    setHTML(editor, request.body.html);
    const document = editor.getJSON();
    editor.destroy();

    return { document };
  });

  app.post<{ Body: ToHTMLBody }>("/documents/to-html", async (request, reply) => {
    if (!isRecord(request.body) || !isJSONDocument(request.body.document)) {
      return reply.code(400).send({ error: "Invalid request body" });
    }

    const result = tryCreateEditor(request.body.document);
    if ("error" in result) {
      return reply.code(400).send({ error: result.error });
    }

    const { editor } = result;
    const html = toHTML(editor);
    editor.destroy();

    return { html };
  });

  app.post<{ Body: ExecuteCommandBody }>("/commands/execute", async (request, reply) => {
    if (
      !isRecord(request.body) ||
      !isJSONDocument(request.body.document) ||
      !isString(request.body.command)
    ) {
      return reply.code(400).send({ error: "Invalid request body" });
    }

    const result = tryCreateEditor(request.body.document);
    if ("error" in result) {
      return reply.code(400).send({ error: result.error });
    }

    const { editor } = result;

    let executed = false;
    try {
      executed = editor.execute(request.body.command, ...(request.body.args ?? []));
    } catch (error) {
      editor.destroy();
      return reply.code(400).send({
        error: error instanceof Error ? error.message : "Command execution failed"
      });
    }

    const document = editor.getJSON();
    editor.destroy();

    return {
      executed,
      document
    };
  });

  return app;
};
