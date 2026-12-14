import id from './i18n/id.json';
import en from './i18n/en.json';

export type Lang = 'id' | 'en';
export type Key = keyof typeof id;

// Tipe ini membuat build gagal bila en.json kehilangan kunci.
const dict: Record<Lang, Record<Key, string>> = { id, en };

let lang: Lang = localStorage.getItem('lang') === 'en' ? 'en' : 'id';

export const getLang = () => lang;

export function setLang(next: Lang) {
  lang = next;
  localStorage.setItem('lang', next);
}

export const t = (key: Key) => dict[lang][key];
