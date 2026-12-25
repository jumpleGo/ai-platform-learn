import { blogPostUrl, type BlogPost } from '@/lib/blog';
import { SITE_URL } from '@/lib/site';

// Статьи, у которых есть текстовая версия /blog/<слаг>.md для ИИ-помощников (#2321).
// Единственный список: по нему работают proxy, маршрут и ссылка в head страницы.
export const BLOG_MARKDOWN_SLUGS: readonly string[] = [
  'dots-chatgpt-chto-eto',
  'kak-ustanovit-chatgpt-na-android',
  'kak-zagruzhat-dokumenty-v-chatgpt',
  'kak-claude-proveryaet-vozrast',
  'avtonomnye-ii-agenty-eksperiment',
];

export function hasBlogMarkdown(slug: string): boolean {
  return BLOG_MARKDOWN_SLUGS.includes(slug);
}

export function blogMarkdownUrl(slug: string): string {
  return `${blogPostUrl(slug)}.md`;
}

// Тело статьи уже хранится в Markdown: добавляем то, что страница показывает вокруг него.
// Ссылки от корня сайта делаем полными, чтобы они работали и вне страницы.
export function blogPostMarkdown(post: BlogPost): string {
  const parts = [
    `# ${post.title}`,
    post.lead,
    `Дата публикации: ${post.published}\nОбычная страница: ${blogPostUrl(post.slug)}`,
  ];
  const shortAnswer = post.shortAnswer?.trim();
  if (shortAnswer) parts.push('## Короткий ответ', shortAnswer);
  parts.push(post.body.trim().replace(/\]\(\/(?!\/)/g, `](${SITE_URL}/`));
  if (post.faq.length > 0) {
    parts.push('## Частые вопросы', ...post.faq.flatMap((item) => [`### ${item.question}`, item.answer]));
  }
  return `${parts.join('\n\n')}\n`;
}
