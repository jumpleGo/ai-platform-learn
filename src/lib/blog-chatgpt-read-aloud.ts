import type { BlogPost } from './blog';

export const CHATGPT_READ_ALOUD_POST = {
  slug: 'izmenilsya-golos-ozvuchki-chatgpt',
  title: 'Почему в ChatGPT изменился голос, который читает ответы вслух, и как вернуть старый',
  lead: 'Что можно сделать до 5 января 2027 года, что остаётся после этой даты и почему нужной настройки может не быть. По справке OpenAI.',
  seoTitle: 'Изменился голос озвучки в ChatGPT: как вернуть — GELATO',
  seoDescription: 'OpenAI обновила голоса, которыми ChatGPT читает ответы вслух, 15 декабря 2026 года. Как вернуть старый голос до 5 января 2027 года и что будет после.',
  published: '2026-12-31',
  updated: '2026-12-31',
  topic: 'Нейросети',
  body: `Голос изменился, потому что 15 декабря 2026 года OpenAI [обновила голоса, которыми ChatGPT читает ответы вслух](https://help.openai.com/en/articles/20001638-retiring-advanced-and-standard-voice-in-chatgpt). До 5 января 2027 года старый голос можно вернуть в настройках на сайте ChatGPT, но переключатель виден не у всех. 5 января 2027 года старые голоса отключают, и после этого остаются только новые.

## До 5 января 2027 года: как вернуть старый голос

Менять эту настройку [можно только на сайте](https://help.openai.com/en/articles/20001638-retiring-advanced-and-standard-voice-in-chatgpt), в приложении не получится.

1. Откройте ChatGPT в браузере и войдите в свой аккаунт.
2. Перейдите в «Настройки» > «Голос» (Settings > Voice).
3. В разделе «Чтение вслух» (Read Aloud) откройте список «Модель» (Model).
4. Выберите «Прежняя» (Legacy).

Выбор [подействует на всех устройствах](https://help.openai.com/en/articles/20001638-retiring-advanced-and-standard-voice-in-chatgpt), где вы вошли в тот же аккаунт и ту же рабочую область, например область вашей компании. Чтобы снова включить новые голоса, выберите в том же списке «Новейшая» (Latest).

Русские названия взяты из [русской справки OpenAI](https://help.openai.com/ru-ru/articles/20001638-retiring-advanced-and-standard-voice-in-chatgpt). Это машинный перевод, поэтому у вас на экране слова могут немного отличаться.

### Если списка «Модель» нет

Значит, для вашего аккаунта или рабочей области [эта возможность недоступна](https://help.openai.com/en/articles/20001638-retiring-advanced-and-standard-voice-in-chatgpt). Другого способа вернуть старый голос справка не называет.

## После 5 января 2027 года: что остаётся

5 января 2027 года OpenAI [отключает старые голоса и убирает список «Модель»](https://help.openai.com/en/articles/20001638-retiring-advanced-and-standard-voice-in-chatgpt) из раздела «Чтение вслух». После этой даты:

- вернуть старый голос через настройки нельзя;
- если у вас был выбран старый голос, ChatGPT сам перейдёт на новый;
- слушать ответы вслух по-прежнему можно, только новыми голосами.

## Озвучка ответа и голосовой разговор — разные функции

- **Озвучка ответа.** ChatGPT [читает вслух уже написанный ответ](https://help.openai.com/en/articles/20001274-chatgpt-voice). Эта статья о ней.
- **Голосовой разговор.** Вы [говорите с ChatGPT и слышите ответ голосом](https://help.openai.com/en/articles/20001274-chatgpt-voice).

В голосовом разговоре тоже были перемены: 11 декабря 2026 года OpenAI отключила два его прежних режима, расширенный и стандартный (Advanced и Standard Voice). Переключатель из этой статьи [их не вернёт](https://help.openai.com/en/articles/20001638-retiring-advanced-and-standard-voice-in-chatgpt): он меняет только озвучку ответов.

## Официальные источники

- [Retiring Advanced and Standard Voice in ChatGPT](https://help.openai.com/en/articles/20001638-retiring-advanced-and-standard-voice-in-chatgpt) — справка OpenAI о смене голосов. Есть [русская версия](https://help.openai.com/ru-ru/articles/20001638-retiring-advanced-and-standard-voice-in-chatgpt).
- [ChatGPT Voice](https://help.openai.com/en/articles/20001274-chatgpt-voice) — справка OpenAI о голосовом разговоре.

Сверено 31 декабря 2026 года.`,
  faq: [
    {
      question: 'Можно ли вернуть старый голос озвучки в ChatGPT?',
      answer: 'До 5 января 2027 года — да, на сайте ChatGPT, если в настройках голоса у вас есть список «Модель» (Model). 5 января 2027 года старые голоса отключают, и после этой даты вернуть их через настройки нельзя.',
    },
    {
      question: 'Почему у меня нет переключателя на старый голос?',
      answer: 'Менять голос озвучки можно только на сайте ChatGPT, в приложении этой настройки нет. Если её нет и на сайте, для вашего аккаунта или рабочей области она недоступна. А 5 января 2027 года её убирают у всех.',
    },
    {
      question: 'Перестанет ли ChatGPT читать ответы вслух после 5 января 2027 года?',
      answer: 'Нет. Озвучка ответов остаётся, но только с новыми голосами.',
    },
  ],
  lessonPath: null,
  cover: '/blog/otkrytye-modeli-video-i-ozvuchki.webp',
} satisfies BlogPost;
