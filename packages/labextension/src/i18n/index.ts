import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import en from './locales/en.json';
import de from './locales/de.json';

export const LANGUAGES = [
  { code: 'en', label: 'English' },
  { code: 'de', label: 'Deutsch' }
] as const;

const STORAGE_KEY = 'lang';

function savedLanguage(): string | null {
  try {
    const value = localStorage.getItem(STORAGE_KEY);
    return LANGUAGES.some(l => l.code === value) ? value : null;
  } catch {
    return null;
  }
}

i18n.on('languageChanged', lng => {
  document.documentElement.lang = lng;
  try {
    localStorage.setItem(STORAGE_KEY, lng);
  } catch {
  }
});

i18n.use(initReactI18next).init({
  resources: {
    en: { translation: en },
    de: { translation: de }
  },
  lng: savedLanguage() ?? 'en', // english by default
  fallbackLng: 'en', // fallback if the translation is not found in Dutch
  supportedLngs: LANGUAGES.map(l => l.code),
  interpolation: { escapeValue: false }
});

export default i18n;
