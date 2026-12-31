import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import CourseLandingPage from '@/app/(app)/courses/[courseSlug]/page';

// Literal catalog fixture: no database, credentials or moving git references.
vi.stubGlobal('React', React);
vi.mock('@/lib/db/courses', () => ({
  getPublishedCoursesWithLessons: async () => [{
    id: 'course', slug: 'claude-code-agents', title: 'Курс для новичков',
    description: '', published: true, isTest: false, coverUrl: null, order: 1, access: 'paid',
    lessons: [{ id: 'intro', number: 1, title: 'Вступление', access: 'free', published: true }],
  }],
}));
vi.mock('@/lib/session', () => ({ getSession: async () => null }));
vi.mock('@/lib/db/subscriptions', () => ({ getSubscription: vi.fn() }));
vi.mock('@/lib/db/progress', () => ({ getCompletedLessonIds: vi.fn() }));
vi.mock('next/headers', () => ({ cookies: async () => ({ get: () => undefined }) }));
vi.mock('@/components/payment/course-buy-button', () => ({ CourseBuyButton: () => null }));
vi.mock('@/components/payment/tariff-cards', () => ({ TariffCards: () => null }));
vi.mock('@/components/lead-capture', () => ({ LeadCapture: () => null }));
vi.mock('@/components/vibe-guest-cta', () => ({ VibeGuestCta: () => null }));
vi.mock('@/components/experiment-exposure', () => ({ ExperimentExposure: () => null }));

// daadd29: отдельный блок ответов новичкам убран, вопросы собраны в блоке в конце страницы
const answerStarts = [
  'Введение и 8 практических уроков.',
  'Да, стартуем с установки и терминала.',
  'Нет. Можно прийти с идеей',
  'Вы настроите помощника, который пишет в вашем стиле',
  'Около 3-4 часов в неделю.',
  'Закроются только уроки и конспекты на платформе.',
  'Это личный чат со мной в Telegram',
  'Для практики нужен Claude Code.',
];
const plain = (html: string) => html.replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();

describe('Course beginner answers are available on demand', () => {
  it.each(['control', 'core'])('keeps the hero short and all answers in closed details (%s)', async (variant) => {
    const html = renderToStaticMarkup(await CourseLandingPage({
      params: Promise.resolve({ courseSlug: 'claude-code-agents' }),
      searchParams: Promise.resolve({ exp_agents_landing_blocks: variant }),
    }));
    const hero = plain(html.match(/<section\b[^>]*>([\s\S]*?)<\/section>/)![1]);
    const section = [...html.matchAll(/<section\b[^>]*>([\s\S]*?)<\/section>/g)]
      .map((match) => match[1]).find((content) => plain(content).startsWith('Как проходит обучение: вопросы и ответы'))!;
    for (const answer of answerStarts) expect(hero).not.toContain(answer);

    const details = [...section.matchAll(/<details\b([^>]*)>([\s\S]*?)<\/details>/g)];
    expect(details).toHaveLength(8);
    const questions = details.map(([, attributes, content]) => {
      expect(attributes).not.toMatch(/(?:^|\s)open(?:\s|=|$)/);
      const summary = content.match(/^\s*<summary\b[^>]*>([\s\S]*?)<\/summary>/);
      expect(summary).not.toBeNull();
      for (const answer of answerStarts) expect(plain(summary![1])).not.toContain(answer);
      return plain(summary![1]);
    });
    expect(new Set(questions).size).toBe(8);
    expect(questions.filter((question) => question === 'Получится ли без опыта программирования?')).toHaveLength(1);
    const expanded = plain(details.map((match) => match[2]).join(' '));
    for (const answer of answerStarts) expect(expanded.split(answer), answer).toHaveLength(2);
    const outside = plain(section.replace(/<details\b[^>]*>[\s\S]*?<\/details>/g, ''));
    for (const answer of answerStarts) expect(outside).not.toContain(answer);
  });
});
