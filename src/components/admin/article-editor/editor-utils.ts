import type { Editor } from "@tiptap/react";

export function moveBlockNode(
  editor: Editor,
  pos: number | undefined,
  direction: -1 | 1,
) {
  if (typeof pos !== "number" || pos < 0) {
    return false;
  }
  const { state } = editor;
  const node = state.doc.nodeAt(pos);
  if (!node) {
    return false;
  }

  const $pos = state.doc.resolve(pos);
  const parent = $pos.parent;
  const index = $pos.index();

  if (direction === -1) {
    if (index <= 0) {
      return false;
    }
    const previous = parent.child(index - 1);
    const start = pos - previous.nodeSize;
    const tr = state.tr.replaceWith(start, pos + node.nodeSize, [
      node,
      previous,
    ]);
    editor.view.dispatch(tr);
    return true;
  }

  if (index >= parent.childCount - 1) {
    return false;
  }
  const next = parent.child(index + 1);
  const end = pos + node.nodeSize + next.nodeSize;
  const tr = state.tr.replaceWith(pos, end, [next, node]);
  editor.view.dispatch(tr);
  return true;
}

export function applyTextAlign(
  editor: Editor,
  alignment: "left" | "center" | "right" | "justify",
) {
  const { state } = editor;
  const { from, to } = state.selection;
  const tr = state.tr;
  let changed = false;

  state.doc.nodesBetween(from, to, (node, pos) => {
    if (
      node.isTextblock &&
      (node.type.name === "paragraph" || node.type.name === "heading")
    ) {
      tr.setNodeMarkup(pos, undefined, {
        ...node.attrs,
        textAlign: alignment,
      });
      changed = true;
    }
  });

  if (!changed) {
    const { $from } = state.selection;
    if (
      $from.parent.isTextblock &&
      ($from.parent.type.name === "paragraph" ||
        $from.parent.type.name === "heading")
    ) {
      const pos = $from.before($from.depth);
      tr.setNodeMarkup(pos, undefined, {
        ...$from.parent.attrs,
        textAlign: alignment,
      });
      changed = true;
    }
  }

  if (changed) {
    editor.view.dispatch(tr);
  }
  return changed;
}

export function insertBlockAt(
  editor: Editor,
  position: number | null,
  content: Record<string, unknown>,
) {
  if (typeof position === "number" && position >= 0) {
    const resolved = Math.min(position, editor.state.doc.content.size);
    editor
      .chain()
      .focus()
      .insertContentAt(resolved, content, { updateSelection: true })
      .run();
    return;
  }
  editor.chain().focus().insertContent(content).run();
}
