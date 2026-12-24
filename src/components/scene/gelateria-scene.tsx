'use client';

import Lenis from 'lenis';
import 'lenis/dist/lenis.css';
import Link from 'next/link';
import { useEffect, useMemo, useRef } from 'react';
import { Lemon } from './lemon';
import {
  CANVAS_H,
  CANVAS_W,
  COPY,
  HIT_IMPACT_POINT,
  ROLL,
  SPOT,
  TRACK,
  X,
  Y,
  dropTail,
  measure,
  rollRotationEnd,
  sampleHit,
  samplePath,
  scene,
} from '@/lib/scene';
import { BEGINNER_URL, LEGAL_NAV } from '@/lib/site';
import { nbsp } from '@/lib/typography';
import { plural } from '@/lib/utils';
import './scene.css';
import { goal } from '@/app/student/student-install';
import { track } from '@/lib/analytics/track-client';
import { EVENTS } from '@/lib/analytics/events';

// «Линия внимания»: точка полотна, по которой считается прогресс анимаций.
// Чуть выше центра экрана — так герой действия оказывается там, куда смотрят.
const FOCUS = 0.52;

const srcSet = (srcs: { w: number; avif: string; webp: string }[], key: 'avif' | 'webp') =>
  srcs.map((s) => `/scene/${s[key]} ${s.w}w`).join(', ');

// Загибается тот уголок, к которому ближе курсор
function moveSignFold(event: React.PointerEvent<HTMLDivElement>) {
  const sign = event.currentTarget;
  const rect = sign.getBoundingClientRect();
  sign.dataset.foldCorner = event.clientX - rect.left < rect.width / 2 ? 'left' : 'right';
}

// Границы блока в координатах полотна: offset*, а не rect — на них не влияют
// transform-анимации появления.
function bounds(el: HTMLElement) {
  return {
    top: el.offsetTop,
    bottom: el.offsetTop + el.offsetHeight,
    left: el.offsetLeft,
    right: el.offsetLeft + el.offsetWidth,
  };
}

const KEEP = /scene-title|scene-card-title/;

// Текст правим внутри существующего узла, а не через textContent: замена узла
// ломает ссылки React, и следующий рендер падает с NotFoundError.
function setText(el: HTMLElement, value: string): boolean {
  const first = el.firstChild;
  if (!first || first.nextSibling || first.nodeType !== Node.TEXT_NODE) return false;
  (first as Text).data = value;
  return true;
}

// Шаги уменьшения текста перед тем, как что-то отбрасывать: сперва пытаемся
// вместить всё, и только если даже мельче не влезает — режем по предложениям.
const FIT_STEPS = [0.94, 0.88, 0.82];

// Цена-от, срок доступа и цена тарифа с поддержкой — из тарифов курса
export type SceneCourse = { title: string; price: number; months: number; supportPrice: number | null };

const rub = (price: number) => nbsp(`от ${price.toLocaleString('ru-RU')} ₽`);

