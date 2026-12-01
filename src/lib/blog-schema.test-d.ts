import { expectTypeOf, it } from 'vitest';
import type { BlogPost } from './blog';

it('supports optional short answers, dated sources, and related lessons', () => {
  expectTypeOf<Pick<BlogPost, 'shortAnswer' | 'sources' | 'relatedLessons'>>()
    .toEqualTypeOf<{
      shortAnswer?: string;
      sources?: readonly { url: string; date: string }[];
      relatedLessons?: readonly { path: string; title: string }[];
    }>();
});
