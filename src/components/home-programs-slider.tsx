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

export function HomeProgramsSlider({ slides }: { slides: ProgramSlide[] }) {
  const count = slides.length;
  // 3 копии подряд: всегда стартуем со средней копии, чтобы слева и справа всегда были соседние карточки
  const looped = count > 1 ? [...slides, ...slides, ...slides] : slides;
  const [pos, setPos] = useState(count > 1 ? count : 0);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const snapTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const scrollCard = (index: number, behavior: ScrollBehavior) => {
    const scroller = scrollerRef.current;
    const card = scroller?.children[index] as HTMLElement | undefined;
    if (scroller && card) {
      scroller.scrollTo({ left: card.offsetLeft, behavior });
    }
  };

  // На первом рендере мгновенно встаём на первую карточку средней копии
  useLayoutEffect(() => {
    if (count > 1) scrollCard(count, 'instant');
  }, [count]);

  useEffect(() => {
    return () => {
      if (snapTimer.current) clearTimeout(snapTimer.current);
    };
  }, []);

  if (count === 0) return null;

  const activeIndex = ((pos % count) + count) % count;
  const current = slides[activeIndex];

  const move = (delta: number) => {
    if (count <= 1) return;
    if (snapTimer.current) clearTimeout(snapTimer.current);

    let nextPos = pos + delta;
    // Если кликнули слишком быстро до завершения отката — сначала мгновенно вернёмся в среднюю копию
    if (nextPos < 1 || nextPos >= looped.length - 1) {
      const normalized = count + activeIndex;
      scrollCard(normalized, 'instant');
      nextPos = normalized + delta;
    }

    setPos(nextPos);
    scrollCard(nextPos, 'smooth');

    // После плавного скролла незаметно возвращаем позицию в среднюю копию
    if (nextPos < count || nextPos >= count * 2) {
      const normalized = count + (((nextPos % count) + count) % count);
      snapTimer.current = setTimeout(() => {
        setPos(normalized);
        scrollCard(normalized, 'instant');
      }, 420);
    }
  };

  return (
    <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)] lg:gap-14">
      {/* Левая колонка: текст меняется под активную карточку + кнопка «Все обучения» */}
      <div className="flex min-h-[124px] flex-col items-start justify-center space-y-2.5 sm:min-h-[140px] lg:min-h-0 lg:space-y-5">
        <span className="font-mono text-xs font-black tracking-wider text-brand-red uppercase sm:text-sm">
          {nbsp(current.audience)}
        </span>
        <div className="flex w-full items-start justify-between gap-3">
          <h2 className="font-heading text-2xl leading-[1.1] font-extrabold tracking-tight text-brand-navy text-balance sm:text-4xl lg:text-[2.6rem]">
            {nbsp(current.tagline)}
          </h2>
          <Link
            href="/courses"
            className="btn-goose mt-0.5 inline-flex shrink-0 items-center gap-1 rounded-full border-2 border-brand-navy px-3.5 py-1.5 text-xs font-extrabold tracking-tight text-brand-navy shadow-[0_2px_0_0_var(--color-goose-red)] lg:hidden"
          >
            Все обучения
            <ArrowRight className="size-3.5" aria-hidden />
          </Link>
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

      {/* Правая колонка: бесконечный плавный слайдер, уходящий за правый край экрана на десктопе */}
      <div className="min-w-0 space-y-5">
        <div className="lg:-mr-[calc(50vw-50%)]">
          <div
            ref={scrollerRef}
            className="no-scrollbar relative flex gap-4 overflow-x-auto py-1 sm:gap-5 pr-[20%] lg:pr-[45%]"
          >
            {looped.map((slide, i) => {
              const isCurrent = i === pos;
              return (
                <div
                  key={`${slide.key}-${i}`}
                  aria-hidden={!isCurrent}
                  className={`w-[86%] shrink-0 sm:w-[400px] lg:w-[420px] transition-opacity duration-300 ${
                    isCurrent ? 'opacity-100' : 'pointer-events-none select-none opacity-50'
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
                            loading="lazy"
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

        {/* Круговые стрелки навигации по центру под активной карточкой */}
        {count > 1 && (
          <div className="flex items-center justify-center gap-2.5 sm:w-[400px] lg:w-[420px]">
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
      </div>
    </div>
  );
}
