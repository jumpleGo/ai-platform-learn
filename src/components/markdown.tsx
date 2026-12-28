import { Fragment, type ReactNode } from 'react';
import { parseBlocks, parseBold, parseInline, type Inline } from '@/lib/markdown';

// Безопасные ссылки: только http(s), остальное гасим (без javascript: и пр.)
function safeHref(href: string): string | null {
  try {
    const u = new URL(href, 'https://x');
    return u.protocol === 'http:' || u.protocol === 'https:' ? href : null;
  } catch {
    return null;
  }
}

function Kbd({ keys }: { keys: string[] }) {
  return (
    <span className="inline-flex items-center gap-0.5 align-baseline">
      {keys.map((k, i) => (
        <Fragment key={i}>
          {i > 0 && <span className="px-0.5 text-xs text-muted-foreground">+</span>}
          <kbd className="inline-flex min-w-5 items-center justify-center rounded-md border border-border border-b-2 bg-muted px-1.5 py-0.5 font-mono text-[0.75em] font-medium text-foreground shadow-sm">
            {k}
          </kbd>
        </Fragment>
      ))}
    </span>
  );
}

function Inlines({ tokens, bold = false }: { tokens: Inline[]; bold?: boolean }) {
  return (
    <>
      {tokens.map((tok, i) => {
        switch (tok.t) {
          case 'text':
            return <Fragment key={i}>{tok.v}</Fragment>;
          case 'bold':
            return <strong key={i} className="font-black text-brand-navy"><Inlines tokens={parseBold(tok.v)} bold /></strong>;
          case 'italic':
            return <em key={i}>{tok.v}</em>;
          case 'code':
            return (
              <code key={i} className="rounded-md bg-muted px-1.5 py-0.5 font-mono text-[0.85em] text-foreground">
                {tok.v}
              </code>
            );
          case 'kbd':
            return <Kbd key={i} keys={tok.keys} />;
          case 'link': {
            const href = safeHref(tok.href);
            if (!href) return <Fragment key={i}>{tok.label}</Fragment>;
            const isInternal = /^\/(?![\t\r\n]*[/\\])/.test(href);
            return (
              <a
                key={i}
                href={href}
                target="_blank"
                rel={isInternal ? 'noopener' : 'noopener noreferrer'}
                className={`${bold ? 'font-black' : 'font-medium'} text-primary underline decoration-primary/30 underline-offset-2 transition-colors hover:decoration-primary`}
              >
                {tok.label}
              </a>
            );
          }
        }
      })}
    </>
  );
}

// Рендер markdown-материалов урока
// Строка контента с простой разметкой внутри: **жирный**, *курсив*, `код`,
// ссылки. Нужна там, где текст из lib рендерится как обычный текст абзаца —
// сам по себе он разметку не разбирает.
export function RichText({ text }: { text: string }) {
  return <Inlines tokens={parseInline(text)} />;
}

