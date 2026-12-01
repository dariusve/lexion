# Backend Services

## `apps/api`

Fastify service for editor-related server operations.

This app is currently a neutral developer service. If commercial APIs are added later, entitlement checks should be enforced at the route or service layer rather than in editor core packages.

Every route uses an editor with the starter kit (`starterKitExtension`), so documents must fit the starter-kit schema.

### Endpoints
- `GET /health`
  - response: `{ "status": "ok", "service": "api" }`
- `POST /documents/from-text`
  - body: `{ "text": string }`
  - response: `{ "document": JSONDocument }`
- `POST /documents/to-text`
  - body: `{ "document": JSONDocument }`
  - response: `{ "text": string }`
- `POST /documents/from-html`
  - body: `{ "html": string }`
  - response: `{ "document": JSONDocument }` (parsed with the starter-kit schema; scripts, handlers and unsafe links are dropped)
- `POST /documents/to-html`
  - body: `{ "document": JSONDocument }`
  - response: `{ "html": string }`
- `POST /commands/execute`
  - body: `{ "document": JSONDocument, "command": string, "args"?: unknown[] }`
  - response: `{ "executed": boolean, "document": JSONDocument }`

HTML conversion uses `@lexion-rte/tools` without a browser DOM (no jsdom).

### Errors
A malformed body, a document the schema does not allow (`Invalid document: …`) or an unknown command returns `400` with `{ "error": string }`.

### Run
```bash
pnpm dev:api
# or
pnpm --filter @lexion-rte/api build
pnpm --filter @lexion-rte/api start
```

The server listens on `0.0.0.0:3001`; set `PORT` and `HOST` to change it.

## Commercial Services

Commercial collaboration and other premium backend services are intentionally not included in this public repository.
