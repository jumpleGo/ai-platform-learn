import { SectionHead } from '@/components/section-head';
import type { BeforeAfterCase as CaseData } from '@/lib/fitstars-case';
import { nbspDeep } from '@/lib/typography';

// Пример клиента «Что было → что стало». Пока одна из сторон пуста, не рисует ничего
export function BeforeAfterCase({ data }: { data: CaseData }) {
  const { company, before, after } = nbspDeep(data);
  if (before.length === 0 || after.length === 0) return null;
  return (
    <section className="animate-rise space-y-6 sm:space-y-7">
      <SectionHead title={`${company}: что было → что стало`} />
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {[{ title: 'Что было', items: before }, { title: 'Что стало', items: after }].map((side) => (
          <div key={side.title} className="rounded-2xl border border-border bg-card p-6 sm:p-7">
            <h3 className="font-heading text-xl font-extrabold tracking-tight text-brand-navy">{side.title}</h3>
            <ul className="mt-3 space-y-3">
              {side.items.map((item) => (
                <li key={item} className="leading-relaxed text-muted-foreground text-pretty">{item}</li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </section>
  );
}
