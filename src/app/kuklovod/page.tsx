import type { Metadata } from 'next';
import { Dela_Gothic_One } from 'next/font/google';
import Link from 'next/link';
import { Fragment } from 'react';
import { GelatoLogo } from '@/components/gelato-logo';
import { MarionetteStage } from '@/components/marionette/stage';
import { CourseBuyButton } from '@/components/payment/course-buy-button';
import { getCourseLanding, OFFER_REFUND_GUARANTEE } from '@/lib/course-landings';
import { getCoursePaymentConfig } from '@/lib/payments/tariffs';
import { LEGAL_NAV, PROGRAM_URL, TELEGRAM_DM } from '@/lib/site';
import { nbsp, nbspDeep } from '@/lib/typography';
import '@/components/marionette/marionette.css';

const playbill = Dela_Gothic_One({ weight: '400', subsets: ['latin', 'cyrillic'], variable: '--font-playbill' });

const COURSE = 'vibecoding';

export const metadata: Metadata = {
  title: 'Инженерный вайбкодинг: вы держите нити, агенты пишут код — GELATO',
  description: 'Интенсив для разработчиков и опытных вайбкодеров: правила, тесты, хуки и агент-ревьюер в вашем проекте. Три недели с личной поддержкой.',
  // тот же курс, что и на основном лендинге: в поиске остаётся один адрес
  alternates: { canonical: PROGRAM_URL },
};

// дата потока сдвигается сама — страница не должна застыть на дате сборки
export const dynamic = 'force-dynamic';

const PUPPETS = ['Кодер', 'Суфлёр', 'Тестировщица', 'Жонглёр', 'Ревьюер'] as const;
const FINGERS = ['большой палец', 'указательный палец', 'средний палец', 'безымянный палец', 'мизинец'] as const;

/** Разметка контента курса: **важное** становится жирным. */
function Marked({ text }: { text: string }) {
  return text.split('**').map((part, i) => (i % 2 ? <strong key={i}>{part}</strong> : <Fragment key={i}>{part}</Fragment>));
}

const rub = (value: number) => `${value.toLocaleString('ru-RU')}\u00a0₽`;

export default function VibecodingShowPage() {
  const source = getCourseLanding(COURSE);
  const config = getCoursePaymentConfig(COURSE);
  const tariff = config?.tariffs[0];
  if (!source || !config || !tariff) throw new Error('Нет данных курса «Инженерный вайбкодинг»');
  const landing = nbspDeep({ pains: source.pains, program: source.program, results: source.results, audience: source.audience, terms: source.terms ?? [] });
  const buy = (place: string, label: string) => (
    <CourseBuyButton courseTitle={config.courseTitle} courseSlug={COURSE} tariffId={tariff.id} label={label} place={place} className="mr-button" />
  );

  return (
    <div className={`mr ${playbill.variable}`}>
      <MarionetteStage />
      <header className="mr-header">
        <Link href="/" aria-label="GELATO, на главную"><GelatoLogo className="h-9 sm:h-11" /></Link>
        <nav aria-label="Разделы страницы">
          <a href="#program" className="mr-wide">Программа</a>
          <a href="#ticket">Билет</a>
          <Link href="/login">Войти</Link>
        </nav>
      </header>

      <main>
        <section className="mr-hero" data-shot>
          <h1>Вы держите нити. <span>Агенты пишут код.</span></h1>
          <div className="mr-hero-foot">
            <p>{nbsp('Инженерный вайбкодинг: за 3 недели настроите свой проект так, чтобы ИИ слушался правил, проходил тесты и отдавал чистые коммиты.')}</p>
            <a href="#ticket" className="mr-button">Взять билет</a>
          </div>
        </section>

        <section className="mr-cut" data-shot aria-labelledby="cut">
          <div className="mr-cut-in">
            <h2 id="cut">Обрежьте нити, и труппа рухнет</h2>
            <ul>{landing.pains.map((pain) => <li key={pain}><Marked text={pain} /></li>)}</ul>
          </div>
        </section>

        <div id="program">
          {landing.program.map((item, i) => (
            <section key={item.title} className="mr-act" data-shot>
              <div className="mr-panel">
                <p className="mr-role"><b>{PUPPETS[i]}</b>, {FINGERS[i]}</p>
                <h2>{item.title}</h2>
                <p><Marked text={item.note ?? ''} /></p>
                <ol className="mr-threads" aria-label={`Нить ${i + 1} из ${landing.program.length}`}>
                  {landing.program.map((p, k) => <li key={p.title} data-on={k <= i || undefined} />)}
                </ol>
              </div>
            </section>
          ))}
        </div>

        <section className="mr-act mr-tall" data-shot aria-labelledby="results">
          <div className="mr-panel mr-panel-wide">
            <h2 id="results">Теперь рука ваша</h2>
            <dl>
              {landing.results.map((item) => (
                <div key={item.title}><dt>{item.title}</dt><dd><Marked text={item.note ?? ''} /></dd></div>
              ))}
            </dl>
          </div>
        </section>

        <section id="ticket" className="mr-act mr-act-right mr-tall" data-shot aria-labelledby="ticket-title">
          <div className="mr-ticket">
            <div className="mr-ticket-main">
              <h2 id="ticket-title">Билет в труппу</h2>
              <p className="mr-date">{nbsp(`Старт ${tariff.startDate}, 3 недели практики`)}</p>
              <ul>{tariff.features.slice(1).map((f) => <li key={f}>{nbsp(f)}</li>)}</ul>
              {tariff.specialOffer && <p className="mr-gift"><b>{nbsp(tariff.specialOffer.title)}</b> {nbsp(tariff.specialOffer.note)}</p>}
            </div>
            <div className="mr-ticket-stub">
              <p className="mr-price">{tariff.price.toLocaleString('ru-RU')}<span>{'\u00a0₽'}</span>{tariff.oldPrice && <s>{rub(tariff.oldPrice)}</s>}</p>
              {buy('marionette_ticket', 'Занять место')}
              <p className="mr-small">{nbsp(OFFER_REFUND_GUARANTEE)}</p>
            </div>
          </div>
        </section>

        <section className="mr-final" data-shot aria-labelledby="final">
          <h2 id="final">Кому дают нити</h2>
          <dl>
            {landing.audience.map((item) => (
              <div key={item.title}><dt>{item.title}</dt><dd><Marked text={item.note ?? ''} /></dd></div>
            ))}
          </dl>
          <dl className="mr-terms">
            {landing.terms.map((item) => <div key={item.label}><dt>{item.label}</dt><dd>{item.value}</dd></div>)}
          </dl>
          {buy('marionette_final', `Занять место за ${rub(tariff.price)}`)}
        </section>
      </main>

      <footer className="mr-footer">
        <a href={TELEGRAM_DM} target="_blank" rel="noopener noreferrer">Написать Эмилю в Telegram</a>
        <Link href={PROGRAM_URL}>Подробная программа</Link>
        {LEGAL_NAV.map((item) => <Link key={item.href} href={item.href}>{item.label}</Link>)}
      </footer>
    </div>
  );
}
