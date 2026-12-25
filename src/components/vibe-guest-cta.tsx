import { ArrowDown } from 'lucide-react';

// Кнопка героя лендинга вибкода для гостя. До тарифов со страницы не уводим (#2337):
// бесплатный урок, первичный по тесту vibe_landing_free_cta, стоит после тарифов.
export function VibeGuestCta() {
  return (
    <a
      href="#pricing"
      className="btn-goose inline-flex h-12 items-center gap-2 rounded-xl border-2 border-brand-navy px-6 text-base font-extrabold tracking-tight text-brand-navy shadow-[0_3px_0_0_var(--color-goose-red)] transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_5px_0_0_var(--color-goose-red)] motion-reduce:hover:translate-y-0"
    >
      К тарифам
      <ArrowDown className="size-4" aria-hidden />
    </a>
  );
}
