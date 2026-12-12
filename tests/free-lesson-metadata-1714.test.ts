import { describe, expect, it } from 'vitest';
import { generateMetadata } from '@/app/(app)/free/[slug]/page';
import { SITE_URL, STANDALONE_FREE_LESSONS } from '@/lib/free-lessons';

function firstImageUrl(images: unknown): string | undefined {
  const candidates = Array.isArray(images) ? images : [images];
  for (const candidate of candidates) {
    if (typeof candidate === 'string') return candidate;
    if (candidate instanceof URL) return candidate.toString();
    if (candidate && typeof candidate === 'object' && 'url' in candidate) {
      const url = candidate.url;
      if (typeof url === 'string') return url;
      if (url instanceof URL) return url.toString();
    }
  }
  return undefined;
}

describe('метаданные картинки бесплатных уроков #1714', () => {
  it('задаёт абсолютный og:image и twitter:image для gstack и сохраняет их остальным урокам', async () => {
    const expected = `${SITE_URL}/og-gelato.png`;

    for (const lesson of STANDALONE_FREE_LESSONS.filter((item) => item.published)) {
      const metadata = await generateMetadata({ params: Promise.resolve({ slug: lesson.slug }) });
      const ogImage = firstImageUrl(metadata.openGraph?.images);
      const twitterImage = firstImageUrl(metadata.twitter?.images);

      expect(new URL(ogImage!).origin, lesson.slug).toBe(SITE_URL);
      expect(ogImage, lesson.slug).toBe(expected);
      expect(twitterImage, lesson.slug).toBe(ogImage);
    }
  });
});
