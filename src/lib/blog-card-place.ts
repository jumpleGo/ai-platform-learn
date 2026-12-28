import type { Block } from '@/lib/markdown';

// Номер блока, после которого стоит карточка урока: перед ближайшим заголовком после
// первой трети статьи, а если заголовков дальше нет, то после всего текста (#2748).
export function lessonCardIndex(blocks: Block[]): number {
  const firstThirdEnd = Math.max(0, Math.ceil(blocks.length / 3) - 1);
  const nextHeading = blocks.findIndex((block, i) => i > firstThirdEnd && block.t === 'heading');
  return (nextHeading === -1 ? blocks.length : nextHeading) - 1;
}
