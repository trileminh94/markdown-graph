import { ViewPlugin, Decoration, DecorationSet, ViewUpdate, EditorView } from '@codemirror/view';
import { RangeSetBuilder } from '@codemirror/state';

/** Dispatched when user clicks a wiki-link in the editor */
export const WIKI_LINK_CLICK = 'wiki-link-click';

const wikiLinkMark = Decoration.mark({
  class: 'cm-wiki-link',
  inclusive: false,
});

export const wikiLinkPlugin = ViewPlugin.fromClass(
  class {
    decorations: DecorationSet;

    constructor(view: EditorView) {
      this.decorations = buildDecorations(view);
    }

    update(update: ViewUpdate) {
      if (update.docChanged || update.viewportChanged) {
        this.decorations = buildDecorations(update.view);
      }
    }
  },
  {
    decorations: (v) => v.decorations,
    eventHandlers: {
      click(event: MouseEvent, view: EditorView) {
        const target = event.target as HTMLElement;
        if (target.classList.contains('cm-wiki-link')) {
          const pos = view.posAtDOM(target);
          const line = view.state.doc.lineAt(pos);
          const text = line.text;

          // Find which [[link]] was clicked
          const regex = /\[\[([^\]]+)\]\]/g;
          let match: RegExpExecArray | null;
          while ((match = regex.exec(text)) !== null) {
            const start = line.from + match.index;
            const end = start + match[0].length;
            if (pos >= start && pos <= end) {
              const inner = match[1];
              const linkTarget = inner.split('|')[0].split('#')[0].trim();
              view.dom.dispatchEvent(
                new CustomEvent(WIKI_LINK_CLICK, {
                  detail: { target: linkTarget },
                  bubbles: true,
                })
              );
              return true;
            }
          }
        }
        return false;
      },
    },
  }
);

function buildDecorations(view: EditorView): DecorationSet {
  const builder = new RangeSetBuilder<Decoration>();
  const regex = /\[\[([^\]]+)\]\]/g;

  for (const { from, to } of view.visibleRanges) {
    const text = view.state.doc.sliceString(from, to);
    let match: RegExpExecArray | null;
    while ((match = regex.exec(text)) !== null) {
      const start = from + match.index;
      const end = start + match[0].length;
      builder.add(start, end, wikiLinkMark);
    }
  }

  return builder.finish();
}

/** CSS to inject into CodeMirror for wiki-link styling */
export const wikiLinkTheme = EditorView.baseTheme({
  '.cm-wiki-link': {
    color: 'var(--accent)',
    cursor: 'pointer',
    textDecoration: 'none',
    borderBottom: '1px solid var(--accent-dim)',
    '&:hover': {
      opacity: '0.85',
      borderBottomColor: 'var(--accent)',
    },
  },
});
