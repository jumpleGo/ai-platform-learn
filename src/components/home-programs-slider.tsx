'use client';

import Link from 'next/link';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ArrowRight, ArrowUpRight, ChevronLeft, ChevronRight } from 'lucide-react';
import { nbsp } from '@/lib/typography';

export type ProgramSlide = {
  key: string;
  href: string;
  audience: string;
  tagline: string;
  title: string;
  imageUrl?: string | null;
  tags: string[];
  tint: string;
};

// Сколько ждём тишины после прокрутки, прежде чем вернуться в среднюю копию
const SETTLE_MS = 140;

export function HomeProgramsSlider({ slides }: { slides: ProgramSlide[] }) {
  const count = slides.length;
  // 3 копии подряд: всегда стартуем со средней копии, чтобы слева и справа всегда были соседние карточки
  const looped = count > 1 ? [...slides, ...slides, ...slides] : slides;
  const [pos, setPos] = useState(count > 1 ? count : 0);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const settleTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const touching = useRef(false);
  // Карточка, к которой едем по стрелке: быстрые клики считаются от неё
  const target = useRef<number | null>(null);

  // Шаг между карточками с долями пикселя: на ширинах iPhone карточка не целая
  const stepOf = (scroller: HTMLElement) =>
    scroller.children[1].getBoundingClientRect().left - scroller.children[0].getBoundingClientRect().left;

  // На первом рендере мгновенно встаём на первую карточку средней копии
  useLayoutEffect(() => {
    const scroller = scrollerRef.current;
    if (scroller && count > 1) scroller.scrollTo({ left: stepOf(scroller) * count, behavior: 'instant' });
  }, [count]);

  useEffect(() => {
    return () => {
      if (settleTimer.current) clearTimeout(settleTimer.current);
    };
  }, []);

  if (count === 0) return null;

  const activeIndex = pos % count;

  // Сдвиг ровно на одну копию: картинка на экране та же, поэтому прыжка не видно
  const recenter = (scroller: HTMLElement, index: number) => {
    const middle = count + (index % count);
    if (middle !== index) {
      scroller.scrollBy({ left: (middle - index) * stepOf(scroller), behavior: 'instant' });
    }
    return middle;
  };

  const settle = () => {
    if (settleTimer.current) clearTimeout(settleTimer.current);
    settleTimer.current = setTimeout(() => {
      const scroller = scrollerRef.current;
      // под пальцем ленту не двигаем: вернёмся, когда его отпустят
      if (!scroller || touching.current) return;
      target.current = null;
      setPos(recenter(scroller, Math.round(scroller.scrollLeft / stepOf(scroller))));
    }, SETTLE_MS);
  };

  // Свайп и стрелки идут одним путём: активная карточка всегда та, что реально на экране
  const handleScroll = () => {
    const scroller = scrollerRef.current;
    if (!scroller || count <= 1) return;
    if (target.current === null) {
      setPos(Math.min(looped.length - 1, Math.max(0, Math.round(scroller.scrollLeft / stepOf(scroller)))));
    }
    settle();
  };

  const releaseTouch = () => {
    touching.current = false;
    if (count > 1) settle();
  };

  const move = (delta: number) => {
    const scroller = scrollerRef.current;
    if (!scroller || count <= 1) return;
    let next = (target.current ?? pos) + delta;
    if (next < 1 || next >= looped.length - 1) next = recenter(scroller, next - delta) + delta;
    target.current = next;
    setPos(next);
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    scroller.scrollTo({ left: next * stepOf(scroller), behavior: calm ? 'instant' : 'smooth' });
    settle();
  };

  return (
    <div className="grid grid-cols-1 items-center gap-6 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)] lg:gap-14">
      {/* Левая колонка: текст меняется под активную карточку + кнопка «Все обучения» */}
      <div className="flex flex-col items-start lg:space-y-5">
        {/* Подписи всех программ лежат в одной ячейке: высота всегда по самой длинной,
            поэтому при листании карточки под текстом не сдвигаются */}
        <div className="grid w-full">
          {slides.map((slide, i) => (
            <div
              key={slide.key}
              aria-hidden={i !== activeIndex}
              className={`col-start-1 row-start-1 space-y-2.5 self-end transition-opacity duration-200 motion-reduce:transition-none lg:space-y-5 lg:self-center ${
                i === activeIndex ? 'opacity-100' : 'pointer-events-none opacity-0 select-none'
              }`}
            >
              <span className="block font-mono text-xs font-black tracking-wider text-brand-red uppercase sm:text-sm">
                {nbsp(slide.audience)}
              </span>
              <h2 className="font-heading text-2xl leading-[1.1] font-extrabold tracking-tight text-brand-navy text-balance sm:text-4xl lg:text-[2.6rem]">
                {nbsp(slide.tagline)}
              </h2>
            </div>
          ))}
        </div>
        <div className="hidden pt-1 lg:block">
          <Link
            href="/courses"
            className="btn-goose inline-flex h-12 items-center gap-2 rounded-xl border-2 border-brand-navy px-6 text-[15px] font-extrabold tracking-tight text-brand-navy shadow-[0_3px_0_0_var(--color-goose-red)] transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_5px_0_0_var(--color-goose-red)] motion-reduce:hover:translate-y-0"
          >
            Все обучения
            <ArrowRight className="size-4" aria-hidden />
          </Link>
        </div>
      </div>

      {/* Правая колонка: бесконечный плавный слайдер, уходящий за правый край экрана */}
      <div className="min-w-0 space-y-5">
        {/* На телефоне лента идёт до краёв экрана: соседняя карточка выглядывает, а не обрезается по полю */}
        <div className="-mx-4 sm:-mx-6 lg:mr-[calc(50%-50vw)] lg:ml-0">
          <div
            ref={scrollerRef}
            onScroll={handleScroll}
            onTouchStart={() => {
              touching.current = true;
              target.current = null;
            }}
            onTouchEnd={releaseTouch}
            onTouchCancel={releaseTouch}
            className="no-scrollbar relative flex snap-x snap-mandatory scroll-px-4 gap-4 overflow-x-auto overscroll-x-contain px-4 pt-1 pb-2.5 sm:scroll-px-6 sm:gap-5 sm:px-6 lg:scroll-px-0 lg:pr-[45%] lg:pl-0"
          >
            {looped.map((slide, i) => {
              const isCurrent = i === pos;
              // Копии нужны только для бесконечной ленты: с клавиатуры и диктором они не читаются
              const isCopy = count > 1 && (i < count || i >= count * 2);
              return (
                <div
                  key={`${slide.key}-${i}`}
                  aria-hidden={isCopy}
                  className={`w-[86%] shrink-0 snap-start transition-opacity duration-300 sm:w-[400px] lg:w-[420px] ${
                    isCurrent ? '' : 'lg:pointer-events-none lg:opacity-50 lg:select-none'
                  }`}
                >
                  <div
                    className={`flex h-full flex-col justify-between rounded-3xl border-2 border-brand-navy/15 p-5 sm:p-6 shadow-[0_6px_0_0_rgba(16,38,71,0.08)] ${slide.tint}`}
                  >
                    <div className="space-y-4">
                      {slide.imageUrl && (
                        <div className="aspect-[4/3] overflow-hidden rounded-2xl border border-brand-navy/10 bg-brand-cream">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={slide.imageUrl}
                            alt=""
                            decoding="sync"
                            className="size-full object-cover"
                          />
                        </div>
                      )}

                      <h3 className="font-heading text-xl leading-snug font-black text-brand-navy text-balance sm:text-2xl">
                        {nbsp(slide.title)}
                      </h3>

                      {slide.tags.length > 0 && (
                        <div className="flex flex-wrap gap-2">
                          {slide.tags.map((tag) => (
                            <span
                              key={tag}
                              className="rounded-full border border-brand-navy/15 bg-card/90 px-3 py-1 font-mono text-xs font-semibold text-brand-navy"
                            >
                              {tag}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="mt-6">
                      <Link
                        href={slide.href}
                        tabIndex={isCopy ? -1 : undefined}
                        className="inline-flex h-11 w-full items-center justify-center gap-1.5 rounded-xl border-2 border-brand-navy bg-card px-5 text-[15px] font-extrabold text-brand-navy shadow-[0_3px_0_0_rgba(16,38,71,0.12)] transition-all hover:-translate-y-0.5 hover:bg-secondary"
                      >
                        Открыть
                        <ArrowUpRight className="size-4" aria-hidden />
                      </Link>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Стрелки под карточкой, на телефоне рядом с ними «Все обучения» */}
        <div className="flex items-center justify-between gap-3 sm:w-[400px] lg:w-[420px] lg:justify-center">
          {count > 1 && (
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => move(-1)}
                aria-label="Предыдущая программа"
                className="inline-flex size-11 items-center justify-center rounded-full border-2 border-brand-navy/20 bg-card text-brand-navy shadow-xs transition-colors hover:border-brand-navy hover:bg-secondary"
              >
                <ChevronLeft className="size-5" aria-hidden />
              </button>
              <button
                type="button"
                onClick={() => move(1)}
                aria-label="Следующая программа"
                className="inline-flex size-11 items-center justify-center rounded-full border-2 border-brand-navy/20 bg-card text-brand-navy shadow-xs transition-colors hover:border-brand-navy hover:bg-secondary"
              >
                <ChevronRight className="size-5" aria-hidden />
              </button>
            </div>
          )}
          <Link
            href="/courses"
            className="btn-goose inline-flex h-11 shrink-0 items-center gap-1.5 rounded-xl border-2 border-brand-navy px-5 text-[15px] font-extrabold tracking-tight text-brand-navy shadow-[0_3px_0_0_var(--color-goose-red)] lg:hidden"
          >
            Все обучения
            <ArrowRight className="size-4" aria-hidden />
          </Link>
        </div>
      </div>
    </div>
  );
}
