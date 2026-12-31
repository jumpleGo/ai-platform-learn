import { Fragment } from 'react';
import { getCourseLeadParts } from '@/lib/course-lead';
import { nbsp } from '@/lib/typography';
import { DoodleUnderline } from '@/components/doodle-decor';
import { RichText } from '@/components/markdown';

export function CourseLead({ slug, lead }: { slug: string; lead: string }) {
  const parts = getCourseLeadParts(slug);
  if (!parts) return <RichText text={lead} />;
  return parts.map((part, index) => {
    if (part.underline) {
      // Точка или запятая после подчёркнутой фразы держится за неё, а не уходит одна на новую строку
      const tail = /^[.,!?…]+/.exec(parts[index + 1]?.text ?? '')?.[0];
      return (
        <span key={index} className="relative inline-block whitespace-nowrap text-brand-navy">
          {part.text}
          {/* знак вне потока: на 375px фраза занимает всю строку, и лишние пиксели перенесли бы её */}
          {tail && <span className="absolute left-full text-muted-foreground">{tail}</span>}
          <DoodleUnderline
            thin
            color={part.underline === 'green' ? 'var(--color-scarf-green)' : 'var(--color-goose-red)'}
            className="opacity-70"
          />
        </span>
      );
    }
    const text = parts[index - 1]?.underline ? part.text.replace(/^[.,!?…]+/, '') : part.text;
    return <Fragment key={index}>{nbsp(text)}</Fragment>;
  });
}
