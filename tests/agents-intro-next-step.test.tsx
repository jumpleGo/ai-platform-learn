import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it, vi } from 'vitest';
import { AgentsIntroNextStep } from '@/components/agents-intro-next-step';

vi.mock('@/lib/analytics/track-client', () => ({ track: vi.fn() }));

// Блок виден сразу при открытии урока и о просмотре видео не знает (#2670)
it('подсказывает шаг после видео и не объявляет урок завершённым', () => {
  const text = renderToStaticMarkup(<AgentsIntroNextStep />).replace(/<[^>]*>/g, ' ');
  expect(text).not.toMatch(/заверш|законч|окончен|пройден|просмотрен/iu);
  expect(text).toContain('Следующий шаг после этого видео');
  expect(text).toContain('Посмотреть программу и цены');
});