// Вариант «read» — для длинных статей блога: крупнее кегль, свободнее интерлиньяж,
// заголовки крупнее и с большим отбивом сверху. Обычный вариант остаётся компактным:
// им набраны короткие блоки материалов внутри уроков.
export function Markdown({ source, className, variant = 'default', insertAfterBlock }: {
  source: string;
  className?: string;
  variant?: 'default' | 'read';
  insertAfterBlock?: { index: number; content: ReactNode };
}) {
  const blocks = parseBlocks(source);
  if (blocks.length === 0) return null;
  const read = variant === 'read';
  return (
    <div className={className}>
      {blocks.map((b, i) => {
        switch (b.t) {
          case 'heading': {
            const h2 = read
              ? 'mt-11 mb-3 font-heading text-2xl font-extrabold tracking-tight text-balance text-brand-navy first:mt-0 sm:text-[1.75rem]'
              : 'mt-7 mb-2.5 font-heading text-xl font-bold tracking-tight text-balance first:mt-0';
            const h3 = read
              ? 'mt-7 mb-2 font-heading text-lg font-bold tracking-tight text-brand-navy first:mt-0'
              : 'mt-5 mb-2 font-heading text-base font-bold tracking-tight first:mt-0';
            const cls = b.level === 2 ? h2 : h3;
            return b.level === 2
              ? <h2 key={i} className={cls}><Inlines tokens={parseInline(b.text)} /></h2>
              : <h3 key={i} className={cls}><Inlines tokens={parseInline(b.text)} /></h3>;
          }
          case 'images':
            return (
              <figure key={i} className={b.items.length > 1 ? 'mt-7 grid grid-cols-2 gap-3 sm:gap-4' : 'mt-7'}>
                {b.items.map((im) => (
                  <div key={im.src} className="overflow-hidden rounded-2xl border-2 border-brand-navy bg-white shadow-[4px_4px_0_0] shadow-brand-navy">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={im.src} alt={im.alt} loading="lazy" className="block h-auto w-full" />
                    {im.alt && <figcaption className="px-3 py-2 text-sm text-brand-charcoal/75">{im.alt}</figcaption>}
                  </div>
                ))}
              </figure>
            );
          case 'p':
            return (
              <p
                key={i}
                className={read
                  ? 'mt-4 text-[1.0625rem]/[1.7] text-pretty text-brand-charcoal/90 first:mt-0 sm:text-[1.125rem]/[1.72]'
                  : 'mt-3 leading-relaxed text-pretty text-muted-foreground first:mt-0'}
              >
                <Inlines tokens={parseInline(b.text)} />
              </p>
            );
          case 'ul':
            return (
              <ul key={i} className={read ? 'mt-4 space-y-2.5 first:mt-0' : 'mt-3 space-y-1.5 first:mt-0'}>
                {b.items.map((it, j) => (
                  <li
                    key={j}
                    className={read
                      ? 'flex gap-3 text-[1.0625rem]/[1.65] text-brand-charcoal/90 sm:text-[1.125rem]/[1.65]'
                      : 'flex gap-2.5 leading-relaxed text-muted-foreground'}
                  >
                    <span className="mt-2 size-1.5 shrink-0 rounded-full bg-primary/60" aria-hidden />
                    <span><Inlines tokens={parseInline(it)} /></span>
                  </li>
                ))}
              </ul>
            );
          case 'ol': {
            const start = b.start ?? 1;
            return (
              <ol key={i} className="mt-3 space-y-2 first:mt-0" start={start}>
                {b.items.map((it, j) => (
                  <li key={j} className="flex items-start gap-2.5 leading-relaxed text-muted-foreground">
                    <span className="font-marker text-2xl leading-none text-primary shrink-0 select-none">
                      {start + j}.
                    </span>
                    <span className="min-w-0 pt-0.5"><Inlines tokens={parseInline(it)} /></span>
                  </li>
                ))}
              </ol>
            );
          }
          case 'callout':
            return (
              <div key={i} className="mt-4 rounded-xl border border-primary/20 bg-primary/5 px-4 py-3 first:mt-0">
                <p className="leading-relaxed text-pretty text-foreground/90">
                  <Inlines tokens={parseInline(b.text)} />
                </p>
              </div>
            );
          case 'code':
            return (
              <pre key={i} className="mt-4 overflow-x-auto rounded-xl border border-border bg-secondary p-4 font-mono text-sm first:mt-0">
                <code>{b.text}</code>
              </pre>
            );
          case 'table':
            return (
              <div key={i} className="mt-4 overflow-x-auto first:mt-0">
                <table className="w-full border-collapse text-sm">
                  <thead>
                    <tr>
                      {b.headers.map((h, j) => (
                        <th key={j} className="border-b border-border px-3 py-2 text-left font-semibold text-foreground">
                          <Inlines tokens={parseInline(h)} />
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {b.rows.map((row, j) => (
                      <tr key={j} className="border-b border-border/50 last:border-0">
                        {row.map((cell, k) => (
                          <td key={k} className="px-3 py-2 text-muted-foreground">
                            <Inlines tokens={parseInline(cell)} />
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );
        }
      }).flatMap((block, i) => i === insertAfterBlock?.index
        ? [block, <Fragment key="insert-after-block">{insertAfterBlock.content}</Fragment>]
        : [block])}
    </div>
  );
}
