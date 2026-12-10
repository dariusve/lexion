# Lexion API (`@lexion-rte/api`)

Fastify HTTP service wrapping `@lexion-rte/core`, `@lexion-rte/starter-kit`, and `@lexion-rte/tools`.

## Endpoints

- `GET /health`: service health check
- `POST /documents/from-text`: convert plain text to a Lexion JSON document
- `POST /documents/to-text`: convert a Lexion JSON document to plain text
- `POST /documents/from-html`: convert HTML to a Lexion JSON document
- `POST /documents/to-html`: convert a Lexion JSON document to HTML
- `POST /commands/execute`: execute a starter-kit command against a document

See [docs/BACKEND_SERVICES.md](../../docs/BACKEND_SERVICES.md) for request/response schemas and operational details.

## Run

From the repository root:

```bash
pnpm install
pnpm dev:api
```

Or directly:

```bash
pnpm --filter @lexion-rte/api build
pnpm --filter @lexion-rte/api start
```

The server listens on `PORT` (default `3001`) and `HOST` (default `127.0.0.1`).
