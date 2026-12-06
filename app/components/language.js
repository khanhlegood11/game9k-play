'use client';
import { createContext, useContext, useEffect, useState } from 'react';

const languages = { vi:'Tiếng Việt', en:'English', zh:'中文', es:'Español', hi:'हिन्दी', ar:'العربية', fr:'Français', pt:'Português', ru:'Русский', ja:'日本語', ko:'한국어', it:'Italiano' };
const labels = {
  vi:['Ngôn ngữ','Trang chủ'], en:['Language','Home'], zh:['语言','首页'], es:['Idioma','Inicio'], hi:['भाषा','होम'], ar:['اللغة','الرئيسية'], fr:['Langue','Accueil'], pt:['Idioma','Início'], ru:['Язык','Главная'], ja:['言語','ホーム'], ko:['언어','홈'], it:['Lingua','Home']
};
const LanguageContext = createContext(null);
export function LanguageProvider({ children }) {
  const [lang, setLang] = useState('vi');
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    try { const saved = localStorage.getItem('playcombo-language'); if (languages[saved]) setLang(saved); } catch {}
    setLoaded(true);
    const sync = e => { if (e.key === 'playcombo-language' && languages[e.newValue]) setLang(e.newValue); };
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, []);
  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
    if (loaded) try { localStorage.setItem('playcombo-language', lang); } catch {}
  }, [lang, loaded]);
  return <LanguageContext.Provider value={{ lang, setLang }}>{children}</LanguageContext.Provider>;
}
export function useLanguage() { return useContext(LanguageContext); }
export function LanguageSelector() {
  const { lang, setLang } = useLanguage();
  return <label className="language"><svg className="language-icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.4 3.8 5.4 3.8 9S14.5 18.6 12 21M12 3C9.5 5.4 8.2 8.4 8.2 12S9.5 18.6 12 21"/></svg><span className="sr-only">{labels[lang][0]}</span><select aria-label={labels[lang][0]} value={lang} onChange={e => setLang(e.target.value)}>{Object.entries(languages).map(([code, name]) => <option key={code} value={code}>{name}</option>)}</select></label>;
}
export function HomeLabel() { const { lang } = useLanguage(); return labels[lang][1]; }
const untranslated = { en:'The full content of this page is currently available only in Vietnamese.', zh:'本页面的完整内容目前仅提供越南语版本。', es:'El contenido completo de esta página solo está disponible en vietnamita por ahora.', hi:'इस पृष्ठ की पूरी सामग्री अभी केवल वियतनामी में उपलब्ध है।', ar:'المحتوى الكامل لهذه الصفحة متاح حالياً باللغة الفيتنامية فقط.', fr:'Le contenu complet de cette page est actuellement disponible uniquement en vietnamien.', pt:'O conteúdo completo desta página está disponível apenas em vietnamita no momento.', ru:'Полное содержание этой страницы пока доступно только на вьетнамском языке.', ja:'このページの全文は現在ベトナム語のみで提供されています。', ko:'이 페이지의 전체 내용은 현재 베트남어로만 제공됩니다.', it:'Il contenuto completo di questa pagina è attualmente disponibile solo in vietnamita.' };
export function VietnameseContentNotice() {
  const { lang } = useLanguage();
  return lang === 'vi' ? null : <p className="language-notice" role="status">{untranslated[lang]}</p>;
}
