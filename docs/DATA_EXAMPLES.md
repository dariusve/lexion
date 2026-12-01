# Lexion Data Examples

This page shows practical examples of data returned by Lexion APIs. All examples use an editor with `StarterKit`; node and mark names are the starter kit's (`strong`, `em`, `bullet_list`, `list_item`, …), see the [Extensions Reference](EXTENSIONS_REFERENCE.md).

## `@lexion-rte/core` - `editor.getJSON()`

The starter kit keeps an empty paragraph at the end of the document (so the cursor can always move below a list or code block), so documents that end in another block come back with a trailing `{ "type": "paragraph" }`.

```json
{
  "type": "doc",
  "content": [
    {
      "type": "paragraph",
      "content": [
        { "type": "text", "text": "Hello " },
        { "type": "text", "marks": [{ "type": "strong" }], "text": "Lexion" }
      ]
    },
    {
      "type": "heading",
      "attrs": { "level": 2 },
      "content": [{ "type": "text", "text": "Section title" }]
    },
    {
      "type": "bullet_list",
      "content": [
        {
          "type": "list_item",
          "content": [
            {
              "type": "paragraph",
              "content": [{ "type": "text", "text": "First item" }]
            }
          ]
        }
      ]
    },
    { "type": "paragraph" }
  ]
}
```

## Adapters - Change Callback Value

Every adapter's `onChange` (and `update:modelValue` / `change` in Vue and Nuxt) receives the same `JSONDocument` shape used by core.

```json
{
  "type": "doc",
  "content": [
    {
      "type": "paragraph",
      "content": [{ "type": "text", "text": "Current editor value" }]
    }
  ]
}
```

## `@lexion-rte/tools`

For the document above:

### `toHTML(editor)`

```html
<p>Hello <strong>Lexion</strong></p><h2>Section title</h2><ul><li><p>First item</p></li></ul><p></p>
```

### `toText(editor)`

Blocks are separated by a blank line:

```txt
Hello Lexion

Section title

First item
```

### `toMarkdown(editor)` (`@lexion-rte/tools/markdown`)

```md
Hello **Lexion**

## Section title

* First item
```

## `apps/api` Response Examples

### `POST /documents/from-text`

```json
{
  "document": {
    "type": "doc",
    "content": [
      {
        "type": "paragraph",
        "content": [{ "type": "text", "text": "Imported text value" }]
      }
    ]
  }
}
```

### `POST /documents/to-text`

```json
{
  "text": "Imported text value"
}
```

### `POST /documents/from-html`

Request `{ "html": "<p><strong>Hi</strong><script>x</script></p>" }`:

```json
{
  "document": {
    "type": "doc",
    "content": [
      {
        "type": "paragraph",
        "content": [{ "type": "text", "text": "Hi", "marks": [{ "type": "strong" }] }]
      }
    ]
  }
}
```

### `POST /documents/to-html`

```json
{
  "html": "<p><strong>Hi</strong></p>"
}
```

### `POST /commands/execute`

```json
{
  "executed": true,
  "document": {
    "type": "doc",
    "content": [
      {
        "type": "paragraph",
        "content": [{ "type": "text", "text": "Updated value after command" }]
      }
    ]
  }
}
```

## Commercial Data Flows

Commercial collaboration and AI payload shapes are intentionally omitted from the public repository documentation.

The public repo documents only community package inputs and outputs.
