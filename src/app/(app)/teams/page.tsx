import type { Metadata } from 'next';
import { Check } from 'lucide-react';
import { TitleAccent } from '@/components/accent';
import { SectionHead } from '@/components/section-head';
import { TeamsCallButton } from '@/components/teams-call-button';
import { nbsp, nbspDeep } from '@/lib/typography';

export const metadata: Metadata = {
  title: 'ИИ-агенты для команд разработки: настройка и обучение — GELATO',
  description:
    'Перевожу команды разработки на ИИ-агентов: настраиваю агентов под вашу команду, помогаю с внедрением и обучаю сотрудников. Условия обсуждаем индивидуально.',
  alternates: { canonical: '/teams' },
};

const INCLUDED = nbspDeep([
  {
    title: 'Настройка агентов под команду',
    text: 'Делаю агентов под ваши задачи и под то, как у вас устроена работа.',
  },
  {
    title: 'Помощь с внедрением',
    text: 'Помогаю команде начать пользоваться агентами в обычной работе и разобраться, если что-то не получается.',
  },
  {
    title: 'Обучение сотрудников',
    text: 'Показываю, как ставить агентам задачи и проверять результат. Объём обучения обговариваем.',
  },
]);

const OPTIONS = nbspDeep([
  {
    title: 'Настройка под команду',
    format: 'Разовая работа',
    points: [
      'Делаю агентов отдельно под каждую команду. Готового набора для всех нет.',
      'Дальше команда ведёт их сама, силами своих разработчиков.',
    ],
  },
  {
    title: 'Настройка и поддержка',
    format: 'Разовая работа, а потом помощь каждый месяц',
    points: [
      'Так же настраиваю агентов отдельно под вашу команду.',
      'Дальше сам слежу за агентами и чиню, когда ломаются.',
      'Обновляю агентов, когда выходят новые модели ИИ.',
      'Подойдёт компаниям, которые не хотят заниматься этим сами.',
    ],
  },
]);

export default function TeamsPage() {
  return (
    <div className="space-y-20 font-medium sm:space-y-24">
      <section className="animate-rise space-y-8 pt-6 sm:pt-10">
        <div className="space-y-3">
          <h1 className="font-heading text-[clamp(2.6rem,7vw,5.25rem)]/[0.98] font-bold tracking-[-0.035em] text-balance text-brand-navy">
            Для <TitleAccent>команд</TitleAccent>
          </h1>
          <div className="max-w-2xl space-y-3 text-lg leading-[1.35] text-muted-foreground text-pretty sm:text-xl">
            <p>
              {nbsp('Перевожу команды разработки на ИИ-агентов: настраиваю их, помогаю с внедрением и обучаю сотрудников.')}
            </p>
            <p>
              {nbsp('ИИ-агент — это программа, которая получает задачу обычными словами и сама выполняет её по шагам: например, читает код, вносит правки и запускает проверки.')}
            </p>
          </div>
        </div>
        <TeamsCallButton position="teams_hero" />
      </section>

      <section className="animate-rise space-y-8">
        <SectionHead title="Что входит в работу" />
        <ul className="grid grid-cols-1 gap-5 lg:grid-cols-3">
          {INCLUDED.map((item) => (
            <li key={item.title} className="rounded-2xl border border-border bg-card p-6 sm:p-7">
              <h3 className="font-heading text-xl font-extrabold tracking-tight text-balance text-brand-navy">{item.title}</h3>
              <p className="mt-3 leading-relaxed text-muted-foreground text-pretty">{item.text}</p>
            </li>
          ))}
        </ul>
      </section>

      <section className="animate-rise space-y-8">
        <SectionHead title="Два варианта на выбор" note="Разница в том, кто ведёт агентов после настройки: ваша команда или я." />
        <ul className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          {OPTIONS.map((option) => (
            <li key={option.title} className="rounded-3xl border-2 border-brand-navy/15 bg-card p-6 sm:p-8">
              <h3 className="font-heading text-2xl font-extrabold tracking-tight text-balance text-brand-navy">{option.title}</h3>
              <p className="mt-3 text-lg text-brand-navy">{option.format}</p>
              <ul className="mt-6 space-y-3">
                {option.points.map((point) => (
                  <li key={point} className="flex gap-3 leading-relaxed text-muted-foreground">
                    <Check className="mt-1 size-4 shrink-0 text-brand-navy" aria-hidden />
                    <span className="min-w-0 text-pretty">{point}</span>
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
      </section>

      <section className="animate-rise space-y-8">
        <SectionHead
          title="Сколько это стоит"
          note="Всё обсуждается индивидуально, под каждую команду. Расскажите на созвоне, чем занимается ваша команда и что хотите поручить агентам."
        />
        <TeamsCallButton position="teams_bottom" />
      </section>
    </div>
  );
}
