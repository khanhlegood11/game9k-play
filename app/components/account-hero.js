'use client';
import { useLanguage } from './language';
import translations from '../../data/account-translations.json';

export default function AccountHero() {
  const { lang } = useLanguage();
  const t = translations[lang];
  return <section className="studio-hero"><h1>{t[0]}</h1><p>{t[1]}</p></section>;
}
