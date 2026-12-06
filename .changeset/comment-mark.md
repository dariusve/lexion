---
"@lexion-rte/starter-kit": minor
"@lexion-rte/web": patch
---

`CommentMark` extension: anchors comment ids to text with a `comment` mark (`<span data-comment-id>`). Comments may overlap and are not extended by typing at their edges, and pasted content does not copy their ids. Commands `setComment(id)`, `unsetComment(id)` and `setActiveComment(id)`; `findComments(doc)` and `getCommentIdsAt(state)` read them, and `onSelectionComments` reports the ids at the cursor. The comments themselves stay in the app. The web stylesheet highlights commented text.
