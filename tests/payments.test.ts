import { describe, expect, it, vi } from 'vitest';
import { generateTBankToken } from '../src/lib/payments/token';
import {
  TARIFFS,
  getTariffById,
  getDefaultTariff,
  getTariffsForCourse,
  getCoursePaymentConfig,
  parseTestRub,
} from '../src/lib/payments/tariffs';
import { getStreamStartDate } from '../src/lib/payments/stream-schedule';

describe('T-Bank Token Generation', () => {
  it('generates deterministic SHA256 signature based on sorted keys', () => {
    const params = {
      TerminalKey: '1747506700234',
      Amount: 199000,
      OrderId: '123456',
      Description: 'Подписка 1 месяц',
    };
    const password = 'test_password';

    const token = generateTBankToken(params, password);
    expect(typeof token).toBe('string');
    expect(token.length).toBe(64); // SHA-256 is 64 hex chars

    // Calling again with same params produces identical token
    const token2 = generateTBankToken(params, password);
    expect(token2).toBe(token);
  });

  it('signs all primitive notification fields and ignores Token and nested objects', () => {
    const notification = {
      TerminalKey: 'terminal',
      PaymentId: '42',
      Status: 'CONFIRMED',
      Success: true,
      ErrorCode: '0',
      Token: 'incoming-token',
      DATA: { ignored: true },
    };
    const token = generateTBankToken(notification, 'password');
    const withoutIgnoredFields = generateTBankToken({
      TerminalKey: 'terminal',
      PaymentId: '42',
      Status: 'CONFIRMED',
      Success: true,
      ErrorCode: '0',
    }, 'password');
    expect(token).toBe(withoutIgnoredFields);
    expect(generateTBankToken({ ...notification, Status: 'REJECTED' }, 'password')).not.toBe(token);
  });
});

describe('Tariffs configuration', () => {
  it('contains expected plans with prices and periodDays', () => {
    expect(TARIFFS.length).toBeGreaterThanOrEqual(3);
    const month = getTariffById('month');
    expect(month).toBeDefined();
    expect(month?.periodDays).toBe(30);
    expect(month?.price).toBe(1990);

    const defaultTariff = getDefaultTariff();
    expect(defaultTariff).toBeDefined();
    expect(defaultTariff.popular).toBe(true);
  });

  it('supports course-specific tariffs and configurations', () => {
    const vibeTariffs = getTariffsForCourse('it-vibecoding');
    expect(vibeTariffs.map(({ id, price }) => [id, price])).toEqual([['vibecoding_stream', 19900]]);

    const vibeConfig = getCoursePaymentConfig('it-vibecoding');
    expect(vibeConfig?.courseTitle).toContain('ИИ для вайбкодеров');

    const cartoonsTariffs = getTariffsForCourse('ai-cartoons');
    expect(cartoonsTariffs.map(({ id, price }) => [id, price])).toEqual([['cartoons_stream', 9900]]);

    // Finding tariff by ID with or without courseSlug
    const found = getTariffById('vibecoding_stream');
    expect(found?.price).toBe(19900);
    expect(getTariffById('cartoons_stream', 'vibecoding')).toBeUndefined();
    // daadd29 снял эти тарифы с продажи: по прямому id их тоже не купить
    for (const id of ['vibecoding_month', 'cartoons_month', 'cartoons_year', 'agents_year']) {
      expect(getTariffById(id), id).toBeUndefined();
    }

    const agentsTariffs = getTariffsForCourse('claude-code-agents');
    expect(agentsTariffs.map((tariff) => tariff.price)).toEqual([7990, 19990]);
    expect(agentsTariffs[0].specialOffer).toBeUndefined();
    expect(agentsTariffs[0].excludedFeatures).toContain('Поддержка не входит');
    expect(agentsTariffs[1].specialOffer?.title).toContain('Claude Pro');
    expect(agentsTariffs.every((tariff) =>
      tariff.features.every((feature) => !feature.includes('Claude Pro'))
    )).toBe(true);
  });

  it('тариф с поддержкой вайбкодинга всегда идёт по спеццене', () => {
    const promoTariff = getTariffById('vibecoding_stream', 'it-vibecoding');
    expect(promoTariff?.price).toBe(19900);
    expect(promoTariff?.features).toContain(`Старт потока ${getStreamStartDate()}`);
    expect(getTariffsForCourse('it-vibecoding').find((t) => t.id === 'vibecoding_stream')?.price).toBe(19900);
  });
});

