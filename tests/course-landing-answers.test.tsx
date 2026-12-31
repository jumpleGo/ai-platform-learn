import { beforeAll, describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import type { CourseWithLessons } from '@/lib/db/courses';
import CourseLandingPage from '@/app/(app)/courses/[courseSlug]/page';

// Рендерим настоящую серверную страницу; БД, сессия и интерактивные CTA
// заменены, чтобы проверка не требовала ключей и не отправляла события.
const { catalog } = vi.hoisted(() => ({ catalog: vi.fn() }));
vi.mock('@/lib/db/courses', () => ({ getPublishedCoursesWithLessons: catalog }));
vi.mock('@/lib/session', () => ({ getSession: async () => null }));
vi.mock('@/lib/db/subscriptions', () => ({ getSubscription: vi.fn() }));
vi.mock('@/lib/db/progress', () => ({ getCompletedLessonIds: vi.fn() }));
vi.mock('next/headers', () => ({ cookies: async () => ({ get: () => undefined }) }));
vi.mock('@/components/payment/course-buy-button', () => ({ CourseBuyButton: () => null }));
vi.mock('@/components/payment/tariff-cards', () => ({ TariffCards: () => null }));
vi.mock('@/components/lead-capture', () => ({ LeadCapture: () => null }));
vi.mock('@/components/vibe-guest-cta', () => ({ VibeGuestCta: () => null }));
vi.mock('@/components/experiment-exposure', () => ({ ExperimentExposure: () => null }));

function courseFixture(slug: string): CourseWithLessons {
  return {
    id: `document-${slug}`, slug, title: 'Курс для новичков', description: '',
    published: true, isTest: false, coverUrl: null, order: 1, access: 'paid',
    lessons: [{ id: 'intro', number: 1, title: 'Вступление', access: 'free', published: true }],
  } as CourseWithLessons;
}

// Повторные проверки используют тот же HTML стандартной фикстуры. Изменённые
// данные курса всегда рендерим заново, чтобы проверить выбор бесплатного урока.
const defaultLandings = new Map<string, string>();

async function renderLanding(slug = 'claude-code-agents', variant = 'control', course?: CourseWithLessons) {
  catalog.mockResolvedValue([course ?? courseFixture(slug)]);
  const cacheKey = `${slug}:${variant}`;
  if (!course && defaultLandings.has(cacheKey)) return defaultLandings.get(cacheKey)!;
  const html = renderToStaticMarkup(await CourseLandingPage({
    params: Promise.resolve({ courseSlug: slug }),
    searchParams: Promise.resolve({ exp_agents_landing_blocks: variant }),
  }));
  if (!course) defaultLandings.set(cacheKey, html);
  return html;
}

const plain = (html: string) => html.replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();

// daadd29: блок ответов новичкам убран, вопросы собраны в одном блоке ближе к концу страницы
function answersBlock(html: string) {
  const block = [...html.matchAll(/<section\b[^>]*>([\s\S]*?)<\/section>/g)]
    .find((match) => plain(match[1]).startsWith('Как проходит обучение: вопросы и ответы'));
  expect(block, 'Свёрнутые ответы должны быть на странице').toBeDefined();
  expect(block!.index).toBeGreaterThan(html.indexOf('id="pricing"'));
  return block![1];
}

function answers(html: string) {
  return [...answersBlock(html).matchAll(/<details\b([^>]*)>\s*<summary\b[^>]*>([\s\S]*?)<\/summary>([\s\S]*?)<\/details>/g)]
    .map(([, attributes, question, answer]) => ({ attributes, question: plain(question), answer: plain(answer) }));
}

function faqPages(html: string) {
  return [...html.matchAll(/<script\b[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)]
    .flatMap((match) => {
      const data = JSON.parse(match[1]);
      return data['@graph'] ?? [data];
    })
    .filter((item) => item['@type'] === 'FAQPage');
}

describe('Свёрнутые ответы новичкам на лендинге Claude Code', () => {
  beforeAll(async () => {
    for (const variant of ['control', 'core']) {
      await renderLanding('claude-code-agents', variant);
    }
  });

  it.each(['control', 'core'])('показывает 8 ответов в закрытых details после тарифов (%s)', async (variant) => {
    const html = await renderLanding('claude-code-agents', variant);
    expect(html).not.toContain('id="beginner-answers"');
    expect(answersBlock(html)).not.toMatch(/[\s"]hidden[\s"=>]/);
    const items = answers(html);
    expect(items).toHaveLength(8);
    for (const { attributes, answer } of items) {
      expect(attributes).not.toMatch(/(?:^|\s)open(?:\s|=|$)/);
      expect(answer.length).toBeGreaterThan(0);
    }
    expect(plain(answersBlock(html))).not.toMatch(/бесплатн\S* курс/iu);
  });

  // daadd29: блок бесплатных уроков убран, какой бы номер у урока ни был.
  // №2787: осталась ровно одна ссылка, слова «Вводный урок» ведут на урок 1
  it.each([1, 3])('уводит гостя только ссылкой «Вводный урок» на урок 1, бесплатный урок %s', async (number) => {
    const course = courseFixture('claude-code-agents');
    course.lessons[0].number = number;
    const html = await renderLanding(course.slug!, 'control', course);
    expect(html).not.toContain('id="after-pricing"');
    expect(html.match(/href="[^"]*\/lessons\//g)).toHaveLength(1);
    const lessonLinks = [...html.matchAll(/<a\b[^>]*href="([^"]*\/lessons\/[^"]*)"[^>]*>([\s\S]*?)<\/a>/g)];
    expect(lessonLinks.map(([, href, text]) => [href, plain(text)]))
      .toEqual([['/courses/claude-code-agents/lessons/1', 'Вводный урок']]);
  });

  it.each(['control', 'core'])('содержит один FAQPage ровно с теми вопросами и ответами, что видны на странице (%s)', async (variant) => {
    const html = await renderLanding('claude-code-agents', variant);
    expect(faqPages(html)).toHaveLength(1);
    const schema = faqPages(html)[0].mainEntity.map((item: { name: string; acceptedAnswer: { text: string } }) => ({
      question: plain(item.name), answer: plain(item.acceptedAnswer.text),
    }));
    expect(schema).toEqual(answers(html).map(({ question, answer }) => ({ question, answer })));
    expect(new Set(schema.map((item: { question: string }) => item.question)).size).toBe(8);
  });

  it('одинаково рендерит ответы и FAQ-разметку в обоих вариантах A/B', async () => {
    const control = await renderLanding('claude-code-agents', 'control');
    const core = await renderLanding('claude-code-agents', 'core');
    expect(answersBlock(control)).toBe(answersBlock(core));
    expect(faqPages(control)).toEqual(faqPages(core));
  });

  it.each(['vibecoding', 'other-course'])('не добавляет блок или FAQPage другому курсу (%s)', async (slug) => {
    const html = await renderLanding(slug);
    expect(html).not.toContain('id="beginner-answers"');
    expect(faqPages(html)).toHaveLength(0);
  });
});
