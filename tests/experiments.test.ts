import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { EXPERIMENTS, getExperiment, pickVariant, type Experiment } from '../src/lib/experiments';
import GelateriaPage from '../src/app/gelateria/page';
import { GelateriaScene } from '../src/components/scene/gelateria-scene';
import { ExperimentExposure } from '../src/components/experiment-exposure';
import {
  AGENTS_LANDING_BLOCKS,
  VIBE_GUEST_BLOCKS,
  pickAgentsBlocks,
  pickLandingPairs,
} from '../src/lib/landing-blocks';

const { cookieJar } = vi.hoisted(() => ({ cookieJar: new Map<string, string>() }));
vi.stubGlobal('React', React);
vi.mock('next/headers', () => ({
  cookies: async () => ({
    get: (name: string) => (cookieJar.has(name) ? { name, value: cookieJar.get(name) } : undefined),
  }),
}));
vi.mock('@/components/scene/gelateria-scene', () => ({ GelateriaScene: () => null }));
vi.mock('@/components/home-variant-analytics', () => ({ HomeVariantAnalytics: () => null }));
vi.mock('@/components/experiment-exposure', () => ({ ExperimentExposure: () => null }));
vi.mock('@/lib/db/courses', () => ({ getPublishedCoursesWithLessons: async () => [] }));

const stopped = [
  ['vibe_landing_pairs', ['winner', 'plus_proof', 'plus_why']],
  ['agents_landing_blocks', ['control', 'core']],
  ['lesson_next_step', ['control', 'next_step']],
  ['lead_capture', ['control', 'form']],
  ['home_offer', ['control', 'offer']],
] as const;

const visitors = [
  'anonymous',
  ...Array.from({ length: 1000 }, (_, i) =>
    `f47ac10b-58cc-4372-a567-${i.toString(16).padStart(12, '0')}`),
];

describe('Остановка A/B по задачам #152 и #2105', () => {
  it('не оставляет активных тестов', () => {
    const active = Object.values<Experiment>(EXPERIMENTS)
      .filter((experiment) => experiment.status === 'running')
      .map((experiment) => experiment.key);
    expect(active).toEqual([]);
  });

  it.each(stopped)('%s сохраняет варианты и завершается без победителя', (key, variants) => {
    const experiment = getExperiment(key);
    expect(experiment.status).toBe('done');
    expect(experiment.variants).toEqual(variants);
    expect(experiment.winner).toBeUndefined();
    expect(experiment.decisionNote).toBeTruthy();
  });

  it.each(stopped)('%s отдаёт контроль всем посетителям', (key, variants) => {
    const experiment = getExperiment(key);
    const assigned = visitors.map((visitor) => pickVariant(experiment, visitor));
    expect(new Set(assigned)).toEqual(new Set([variants[0]]));
  });

  it.each(stopped)('%s игнорирует QA-выбор остановленных вариантов', (key, variants) => {
    const experiment = getExperiment(key);
    for (const forced of variants.slice(1)) {
      const assigned = visitors.map((visitor) => pickVariant(experiment, visitor, forced));
      expect(new Set(assigned)).toEqual(new Set([variants[0]]));
    }
  });

  it.each(['plus_proof', 'plus_why'])('лендинг вайбкода игнорирует cookie и QA-вариант %s', (variant) => {
    for (const choice of [{ remembered: variant }, { forced: variant }, { remembered: variant, forced: variant }]) {
      expect(pickLandingPairs({ visitorId: null, ...choice })).toEqual({
        variant: 'winner',
        blocks: VIBE_GUEST_BLOCKS,
      });
    }
  });

  it('лендинг agents игнорирует сохранённый core и QA-выбор', () => {
    for (const choice of [{ remembered: 'core' }, { forced: 'core' }, { remembered: 'core', forced: 'core' }]) {
      expect(pickAgentsBlocks({ visitorId: null, ...choice })).toEqual({
        variant: 'control',
        blocks: AGENTS_LANDING_BLOCKS,
      });
    }
  });
});

// Тот же тест до закрытия: на нём проверяем жребий и находим, кому раньше доставался offer
const runningHomeOffer = { ...EXPERIMENTS.homeOffer, status: 'running' as const };

describe('Главная после закрытия home_offer (#2105)', () => {
  // Вариант уходит в аналитику, а сцена у всех одна: товар и цена от варианта не зависят (#2276)
  async function home(cookies: Record<string, string>) {
    cookieJar.clear();
    for (const [name, value] of Object.entries(cookies)) cookieJar.set(name, value);
    const page = await GelateriaPage({ searchParams: Promise.resolve({}) });
    const children = React.Children.toArray(page.props.children) as React.ReactElement<{ course?: unknown; variant?: string }>[];
    const scene = children.find((child) => child.type === GelateriaScene);
    expect(scene).toBeDefined();
    const exposure = children.find((child) => child.type === ExperimentExposure);
    return { variant: exposure!.props.variant, course: scene!.props.course };
  }

  it('новый посетитель получает control', async () => {
    const first = await home({});
    expect(first.variant).toBe('control');
    expect(first.course).toBeTruthy();
    expect(await home({ vid: 'new-visitor' })).toEqual(first);
  });

  it('посетитель с сохранённым offer получает control', async () => {
    // Вариант закреплён за cookie vid: берём тех, кому до закрытия показывали offer
    const saved = visitors.filter((visitor) => pickVariant(runningHomeOffer, visitor) === 'offer').slice(0, 20);
    expect(saved).toHaveLength(20);
    const first = await home({});
    for (const vid of saved) {
      expect(pickVariant(EXPERIMENTS.homeOffer, vid)).toBe('control');
      expect(await home({ vid })).toEqual(first);
    }
  });
});

describe('pickVariant', () => {
  it('у завершённого теста без победителя прекращает жребий', () => {
    const experiment = { ...EXPERIMENTS.homeOffer, status: 'done' as const };
    expect(new Set(visitors.map((visitor) => pickVariant(experiment, visitor))))
      .toEqual(new Set(['control']));
  });

  it('сохраняет решения завершённых тестов с победителем', () => {
    for (const experiment of Object.values(EXPERIMENTS)) {
      if (experiment.status !== 'done' || !('winner' in experiment)) continue;
      expect(new Set(visitors.map((visitor) => pickVariant(experiment, visitor))))
        .toEqual(new Set([experiment.winner]));
    }
  });

  it('запланированный тест продолжает отдавать контроль', () => {
    expect(new Set(visitors.map((visitor) => pickVariant(EXPERIMENTS.vibeLandingOrder, visitor))))
      .toEqual(new Set(['tail']));
  });

  it('активный тест делит трафик детерминированно', () => {
    const assignments = visitors.map((visitor) => pickVariant(runningHomeOffer, visitor));
    expect(new Set(assignments)).toEqual(new Set(['control', 'offer']));
    expect(visitors.map((visitor) => pickVariant(runningHomeOffer, visitor))).toEqual(assignments);
  });

  it('активный тест сохраняет QA-выбор, неизвестный вариант игнорируется', () => {
    for (const forced of runningHomeOffer.variants) {
      expect(pickVariant(runningHomeOffer, 'anonymous', forced)).toBe(forced);
    }
    expect(pickVariant(runningHomeOffer, 'anonymous', 'unknown'))
      .toBe(pickVariant(runningHomeOffer, 'anonymous'));
  });
});