describe('Vibe Price Timer utilities', () => {
  it('форматирует время таймера в HH:MM:SS', async () => {
    const { formatVibeTimer } = await import('../src/lib/payments/vibe-timer');
    expect(formatVibeTimer(0)).toBe('00:00:00');
    expect(formatVibeTimer(1000)).toBe('00:00:01');
    expect(formatVibeTimer(65000)).toBe('00:01:05');
    expect(formatVibeTimer(3665000)).toBe('01:01:05');
    expect(formatVibeTimer(24 * 3600 * 1000)).toBe('24:00:00');
  });

  it('перезапускает таймер, если кука отсутствует или её срок в прошлом', async () => {
    const { getOrCreateVibeTimerExpiry, VIBE_TIMER_COOKIE, VIBE_TIMER_DURATION_MS } = await import('../src/lib/payments/vibe-timer');
    let jar = `${VIBE_TIMER_COOKIE}=${Date.now() - 1000}`;
    const doc = {
      get cookie() { return jar; },
      set cookie(v: string) { jar = v.split(';')[0]; },
    };
    vi.stubGlobal('document', doc);
    try {
      const before = Date.now();
      const fresh = getOrCreateVibeTimerExpiry();
      expect(fresh).toBeGreaterThanOrEqual(before + VIBE_TIMER_DURATION_MS);
      // Повторный вызов возвращает уже сохранённое значение
      expect(getOrCreateVibeTimerExpiry()).toBe(fresh);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe('Tariff Support and Enrollment logic', () => {
  it('корректно размечает тарифы с личной поддержкой и самостоятельные', () => {
    const stream = getTariffById('vibecoding_stream', 'it-vibecoding');
    expect(stream?.hasSupport).toBe(true);
    expect(stream?.startDate).toBe(getStreamStartDate());

    const selfPaced = getTariffById('agents_month', 'claude-code-agents');
    expect(selfPaced?.hasSupport).toBe(false);

    const defaultPlans = getTariffsForCourse();
    expect(defaultPlans.every((p) => !p.hasSupport)).toBe(true);
  });

  it('генерирует читаемый и безопасный пароль для новых пользователей', async () => {
    const { generateRandomPassword } = await import('../src/lib/payments/password');
    const pwd1 = generateRandomPassword();
    const pwd2 = generateRandomPassword();
    expect(pwd1.startsWith('g-')).toBe(true);
    expect(pwd1.length).toBe(8);
    expect(pwd1).not.toBe(pwd2);
  });
});

describe('parseTestRub', () => {
  it('принимает целые рубли от 1 до 100', () => {
    expect(parseTestRub('1')).toBe(1);
    expect(parseTestRub('10')).toBe(10);
    expect(parseTestRub('100')).toBe(100);
  });

  it('отклоняет ноль, мусор и суммы вне диапазона', () => {
    expect(parseTestRub('0')).toBeNull();
    expect(parseTestRub('101')).toBeNull();
    expect(parseTestRub('1.5')).toBeNull();
    expect(parseTestRub('abc')).toBeNull();
    expect(parseTestRub(null)).toBeNull();
  });

  it('подставляет тестовую сумму в цену тарифов', () => {
    const list = getTariffsForCourse('vibecoding', { testRub: 10 });
    expect(list.every((t) => t.price === 10)).toBe(true);
  });
});
