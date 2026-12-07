const LINKS = /\[([^\]\r\n]+)\]\((<[^<>\s]+>|(?:[^\s<>()]|\([^\s()]*\))+)(?:[ \t]+(?:"[^"\r\n]*"|'[^'\r\n]*'))?\)|https?:\/\/(?:[^\s<>"'`()\[\]*«»]|\([^\s()]*\))+/gi;
const CODE = /^[ \t]*(`{3,})[^\r\n]*\r?\n([\s\S]*?)^[ \t]*\1[ \t]*(?=\r?$)|(`+)([^`\r\n]+)\3/gm;
const LIST_MARKERS = /^[ \t]*(?:>[ \t]*)*\d+[.)][ \t]+/gm;
const NUMBERS = /[+−-]?\d+(?:[.,]\d+)*/g;

function collectNotes(text: string) {
  const links = new Set<string>();
  const withoutLinkTargets = text.replace(LINKS, (match, label?: string, target?: string) => {
    links.add(target === undefined ? match.replace(/[.,;:!?]+$/, '') : target.replace(/^<|>$/g, ''));
    return label === undefined ? ' ' : ` ${label} `;
  });

  const commands = new Set<string>();
  for (const match of text.matchAll(CODE)) {
    for (const line of (match[2] ?? match[4]).split(/\r?\n/)) {
      const command = line.trim();
      if (command) commands.add(command);
    }
  }

  const numbers = new Set(withoutLinkTargets.replace(LIST_MARKERS, '').match(NUMBERS) ?? []);
  return { numbers, commands, links };
}

function missing(source: Set<string>, result: Set<string>): string[] {
  return Array.from(source).filter((item) => !result.has(item));
}

export function checkLessonNotes(raw: string, markdown: string) {
  const source = collectNotes(raw);
  const result = collectNotes(markdown);
  return {
    missingNumbers: missing(source.numbers, result.numbers),
    missingCommands: missing(source.commands, result.commands),
    missingLinks: missing(source.links, result.links),
  };
}
