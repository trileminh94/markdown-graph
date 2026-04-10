import { useEffect, useRef, useState, CSSProperties } from 'react';
import { renderMarkdown } from '../../lib/markdownParser';
import './Preview.css';

interface PreviewProps {
  content: string;
  onWikiLinkClick: (target: string) => void;
  style?: CSSProperties;
}

export default function Preview({ content, onWikiLinkClick, style }: PreviewProps) {
  const [html, setHtml] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let cancelled = false;
    renderMarkdown(content).then((result) => {
      if (!cancelled) setHtml(result);
    });
    return () => { cancelled = true; };
  }, [content]);

  // Intercept wiki-link clicks inside the HTML preview
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const handler = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      const link = target.closest<HTMLAnchorElement>('a.wiki-link');
      if (link) {
        e.preventDefault();
        const name = decodeURIComponent(link.dataset.target ?? '');
        if (name) onWikiLinkClick(name);
      }
    };
    container.addEventListener('click', handler);
    return () => container.removeEventListener('click', handler);
  }, [onWikiLinkClick]);

  return (
    <div
      ref={containerRef}
      className="preview"
      style={style}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}
