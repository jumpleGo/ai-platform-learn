'use client';

import { useEffect, useRef, useState } from 'react';

const TITLE = { wide: ['Вы держите нити.', 'Агенты пишут код.'], narrow: ['Вы держите', 'нити. Агенты', 'пишут код.'] };

// Сцена лежит под страницей и слушает её прокрутку: метки data-shot задают мизансцены.
// Three.js грузится отдельным куском после первого экрана; без WebGL остаётся обычный заголовок.
export function MarionetteStage() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const node = canvas.current;
    if (!node) return;
    const abort = new AbortController();
    let dispose = () => {};
    const family = getComputedStyle(node).getPropertyValue('--font-playbill').trim() || 'sans-serif';
    import('./show')
      .then(({ createShow }) => createShow({
        canvas: node,
        title: { ...TITLE, family },
        calm: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
        onReady: () => { document.documentElement.dataset.marionette = 'ready'; setReady(true); },
        onLose: () => { delete document.documentElement.dataset.marionette; setReady(false); },
      }, abort.signal))
      .then((show) => { if (abort.signal.aborted) show.dispose(); else dispose = show.dispose; })
      .catch((error: unknown) => {
        // без видеокарты показываем снимок спектакля
        document.documentElement.dataset.marionette = 'poster';
        console.warn('Сцена не запустилась:', error);
      });
    return () => { abort.abort(); dispose(); delete document.documentElement.dataset.marionette; };
  }, []);

  useEffect(() => {
    // затемнение под текстом первого экрана исчезает за первую пятую часть прокрутки
    const root = document.documentElement;
    const dim = () => root.style.setProperty('--mr-dim', Math.max(0, 1 - window.scrollY / (window.innerHeight * 0.2)).toFixed(3));
    dim();
    window.addEventListener('scroll', dim, { passive: true });
    return () => { window.removeEventListener('scroll', dim); root.style.removeProperty('--mr-dim'); };
  }, []);

  return <canvas ref={canvas} aria-hidden className={`mr-canvas ${ready ? 'is-ready' : ''}`} />;
}
