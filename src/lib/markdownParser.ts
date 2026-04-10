/** Lightweight client-side markdown utilities for instant UI feedback. */

/** Extract [[wiki-links]] from markdown text, returns target names without .md */
export function extractWikiLinks(content: string): string[] {
  const links: string[] = [];
  const regex = /\[\[([^\]]+)\]\]/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(content)) !== null) {
    const inner = match[1];
    // Strip alias: [[Target|Alias]] → "Target"
    const target = inner.split('|')[0];
    // Strip anchor: [[File#Section]] → "File"
    const clean = target.split('#')[0].trim();
    if (clean) links.push(clean);
  }
  return [...new Set(links)];
}

/** Extract #tags from text (not headings) */
export function extractTags(content: string): string[] {
  const tags: string[] = [];
  // Match #tag not preceded by # (which would be a heading)
  const regex = /(?<![#])\B#([\w/_-]+)/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(content)) !== null) {
    tags.push(match[1]);
  }
  return [...new Set(tags)];
}

/** Render markdown to HTML using a basic remark pipeline */
export async function renderMarkdown(content: string): Promise<string> {
  const { unified } = await import('unified');
  const { default: remarkParse } = await import('remark-parse');
  const { default: remarkHtml } = await import('remark-html');

  const file = await unified()
    .use(remarkParse)
    .use(remarkHtml, { sanitize: false })
    .process(content);

  // Replace [[wiki-links]] with anchor tags in the rendered HTML
  return String(file).replace(
    /\[\[([^\]]+)\]\]/g,
    (_, inner) => {
      const target = inner.split('|')[0].split('#')[0].trim();
      const label = inner.includes('|') ? inner.split('|')[1] : target;
      return `<a class="wiki-link" data-target="${encodeURIComponent(target)}">${label}</a>`;
    }
  );
}
