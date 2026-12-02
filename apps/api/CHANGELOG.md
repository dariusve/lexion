# @lexion-rte/api

## 0.2.0

### Minor Changes

- cb32177: DOM-free server HTML (#21): `renderHTML` / `generateHTML` render JSON to HTML from the schema's `toDOM` specs without a DOM (`toHTML` falls back to it when there is no `document`); `@lexion-rte/tools/server` adds `generateJSON`, `parseHTML`, `setHTML` and `createServerDocument` (linkedom, no jsdom). `fromHTML` / `toHTML` accept server documents without `document.implementation`. The API app gains `POST /documents/from-html` and `POST /documents/to-html`.

### Patch Changes

- Updated dependencies [1931628]
- Updated dependencies [24192ad]
- Updated dependencies [adb6826]
- Updated dependencies [2c2d7cf]
- Updated dependencies [3150fbb]
- Updated dependencies [42b4e09]
- Updated dependencies [c0aae6d]
- Updated dependencies [e20819f]
- Updated dependencies [238fd47]
- Updated dependencies [a6d3557]
- Updated dependencies [d736241]
- Updated dependencies [cb32177]
- Updated dependencies [c615236]
- Updated dependencies [1b0791f]
- Updated dependencies [850f6c5]
- Updated dependencies [e6aa389]
- Updated dependencies [d664c12]
- Updated dependencies [5d86882]
- Updated dependencies [05049e9]
  - @lexion-rte/core@0.4.0
  - @lexion-rte/starter-kit@0.5.0
  - @lexion-rte/tools@0.2.0

## 0.1.8

### Patch Changes

- Updated dependencies [4ecf830]
- Updated dependencies [52e08ff]
- Updated dependencies [4ecf830]
- Updated dependencies [4ecf830]
- Updated dependencies [584ab35]
- Updated dependencies [350bf23]
  - @lexion-rte/core@0.3.0
  - @lexion-rte/starter-kit@0.4.0
  - @lexion-rte/tools@0.1.7

## 0.1.7

### Patch Changes

- Updated dependencies [785eb57]
- Updated dependencies [785eb57]
- Updated dependencies [785eb57]
- Updated dependencies [785eb57]
  - @lexion-rte/core@0.2.0
  - @lexion-rte/starter-kit@0.3.0
  - @lexion-rte/tools@0.1.6

## 0.1.6

### Patch Changes

- Updated dependencies
  - @lexion-rte/starter-kit@0.2.2

## 0.1.5

### Patch Changes

- Updated dependencies [7679d1f]
  - @lexion-rte/starter-kit@0.2.1

## 0.1.4

### Patch Changes

- Updated dependencies [1d74f2e]
  - @lexion-rte/starter-kit@0.2.0
  - @lexion-rte/core@0.1.5
  - @lexion-rte/tools@0.1.5

## 0.1.3

### Patch Changes

- Updated dependencies
  - @lexion-rte/core@0.1.3
  - @lexion-rte/extensions@0.1.3
  - @lexion-rte/tools@0.1.3

## 0.1.2

### Patch Changes

- Updated dependencies
  - @lexion-rte/core@0.1.2
  - @lexion-rte/extensions@0.1.2
  - @lexion-rte/tools@0.1.2

## 0.1.1

### Patch Changes

- Updated dependencies
  - @lexion-rte/core@0.1.1
  - @lexion-rte/extensions@0.1.1
  - @lexion-rte/tools@0.1.1
