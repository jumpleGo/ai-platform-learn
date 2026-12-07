import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Markdown } from '@/components/markdown';

function renderLink(href: string) {
  return renderToStaticMarkup(<Markdown source={`[Урок](${href})`} variant="read" />);
}

describe('Markdown links', () => {
  it('does not suppress the referrer on a link to a free lesson', () => {
    const href = '/free/chto-takoe-llm';
    const html = renderLink(href);

    expect(html).toContain(`href="${href}"`);
    expect(html).not.toContain('noreferrer');
  });

  it.each(['https://example.com/lesson', '//example.com/lesson', '/\\example.com/lesson'])(
    'preserves the external link attributes for %s',
    (href) => {
      const html = renderLink(href);

      expect(html).toContain(`href="${href}"`);
      expect(html).toContain('target="_blank"');
      expect(html).toContain('rel="noopener noreferrer"');
    },
  );

  it('renders only the label for an unsafe link', () => {
    const html = renderLink('javascript:alert');

    expect(html).toContain('>Урок</p>');
    expect(html).not.toMatch(/<a\b/);
  });
});
