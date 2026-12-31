// Пример FitStars для главной. Данные даёт Эмиль, придумывать их нельзя.
// Блок появится на главной сам, когда заполнены оба списка; строка списка — один пункт.
export type BeforeAfterCase = { company: string; before: readonly string[]; after: readonly string[] };

export const FITSTARS_CASE: BeforeAfterCase = {
  company: 'FitStars',
  before: [],
  after: [],
};
