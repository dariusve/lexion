---
"@lexion-rte/tools": minor
---

The JSON converters for camelCase ProseMirror JSON (`bulletList`, `codeBlock`, `bold`…) have neutral names: `fromCamelCaseJSON`, `toCamelCaseJSON`, `setCamelCaseJSON`, `getCamelCaseJSON`, `camelCaseNodeNames`, `camelCaseMarkNames`, `camelCaseAttributeNames` and `CamelCaseJSONOptions`. The previous names still work as deprecated aliases and will be removed before 1.0. The migration guide is now `docs/MIGRATING.md`.