// Название из каталога. «Курс» и кавычки добавляем, только если их там ещё нет
const courseName = (course: SceneCourse | null) => {
  if (!course) return COPY.course.untitled;
  return nbsp(/курс|[«»"„“]/i.test(course.title) ? course.title : `Курс «${course.title}»`);
};

// Главная кнопка страницы: одна и та же на первом экране и в финале.
// С тарифом ведёт сразу к ценам на лендинге курса, без тарифа — на сам лендинг.
function BuyLink({ course, place, ref }: {
  course: SceneCourse | null;
  place: 'scene_hero' | 'scene_finale';
  ref?: React.Ref<HTMLAnchorElement>;
}) {
  return (
    <Link
      ref={ref}
      href={course ? `${BEGINNER_URL}#pricing` : BEGINNER_URL}
      className="scene-btn"
      onClick={() => track(EVENTS.homeCourseClicked, { course: 'claude-code-agents', place })}
    >
      {course ? COPY.course.buy : COPY.course.view}
    </Link>
  );
}

export function GelateriaScene({
  course = null,
  refund = null,
  freeLessonHref = null,
}: {
  // null — нет тарифа или названия: цену не показываем, кнопка ведёт на страницу курса
  course?: SceneCourse | null;
  // условие возврата из оферты
  refund?: string | null;
  // адрес первого бесплатного урока; null — открытых уроков нет, ссылку не показываем
  freeLessonHref?: string | null;
}) {
  const stageRef = useRef<HTMLDivElement>(null);
  const rollRef = useRef<HTMLDivElement>(null);
  const hitRef = useRef<HTMLDivElement>(null);
  const finaleBtnRef = useRef<HTMLAnchorElement>(null);
  const navRef = useRef<HTMLElement>(null);
  const acc = useMemo(() => measure(ROLL), []);
  const rollRotEnd = useMemo(() => rollRotationEnd(acc), [acc]);

  // Плавный скролл: полотно едет с инерцией, поэтому анимации по пути лимона
  // читаются как единый проезд камеры, а не как рывки колеса мыши.
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const lenis = new Lenis({ duration: 1.1, wheelMultiplier: 0.9, touchMultiplier: 1.6 });
    let raf = requestAnimationFrame(function tick(time) {
      lenis.raf(time);
      raf = requestAnimationFrame(tick);
    });
    return () => {
      cancelAnimationFrame(raf);
      lenis.destroy();
    };
  }, []);

  useEffect(() => {
    const stage = stageRef.current;
    const roll = rollRef.current;
    if (!stage || !roll) return;
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const tracks = Array.from(stage.querySelectorAll<HTMLElement>('[data-from]'));

    // Появление текста — один раз, когда блок входит в кадр
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (!e.isIntersecting) continue;
          e.target.setAttribute('data-in', '');
          io.unobserve(e.target);
        }
      },
      { rootMargin: '-12% 0px -18% 0px' },
    );

    // Первый экран (scene-hero) виден сразу, без data-reveal: на нём товар, цена
    // и кнопка. Остальные блоки раскрываются со скроллом.
    const reveals = Array.from(stage.querySelectorAll('[data-reveal]'));
    let armed = false;
    const arm = () => {
      if (armed || scrollY < 24) return;
      armed = true;
      reveals.forEach((el) => io.observe(el));
    };

    const place = (t: number) => {
      const q = Math.min(1, Math.max(0, t));
      const p = samplePath(ROLL, acc, q);
      roll.style.setProperty('--lx', X(p.x));
      roll.style.setProperty('--ly', Y(p.y));
      roll.style.setProperty('--rot', `${p.rot.toFixed(1)}deg`);
      // никакого плавного угасания перед прыжком: лимон катится сплошным,
      // без просвечивания, и пропадает мгновенно ровно в точке хэндофа
      // прыгающему лимону (см. placeHit, у которого там же появляется 1)
      roll.style.setProperty('--lemon-opacity', q < 1 ? '1' : '0');
    };

    // Прыжок на кораблик, отскок и удар в кнопку — продолжение того же
    // «проезда камеры», скраббится скроллом туда и обратно, как и всё
    // остальное на сцене (см. sampleHit/splashProgress в lib/scene.ts).
    const placeHit = (t: number, boatOffsetX: number, buttonOffset: { x: number; y: number }) => {
      const hit = hitRef.current;
      if (!hit) return;
      const q = Math.min(1, Math.max(0, t));
      const p = sampleHit(q, rollRotEnd, boatOffsetX, buttonOffset);
      hit.style.setProperty('--hx', X(p.x));
      hit.style.setProperty('--hy', Y(p.y));
      hit.style.setProperty('--hrot', `${p.rot.toFixed(1)}deg`);
      hit.style.setProperty('--hit-opacity', p.opacity.toFixed(3));
    };

    if (still) {
      place(0);
      placeHit(0, 0, { x: 0, y: 0 });
      return () => io.disconnect();
    }

    let raf = 0;
    const update = () => {
      raf = 0;
      const rect = stage.getBoundingClientRect();
      const scale = rect.height / CANVAS_H; // пиксель полотна → пиксель экрана
      const focus = (-rect.top + innerHeight * FOCUS) / scale;

      for (const el of tracks) {
        const from = Number(el.dataset.from);
        const to = Number(el.dataset.to);
        const q = Math.min(1, Math.max(0, (focus - from) / (to - from)));
        el.style.setProperty('--q', q.toFixed(4));
      }

      const [rollFrom, rollTo] = TRACK.roll;
      place((focus - rollFrom) / (rollTo - rollFrom));

      // Сдвиг кораблика от точки, на которую нарисована посадка (та же
      // формула, что и его transform в scene.css: .scene-boat { translateX:
      // (--q - 0.42) * 26cqw }, cqw тут — то же самое % ширины канвы, что и в
      // X()/Y(), поэтому переводится в пиксели канвы напрямую).
      const [boatFrom, boatTo] = TRACK.boat;
      const qBoat = Math.min(1, Math.max(0, (focus - boatFrom) / (boatTo - boatFrom)));
      const mobile = innerWidth <= 700;
      // CSS мобильного кораблика использует более короткий проезд (10cqw)
      // и постоянный сдвиг вправо (17cqw). Точка посадки лимона обязана
      // повторять ровно ту же формулу, иначе он прыгает мимо палубы.
      const boatShiftCqw = mobile ? (qBoat - 0.42) * 10 + 17 : (qBoat - 0.42) * 26;
      const boatOffsetX = boatShiftCqw / 100 * CANVAS_W;

      // Насколько измеренная в DOM точка кнопки (30%/55%) отличается от нарисованной точки удара.
      let buttonOffset = { x: 0, y: 0 };
      const btnRect = finaleBtnRef.current?.getBoundingClientRect();
      if (btnRect && btnRect.width > 0) {
        const targetX = (btnRect.left - rect.left + btnRect.width * 0.3) / scale;
        const targetY = (btnRect.top - rect.top + btnRect.height * 0.55) / scale;
        buttonOffset = { x: targetX - HIT_IMPACT_POINT.x, y: targetY - HIT_IMPACT_POINT.y };
      }

      const [hitFrom, hitTo] = TRACK.hit;
      placeHit((focus - hitFrom) / (hitTo - hitFrom), boatOffsetX, buttonOffset);

      arm();

      // шапка появляется, когда витрина уехала вверх
      const scrolled = scrollY > innerHeight * 1.25;
      navRef.current?.toggleAttribute('data-in', scrolled);
    };

    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };
    update();
    // touchmove и wheel — страховка: на мобильных браузерах событие scroll
    // может не доходить до window, и тогда текст никогда не появится
    addEventListener('scroll', onScroll, { passive: true });
    addEventListener('touchmove', onScroll, { passive: true });
    addEventListener('wheel', onScroll, { passive: true });
    addEventListener('resize', onScroll);
    return () => {
      io.disconnect();
      cancelAnimationFrame(raf);
      removeEventListener('scroll', onScroll);
      removeEventListener('touchmove', onScroll);
      removeEventListener('wheel', onScroll);
      removeEventListener('resize', onScroll);
    };
  }, [acc, rollRotEnd]);

  // Текста в свободной зоне рисунка может не хватить — на узком экране особенно.
  // Тогда лишнее обрезается по последнему законченному предложению, а блок
  // остаётся на своём месте. Правим только DOM: в исходнике текст полный.
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const originals = new Map<HTMLElement, string>();
    const baseFont = new Map<HTMLElement, number>();

    const restore = () => {
      for (const [el, text] of originals) {
        setText(el, text);
        el.style.removeProperty('display');
        delete el.dataset.truncated;
      }
      originals.clear();
      for (const el of baseFont.keys()) el.style.removeProperty('font-size');
      baseFont.clear();
    };

    const fit = () => {
      // Пока картинки сцены не загрузились, полотно нулевой высоты: замер даст
      // «места нет» и текст спрячется весь. Ждём разложенной сцены.
      if (stage.offsetHeight < window.innerHeight) return;
      restore();
      // Мобильная раскадровка зумирована и разнесена отдельно: там нельзя
      // жертвовать смысловыми абзацами ради свободного места на рисунке.
      if (matchMedia('(max-width: 700px)').matches) return;
      // Первый экран не режем никогда: там товар, цена и кнопка
      const blocks = Array.from(stage.querySelectorAll<HTMLElement>('.scene-copy:not(.scene-hero)'));
      const others = Array.from(
        stage.querySelectorAll<HTMLElement>('.scene-copy, .scene-legal'),
      );

      for (const block of blocks) {
        const box = bounds(block);
        // ближайшее снизу препятствие, с которым блок пересекается по горизонтали
        let limit = Infinity;
        for (const other of others) {
          if (other === block || other.offsetParent !== block.offsetParent) continue;
          const r = bounds(other);
          if (r.top < box.top + 4) continue;
          if (Math.min(r.right, box.right) - Math.max(r.left, box.left) <= 4) continue;
          limit = Math.min(limit, r.top);
        }
        if (limit === Infinity) continue;

        const room = limit - 6;
        if (box.bottom <= room) continue;

        // сначала убираем пункты списка, потом абзацы: вывод под списком важнее
        // перечисления, поэтому он держится до последнего
        const trimmable = Array.from(block.querySelectorAll<HTMLElement>('p, li')).filter(
          (el) => !KEEP.test(el.className),
        );
        const targets = [
          ...trimmable.filter((el) => el.tagName === 'LI').reverse(),
          ...trimmable.filter((el) => el.tagName !== 'LI').reverse(),
        ];

        // сначала мельче — так на месте остаётся больше текста
        for (const step of FIT_STEPS) {
          if (bounds(block).bottom <= room) break;
          for (const el of targets) {
            if (!baseFont.has(el)) baseFont.set(el, parseFloat(getComputedStyle(el).fontSize));
            el.style.fontSize = `${(baseFont.get(el)! * step).toFixed(2)}px`;
          }
        }

        for (const el of targets) {
          if (bounds(block).bottom <= room) break;
          // элемент с разметкой внутри (ссылка, <strong>) не трогаем текстом —
          // только прячем целиком, иначе разрушим дерево React
          const plain = el.firstChild && !el.firstChild.nextSibling
            && el.firstChild.nodeType === Node.TEXT_NODE;
          if (!originals.has(el)) originals.set(el, el.textContent ?? '');
          if (!plain) {
            el.style.display = 'none';
            el.dataset.truncated = '';
            continue;
          }
          let text = el.textContent ?? '';
          while (bounds(block).bottom > room) {
            const shorter = dropTail(text);
            if (shorter === null) {
              el.style.display = 'none';
              break;
            }
            text = shorter;
            setText(el, text);
            el.dataset.truncated = '';
          }
        }
      }
    };

    let timer = 0;
    const schedule = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(fit, 150);
    };

    schedule();
    document.fonts?.ready.then(schedule);
    // полотно меняет высоту, когда докатываются срезы рисунка — тогда и мерим
    const observer = new ResizeObserver(schedule);
    observer.observe(stage);
    window.addEventListener('load', schedule);
    window.addEventListener('resize', schedule);
    return () => {
      window.clearTimeout(timer);
      observer.disconnect();
      window.removeEventListener('load', schedule);
      window.removeEventListener('resize', schedule);
      restore();
    };
  }, []);

  return (
    <>
      <nav className="scene-nav" ref={navRef} aria-label="Разделы школы">
        {/* из рилсов приходят по «ссылке в профиле» за учебным набором — он первым в плашке */}
        <Link
          href="/student"
          className="scene-nav-student"
          onClick={() => goal(EVENTS.homeStudentClicked, { place: 'scene' })}
        >
          <Lemon />
          Набор Student
        </Link>
        <Link href="/courses">{COPY.courses}</Link>
      </nav>

      <div className="scene">
        <div className="scene-stage" ref={stageRef}>
          {/* ── полотно из трёх иллюстраций, порезанное на куски ── */}
          {scene.slices.map((slice, i) => (
            <picture key={slice.y}>
              <source
                type="image/avif"
                srcSet={srcSet(slice.srcs, 'avif')}
                sizes="(max-width: 700px) 152vw, 100vw"
              />
              <img
                className="scene-slice"
                src={`/scene/${slice.srcs[slice.srcs.length - 1].webp}`}
                srcSet={srcSet(slice.srcs, 'webp')}
                sizes="(max-width: 700px) 152vw, 100vw"
                width={scene.width}
                height={slice.h}
                style={{ top: Y(slice.y), height: Y(slice.h) }}
                loading={i < 2 ? 'eager' : 'lazy'}
                fetchPriority={i === 0 ? 'high' : 'auto'}
                alt=""
              />
            </picture>
          ))}

          {/* ── вывеска-наклейка ── */}
          <div
            className="scene-sign"
            data-fold-corner="left"
            onPointerMove={moveSignFold}
            style={{ left: X(SPOT.sign.x), top: Y(SPOT.sign.y), width: X(SPOT.sign.w) }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img className="scene-sign-face" src="/logo.webp" alt="GELATO" width={538} height={232} />
            <span className="scene-sign-curl scene-sign-curl--left" aria-hidden />
            <span className="scene-sign-curl scene-sign-curl--right" aria-hidden />
          </div>

          {/* ── уточка в окне: падающий лимон ── */}
          <div
            className="scene-lemon scene-lemon--window"
            data-from={TRACK.windowLemon[0]}
            data-to={TRACK.windowLemon[1]}
            style={{ left: X(SPOT.windowLemon.x), top: Y(SPOT.windowLemon.y), width: X(SPOT.lemon) }}
          >
            <Lemon />
          </div>

          {/* ── первый экран: что продаём, для кого, сколько стоит и куда нажать ── */}
          <div
            className="scene-copy scene-hero"
            data-plate
            style={{ '--l': X(740), '--r': X(104), '--t': Y(300) } as React.CSSProperties}
          >
            <p className="scene-hero-school">{COPY.hero.eyebrow}</p>
            <h1 className="scene-title">{COPY.hero.title}</h1>
            <p className="scene-note">{COPY.hero.lead}</p>
            <div className="scene-product">
              <p className="scene-product-head">
                <span className="scene-card-title">{courseName(course)}</span>
                {course && <span className="scene-price">{rub(course.price)}</span>}
              </p>
              {course && <p className="scene-card-note">{COPY.course.note}</p>}
            </div>
            <div className="scene-hero-actions">
              <BuyLink course={course} place="scene_hero" />
              <p className="scene-btn-note">{course ? COPY.course.buyNote : COPY.course.viewNote}</p>
              {freeLessonHref && (
                <Link
                  href={freeLessonHref}
                  className="scene-free-link"
                  onClick={() => track(EVENTS.homeCourseClicked, { course: 'free', place: 'scene_hero' })}
                >
                  {COPY.freeLesson}
                </Link>
              )}
            </div>
          </div>

          <div
            className="scene-copy scene-cards scene-wall-cards"
            data-plate
            data-reveal
            style={{ '--l': X(104), '--r': X(104), '--t': Y(1120) } as React.CSSProperties}
          >
            <div data-reveal>
              <h2 className="scene-card-title">{COPY.included.title}</h2>
              <ul className="scene-list">
                {COPY.included.items.map((item) => <li key={item}>{item}</li>)}
                {course && (
                  <li>{nbsp(`Доступ к урокам на ${course.months} ${plural(course.months, ['месяц', 'месяца', 'месяцев'])}`)}</li>
                )}
              </ul>
            </div>
            <div data-reveal style={{ '--d': '0.12s' } as React.CSSProperties}>
              <h2 className="scene-card-title">{COPY.support.title}</h2>
              <p className="scene-card-note">{COPY.support.note}</p>
              {course?.supportPrice != null && (
                <p className="scene-card-note">{nbsp('Цена с поддержкой —')} <strong>{rub(course.supportPrice)}</strong></p>
              )}
            </div>
          </div>

          {/* ── двор: кому подойдёт курс и кто его ведёт, лимон на тропинке ── */}
          <div
            className="scene-copy scene-cards scene-yard-cards"
            data-plate
            data-reveal
            style={{ '--l': X(104), '--r': X(104), '--t': Y(2290) } as React.CSSProperties}
          >
            {COPY.yard.map((item, i) => (
              <div
                key={item.title}
                className={`scene-yard-card scene-yard-card--${i === 0 ? 'benefit' : 'emil'}`}
                data-reveal
                style={{ '--d': `${i * 0.12}s` } as React.CSSProperties}
              >
                <h2 className="scene-card-title">{item.title}</h2>
                <p className="scene-card-note">{item.note}</p>
              </div>
            ))}
          </div>

          {/* Портрет вынесен из фоновой панели отдельным прозрачным слоем:
              так его можно точно подогнать, не пережимая всю иллюстрацию. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            className="scene-emil-avatar"
            src="/scene/emil-avatar-collage-v2.webp"
            alt="Эмиль, автор курса"
            width={384}
            height={360}
            style={{ left: X(SPOT.emilAvatar.x), top: Y(SPOT.emilAvatar.y), width: X(SPOT.emilAvatar.w) }}
          />

          <div className="scene-lemon scene-lemon--roll" ref={rollRef} style={{ width: X(SPOT.lemon) }}>
            <Lemon />
          </div>

          <div
            className="scene-copy scene-project"
            data-plate
            data-reveal
            style={{ '--l': X(92), '--r': X(830), '--t': Y(3650) } as React.CSSProperties}
          >
            <h2 className="scene-title">{COPY.project.title}</h2>
            <ol className="scene-list scene-list--steps">
              {COPY.project.items.map((item) => <li key={item}>{item}</li>)}
            </ol>
            <p className="scene-note">{COPY.project.note}</p>
          </div>

          <div
            className="scene-copy scene-results"
            data-plate
            data-reveal
            style={{ '--l': X(104), '--r': X(760), '--t': Y(4480) } as React.CSSProperties}
          >
            <h2 className="scene-title">{COPY.results.title}</h2>
            <ul className="scene-list">
              {COPY.results.items.map((item) => <li key={item}>{item}</li>)}
            </ul>
          </div>

          {refund && (
            <div
              className="scene-copy scene-side-note"
              data-plate
              data-reveal
              style={{ '--l': X(950), '--r': X(72), '--t': Y(4860) } as React.CSSProperties}
            >
              <h2 className="scene-card-title">{COPY.refund}</h2>
              <p className="scene-card-note">{nbsp(refund)}</p>
            </div>
          )}

          {/* ── море: кораблик уплывает за скроллом ── */}
          <div
            className="scene-boat"
            data-from={TRACK.boat[0]}
            data-to={TRACK.boat[1]}
            style={{ left: X(SPOT.boat.x), top: Y(SPOT.boat.y), width: X(SPOT.boat.w) }}
          >
            <picture>
              <source type="image/avif" srcSet={`/scene/${SPOT.boat.srcs[0].avif}`} />
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={`/scene/${SPOT.boat.srcs[0].webp}`}
                width={SPOT.boat.w}
                height={SPOT.boat.h}
                loading="lazy"
                alt=""
              />
            </picture>
          </div>

          {/* ── лимон прыгает на кораблик, отскакивает и летит бить кнопку ──
              позиция считается из того же «focus», что и катящийся лимон
              (см. placeHit/TRACK.hit) — скраббится скроллом в обе стороны. */}
          <div className="scene-lemon scene-lemon--hit" ref={hitRef} style={{ width: X(SPOT.lemon) }} aria-hidden>
            <Lemon />
          </div>

          {/* ── горы: финал ── */}
          <div
            className="scene-mountain-shade"
            data-reveal
            style={{ top: Y(5940), height: Y(900) }}
            aria-hidden
          />
          <div className="scene-finale" data-reveal style={{ top: Y(6450) }}>
            <h2 className="scene-title">{courseName(course)}</h2>
            {course && <p className="scene-price">{rub(course.price)}</p>}
            <div className="scene-actions">
              <BuyLink course={course} place="scene_finale" ref={finaleBtnRef} />
            </div>
          </div>

          <div className="scene-legal" style={{ top: Y(6930) }}>
            <span>© GELATO</span>
            <Link href="/courses">{COPY.courses}</Link>
            <Link href="/free">{COPY.freeLessons}</Link>
            {LEGAL_NAV.map((item) => (
              <Link key={item.href} href={item.href}>
                {item.label}
              </Link>
            ))}
          </div>
        </div>
      </div>
    </>
  );
}
