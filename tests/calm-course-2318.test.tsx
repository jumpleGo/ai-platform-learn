import { readFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import CourseLandingPage from '@/app/(app)/courses/[courseSlug]/page';
import { VibeComparisonSection } from '@/components/vibe-pipeline-visual';
import type { CourseWithLessons } from '@/lib/db/courses';

const { catalog } = vi.hoisted(() => ({ catalog: vi.fn() }));
vi.mock('@/lib/db/courses', () => ({ getPublishedCoursesWithLessons: catalog }));
vi.mock('@/lib/session', () => ({ getSession: async () => null }));
vi.mock('@/lib/db/subscriptions', () => ({ getSubscription: vi.fn() }));
vi.mock('@/lib/db/progress', () => ({ getCompletedLessonIds: vi.fn(), getStudyStreak: vi.fn() }));
vi.mock('next/headers', () => ({ cookies: async () => ({ get: () => undefined }) }));
vi.mock('@/components/payment/course-buy-button', () => ({ CourseBuyButton: () => null }));
vi.mock('@/components/payment/tariff-cards', () => ({ TariffCards: () => null }));
vi.mock('@/components/lead-capture', () => ({ LeadCapture: () => null }));
vi.mock('@/components/vibe-guest-cta', () => ({ VibeGuestCta: () => null }));
vi.mock('@/components/experiment-exposure', () => ({ ExperimentExposure: () => null }));
// У этих компонентов свои цвета и свои файлы: здесь проверяем только разметку самой страницы и схемы
vi.mock('@/components/case-cycle', () => ({ CaseCycle: () => null }));
vi.mock('@/components/testimonial-carousel', () => ({ TestimonialCarousel: () => null }));
vi.mock('@/components/scene/lemon', () => ({ Lemon: () => null }));
vi.mock('@/components/brand-logos', () => ({ BrandLogoRow: () => null, LogoStack: () => null, BrandLogo: () => null }));

const PAGE = 'src/app/(app)/courses/[courseSlug]/page.tsx';
const PIPELINE = 'src/components/vibe-pipeline-visual.tsx';

// Цветная плашка, рамка или полоска: яркий цвет бренда, цвет палитры Tailwind, свой hex или градиент
const LOUD_SURFACE = new RegExp([
  String.raw`\b(?:bg|border(?:-[lrtbxy])?|from|via|to)-(?:brand-(?:sky|yellow|green|red|forest)|goose-red|scarf-green)\b`,
  String.raw`\b(?:bg|border(?:-[lrtbxy])?|from|via|to)-(?:red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-\d+`,
  String.raw`\b(?:bg|border(?:-[lrtbxy])?|from|via|to)-\[(?:#|rgb|hsl|oklch)`,
  String.raw`(?:linear|radial|conic)-gradient\(`,
  String.raw`#[0-9a-f]{6}\b`,
].join('|'), 'gi');
// Крупные маркерные номера и надписи раньше красились в красный и зелёный
const LOUD_TEXT = /\btext-(?:brand-(?:sky|yellow|green|red|forest)|goose-red|scarf-green)\b/;

const loud = (markup: string) => markup.match(LOUD_SURFACE) ?? [];

async function renderPage(slug: string) {
  catalog.mockResolvedValue([{
    id: `document-${slug}`, slug, title: 'Курс', description: 'Практические уроки.',
    published: true, isTest: false, coverUrl: null, order: 1, access: 'paid',
    lessons: Array.from({ length: 7 }, (_, i) => ({
      id: `lesson-${i}`, number: i + 1, title: `Урок ${i + 1}`, description: '',
      access: i === 0 ? 'free' : 'paid', published: true,
    })),
  } as unknown as CourseWithLessons]);
  return renderToStaticMarkup(await CourseLandingPage({
    params: Promise.resolve({ courseSlug: slug }),
    searchParams: Promise.resolve({}),
  }));
}

describe('спокойная страница курса #2318', () => {
  // Исходник видит и ветки, которых нет в разметке ниже: плашку спеццены, вид оплатившего
  // daadd29: жёлтым выделены только две плашки подарка, коричневая рамка — у баннера без карточек тарифов
  it.each<[string, string[]]>([
    [PAGE, ['bg-brand-yellow', 'bg-brand-yellow', 'border-[#']],
    [PIPELINE, []],
  ])('в файле нет других цветных плашек и полосок: %s', (file, allowed) => {
    expect(loud(readFileSync(file, 'utf8'))).toEqual(allowed);
  });

  it.each(['vibecoding', 'claude-code-agents', 'it-vibecoding'])('страница %s в одной гамме', async (slug) => {
    const html = await renderPage(slug);
    expect(html).toContain('bg-card');
    // Единственное яркое место — карточка «Claude Code в подарок» у новичков
    const gift = /<div class="[^"]*\bbg-brand-yellow\b[^"]*"><div[^>]*>в подарок!<\/div>/g;
    expect(html.match(gift) ?? []).toHaveLength(slug === 'claude-code-agents' ? 1 : 0);
    expect(loud(html.replace(gift, ''))).toEqual([]);

    // Номера и надписи одного цвета: ни порядковый номер, ни название карточки его не меняют
    const markers = html.match(/<[^>]*\bfont-marker\b[^>]*>/g) ?? [];
    expect(markers.length).toBeGreaterThan(1);
    expect(markers.filter((tag) => LOUD_TEXT.test(tag))).toEqual([]);
  });

  it('маркерные надписи над выделенными карточками одного цвета', async () => {
    const html = await renderPage('it-vibecoding');
    const colors = ['vibe', 'JS, PHP', 'OMG!'].map((word) => (
      html.match(new RegExp(`style="color:([^;"]+)[^>]*>${word}</div>`))?.[1]
    ));
    expect(colors).toEqual(Array(3).fill('var(--color-brand-navy)'));
  });

  it('схема нейтральная, а её стороны подписаны словами', () => {
    const html = renderToStaticMarkup(<VibeComparisonSection />);
    expect(loud(html)).toEqual([]);
    expect(html).not.toMatch(LOUD_TEXT);
    for (const label of ['хаос', 'система', 'Итог:', 'Результат:']) expect(html).toContain(label);
  });
});
