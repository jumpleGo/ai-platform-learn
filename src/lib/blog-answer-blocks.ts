type BlogAnswerBlock = {
  question: string;
  answer: string;
  example: string;
  source: {
    title: string;
    url: string;
    published: string;
  };
};

export const BLOG_ANSWER_BLOCKS: ReadonlyMap<string, BlogAnswerBlock> = new Map([
  ['pochemu-neyroset-vret', {
    question: 'Почему нейросеть уверенно сообщает то, чего не было?',
    answer: 'Нейросеть учится составлять правдоподобные ответы. Когда ей не хватает сведений, она может додумать ответ, вместо того чтобы сказать «не знаю». Поэтому уверенный тон ещё не значит, что ответ верный.',
    example: 'Если нейросеть привела цитату из книги, откройте книгу и найдите эту фразу в оригинале, прежде чем её использовать.',
    source: {
      title: 'OpenAI — Why language models hallucinate',
      url: 'https://openai.com/index/why-language-models-hallucinate/',
      published: '2025-09-05', // «September 5, 2025»
    },
  }],
  ['ii-agent-prostymi-slovami', {
    question: 'Чем ИИ-агент отличается от обычного чата?',
    answer: 'В обычном чате ИИ подсказывает, что сделать. ИИ-агент может выполнить задачу сам, если вы дали ему доступ к нужным файлам или программам. Он смотрит, что получилось после каждого шага, и решает, что делать дальше.',
    example: 'Попросите разобрать таблицу расходов. В чате вам могут подсказать, как сложить траты. Агент с доступом к таблице сам сгруппирует траты и покажет итог по каждой группе.',
    source: {
      title: 'Anthropic — Building effective agents',
      url: 'https://www.anthropic.com/research/building-effective-agents',
      published: '2024-12-19', // «Dec 19, 2024»
    },
  }],
]);
