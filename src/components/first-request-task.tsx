'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { CopyPromptButton } from '@/components/copy-prompt-button';
import { EVENTS } from '@/lib/analytics/events';
import { track } from '@/lib/analytics/track-client';
import {
  FIRST_REQUEST_LESSON_HREF,
  FIRST_REQUEST_OPTIONS,
  FIRST_REQUEST_SLUG,
  type FirstRequestOption,
} from '@/lib/first-request-task';
import { nbsp } from '@/lib/typography';

type TaskEvent = typeof EVENTS.articleTaskShown | typeof EVENTS.articleTaskStarted | typeof EVENTS.articleTaskCompleted;

// Одно событие на браузер. Память страницы страхует, когда хранилище недоступно.
const sent = new Set<TaskEvent>();

function trackOnce(event: TaskEvent, props?: Record<string, unknown>) {
  if (sent.has(event)) return;
  sent.add(event);
  const key = `gelato:${event}:${FIRST_REQUEST_SLUG}`;
  try {
    if (localStorage.getItem(key)) return;
    localStorage.setItem(key, '1');
  } catch {
    // ignore storage issues
  }
  track(event, { slug: FIRST_REQUEST_SLUG, ...props });
}

function answerChecks(option: FirstRequestOption) {
  return [
    { title: 'Выполнено всё, о чём вы просили.', text: option.check },
    { title: 'Вам всё понятно.', text: 'Ответ можно пересказать своими словами, и ничего не приходится угадывать.' },
    { title: 'Нет лишнего.', text: 'ChatGPT не добавил от себя того, о чём вы не говорили: например, продуктов, которых у вас нет, без пометки «докупить».' },
  ];
}

const choiceClass = 'flex min-h-12 cursor-pointer items-start gap-3 rounded-xl border p-3 text-base leading-relaxed transition-colors focus-within:ring-2 focus-within:ring-brand-navy';

export function FirstRequestTask() {
  const rootRef = useRef<HTMLElement>(null);
  const [option, setOption] = useState<FirstRequestOption>();
  const [checked, setChecked] = useState<readonly number[]>([]);
  const [done, setDone] = useState(false);

  useEffect(() => {
    const el = rootRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          trackOnce(EVENTS.articleTaskShown);
          io.disconnect();
        }
      },
      { threshold: 0.4 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  function choose(next: FirstRequestOption) {
    // На низком экране выбрать можно раньше, чем блок покажется на 40%
    trackOnce(EVENTS.articleTaskShown);
    trackOnce(EVENTS.articleTaskStarted, { option: next.id });
    setOption(next);
    setChecked([]);
  }

  function toggle(index: number) {
    if (!option) return;
    const next = checked.includes(index) ? checked.filter((i) => i !== index) : [...checked, index];
    setChecked(next);
    if (next.length === answerChecks(option).length) {
      trackOnce(EVENTS.articleTaskCompleted, { option: option.id });
      setDone(true);
    }
  }

  return (
    <section ref={rootRef} aria-labelledby="first-request-title" className="mt-12 rounded-2xl border border-border bg-card p-6 sm:p-7">
      <h2 id="first-request-title" className="font-heading text-2xl font-extrabold tracking-tight text-brand-navy">
        Попробуйте первый запрос
      </h2>
      <p className="mt-3 text-base leading-relaxed text-pretty">
        {nbsp('Когда приложение установлено, дайте ему небольшое дело. Выберите, что вам ближе, скопируйте готовый запрос и отправьте его в ChatGPT.')}
      </p>

      <fieldset className="mt-6 min-w-0">
        <legend className="font-bold">С чем вам помочь?</legend>
        <div className="mt-3 space-y-3">
          {FIRST_REQUEST_OPTIONS.map((item) => (
            <label
              key={item.id}
              className={`${choiceClass} ${option?.id === item.id ? 'border-brand-navy bg-brand-sky/20' : 'border-border hover:border-brand-navy/50'}`}
            >
              <input
                type="radio"
                name="first-request"
                value={item.id}
                checked={option?.id === item.id}
                onChange={() => choose(item)}
                className="mt-1 size-4 shrink-0 accent-brand-navy"
              />
              <span>{nbsp(item.label)}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <noscript>Чтобы выбрать вариант, включите в браузере JavaScript. Или отправьте в ChatGPT такой запрос: «Предложи три простых ужина из яиц, картофеля, сыра и помидоров».</noscript>

      {option && (
        <>
          <div className="mt-6">
            <p className="font-bold">Ваш запрос</p>
            {/* Без nbsp: текст могут выделить и скопировать вручную */}
            <blockquote className="mt-3 break-words border-l-4 border-brand-navy/25 bg-brand-sky/10 p-3 text-base leading-relaxed">
              {option.prompt}
            </blockquote>
            <p className="mt-3 text-sm text-muted-foreground">{nbsp(option.hint)}</p>
            <CopyPromptButton
              key={option.id}
              text={option.prompt}
              copiedMessage="Запрос скопирован. Откройте приложение ChatGPT, вставьте запрос в новое сообщение и отправьте."
            />
            <p className="mt-3 text-sm text-muted-foreground">
              {nbsp('Читаете с компьютера, а ChatGPT на телефоне? Просто перепечатайте запрос: он короткий.')}
            </p>
          </div>

          <fieldset className="mt-6 min-w-0">
            <legend className="font-heading text-xl font-extrabold text-brand-navy">Ответ пришёл? Проверьте его</legend>
            <p className="mt-3 text-base leading-relaxed">{nbsp('Отметьте, что получилось.')}</p>
            <div className="mt-3 space-y-3">
              {answerChecks(option).map((check, index) => (
                <label
                  key={check.title}
                  className={`${choiceClass} ${checked.includes(index) ? 'border-brand-navy bg-brand-sky/20' : 'border-border hover:border-brand-navy/50'}`}
                >
                  <input
                    type="checkbox"
                    checked={checked.includes(index)}
                    onChange={() => toggle(index)}
                    className="mt-1 size-4 shrink-0 accent-brand-navy"
                  />
                  <span><strong>{nbsp(check.title)}</strong> {nbsp(check.text)}</span>
                </label>
              ))}
            </div>
          </fieldset>
          <p className="mt-3 text-base leading-relaxed">
            {nbsp('Что-то не так? Напишите следующим сообщением, что исправить. Например: «Сделай короче» или «Объясни проще».')}
          </p>
        </>
      )}

      <div role="status">
        {done && (
          <p className="mt-6 text-base leading-relaxed">
            Хотите продолжить? Посмотрите{' '}
            <Link href={FIRST_REQUEST_LESSON_HREF} className="font-bold underline underline-offset-2 hover:text-primary">
              бесплатный урок о том, как объяснить задачу ИИ
            </Link>
            , входить на сайт не нужно.
          </p>
        )}
      </div>
    </section>
  );
}
