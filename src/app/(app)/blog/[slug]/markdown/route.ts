import { blogPostUrl, getBlogPost } from '@/lib/blog';
import { BLOG_MARKDOWN_SLUGS, blogPostMarkdown, hasBlogMarkdown } from '@/lib/blog-markdown';

// Наружу текст отдаётся по адресу /blog/<слаг>.md: сюда его переводит rewrites в next.config.ts.
export const dynamic = 'force-static';
export const dynamicParams = false;

export function generateStaticParams() {
  return BLOG_MARKDOWN_SLUGS.map((slug) => ({ slug }));
}

export async function GET(_request: Request, { params }: {
  params: Promise<{ slug: string }>;
}): Promise<Response> {
  const { slug } = await params;
  const post = hasBlogMarkdown(slug) ? getBlogPost(slug) : null;
  if (!post) return new Response('Not found', { status: 404 });

  return new Response(blogPostMarkdown(post), {
    headers: {
      'Content-Type': 'text/markdown; charset=utf-8',
      Link: `<${blogPostUrl(post.slug)}>; rel="canonical"`,
      'Cache-Control': 'public, max-age=0, s-maxage=3600, stale-while-revalidate=86400',
    },
  });
}
