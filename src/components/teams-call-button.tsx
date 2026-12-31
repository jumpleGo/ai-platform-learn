'use client';

import { Send } from 'lucide-react';
import { track } from '@/lib/analytics/track-client';
import { EVENTS } from '@/lib/analytics/events';
import { TELEGRAM_DM } from '@/lib/site';

// Созвон назначаем в личке: отдельного календаря для записи нет
export function TeamsCallButton({ position }: { position: 'teams_hero' | 'teams_bottom' }) {
  return (
    <div className="space-y-3">
      <a
        href={TELEGRAM_DM}
        target="_blank"
        rel="noopener noreferrer"
        onClick={() => track(EVENTS.telegramClicked, { cta_position: position })}
        className="btn-goose inline-flex h-12 items-center gap-2 rounded-xl border-2 border-brand-navy px-6 text-[15px] font-extrabold tracking-tight text-brand-navy shadow-[0_3px_0_0_var(--color-goose-red)] transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_5px_0_0_var(--color-goose-red)] motion-reduce:hover:translate-y-0"
      >
        <Send className="size-4" aria-hidden />
        Записаться на созвон
      </a>
      <p className="text-sm text-muted-foreground text-pretty">
        Откроется мой Telegram. Напишите пару слов о&nbsp;команде, и&nbsp;договоримся о&nbsp;времени.
      </p>
    </div>
  );
}
