import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Markdown } from '@/components/markdown';
import { BLOG_POSTS, getBlogPost } from '@/lib/blog';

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

describe('Разметка внутри жирного (#2672)', () => {
  const render = (source: string) => renderToStaticMarkup(<Markdown source={source} variant="read" />);
  const visible = (html: string) => html.replace(/<[^>]+>/g, '');

  it('ссылка внутри жирного — рабочая ссылка жирным, без скобок и адреса в тексте', () => {
    const html = render('**[Справка](https://example.com/a-b_c)** — пояснение');

    expect(html).toMatch(/<strong[^>]*><a href="https:\/\/example\.com\/a-b_c"[^>]*>Справка<\/a><\/strong>/);
    // Свой вес у ссылки перебил бы жирный шрифт родителя
    expect(html).toMatch(/<a [^>]*class="font-black /);
    expect(html).not.toContain('font-medium');
    expect(visible(html)).toBe('Справка — пояснение');
  });

  it('обе ссылки в статье о проверке возраста ведут на справку Anthropic', () => {
    const html = render(getBlogPost('kak-claude-proveryaet-vozrast')!.body);
    const hrefs = Array.from(html.matchAll(/<strong[^>]*><a href="([^"]+)"/g), ([, href]) => href);

    expect(hrefs).toEqual([
      'https://support.claude.com/en/articles/15171100-age-assurance-on-claude',
      'https://support.claude.com/en/articles/13117299-minimum-age-requirement-access-restriction',
    ]);
  });

  it('ни в одной статье нет сырой ссылки внутри жирного', () => {
    // Рендер всех статей долгий: берём те, где после ** в той же строке есть ссылка
    const raw = BLOG_POSTS.filter(({ body }) => /\*\*.*\]\(/.test(body)).flatMap(({ slug, body }) =>
      Array.from(render(body).matchAll(/<strong[^>]*>(.*?)<\/strong>/g), ([, inner]) => visible(inner))
        .filter((text) => text.includes(']('))
        .map((text) => `${slug}: ${text}`));

    expect(raw).toEqual([]);
  });

  it('небезопасный адрес внутри жирного остаётся текстом', () => {
    expect(render('**[Урок](javascript:alert)**')).toContain('>Урок</strong>');
  });

  it('код и клавиши внутри жирного выводятся так же, как вне его', () => {
    const html = render('**Файл `tool_choice` и Shift+Tab**');

    expect(html).toMatch(/<strong[^>]*>Файл <code[^>]*>tool_choice<\/code> и /);
    expect(html.match(/<kbd\b/g)).toHaveLength(2);
  });

  it.each(['обычный текст', '5 * 3 * 2', 'a *b* c', 'my_file_name', '[без адреса]'])(
    'жирный «%s» выводится как есть',
    (text) => {
      expect(render(`**${text}**`)).toBe(
        `<div><p class="mt-4 text-[1.0625rem]/[1.7] text-pretty text-brand-charcoal/90 first:mt-0 sm:text-[1.125rem]/[1.72]"><strong class="font-black text-brand-navy">${text}</strong></p></div>`,
      );
    },
  );

  it('ссылка вне жирного сохраняет прежний вид', () => {
    expect(renderLink('/free/chto-takoe-llm')).toContain('class="font-medium text-primary underline ');
  });

  it('повторные и незакрытые звёздочки не зацикливают разбор', () => {
    for (const source of ['****', '***a***', '****a****', '**a **b** c**', '**[a](b', '*'.repeat(2000), '**a'.repeat(500)]) {
      expect(typeof render(source)).toBe('string');
    }
  });
});
