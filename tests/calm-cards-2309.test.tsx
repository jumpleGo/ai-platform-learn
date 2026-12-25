import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { CourseBadge } from '@/components/course-badge';
import { CoverCard } from '@/components/cover-card';
import { StudentLink } from '@/components/student-link';

vi.mock('@/lib/analytics/track-client', () => ({ track: vi.fn() }));

const LOUD = /\bbg-brand-(?:sky|yellow|green|red|navy|forest)\b/;

function card(index: number, imageUrl: string | null = null) {
  return renderToStaticMarkup(
    <CoverCard href="/courses/vibecoding" title="Курс" badge="Скоро" imageUrl={imageUrl} index={index} />,
  );
}

describe('спокойные карточки #2309', () => {
  it.each([null, '/cover.webp'])('номер карточки меняет только задержку появления (обложка: %s)', (imageUrl) => {
    const looks = Array.from({ length: 9 }, (_, i) => card(i, imageUrl).replace(/--rise-delay:[^";]+/, ''));
    expect(new Set(looks).size).toBe(1);
    expect(card(0)).not.toBe(card(1));
    expect(looks[0]).not.toMatch(LOUD);
  });

  it('состояние карточки подписано словом, а не только цветом', () => {
    expect(card(0)).toContain('Скоро');
    const free = renderToStaticMarkup(<CourseBadge text="Бесплатно" />);
    expect(free).toContain('Бесплатно');
    expect(free).not.toMatch(LOUD);
  });

  it('ссылка на набор тихая на главной и прежняя в сцене', () => {
    expect(renderToStaticMarkup(<StudentLink place="classic" />)).not.toMatch(LOUD);
    expect(renderToStaticMarkup(<StudentLink place="scene" />)).toMatch(LOUD);
  });
});
