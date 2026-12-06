'use client';
import { useState } from 'react';
import SiteHeader from '../components/site-header';
import { useLanguage } from '../components/language';
import translations from '../../data/family-demo-translations.json';
import './family-demo.css';

// Examples only. No data is sent, read or retained outside React state.
const samples = ['Merge Royal', 'Falling Fruits', '2048 Cube Run'];
export default function FamilyDemo() {
  const { lang } = useLanguage();
  const t = translations[lang];
  const [role, setRole] = useState('player');
  const [played, setPlayed] = useState(false);
  const [game, setGame] = useState(samples[0]);
  const [style, setStyle] = useState('direct');
  const [suggestion, setSuggestion] = useState({ game: samples[1], style: 'gentle' });
  const [message, setMessage] = useState(false);
  const count = played ? 4 : 3;
  return <main className="family-demo">
    <SiteHeader />
    <div className="family-demo-banner" role="note"><strong>{t[0]}</strong><p>{t[1]}</p></div>
    <header className="family-demo-heading"><div><p className="family-demo-kicker">GAME9K</p><h1>{t[2]}</h1><p>{t[3]}</p></div><div className="family-demo-role" role="group" aria-label={`${t[4]} / ${t[5]}`}><button type="button" aria-pressed={role === 'player'} onClick={() => setRole('player')}>{t[4]}</button><button type="button" aria-pressed={role === 'parent'} onClick={() => setRole('parent')}>{t[5]}</button></div></header>
    <div className="family-demo-layout">
      <div className="family-demo-primary">
        {role === 'player' ? <>
          <section className="family-demo-card family-demo-score"><div className="family-demo-score-head"><div><p className="family-demo-eyebrow">{t[6]}</p><strong>{count}</strong></div><div className="family-demo-today"><span>{t[7]}</span><b>{played ? 1 : 0} / 10</b></div></div><progress max="10" value={played ? 1 : 0} aria-label={t[7]} /><p>{t[8]}</p><button className="family-demo-action" type="button" onClick={() => setPlayed(true)} disabled={played}>{played ? t[10] : t[9]}</button><p className="family-demo-detail"><strong>{t[26]}</strong> · {t[27]}</p></section>
          <section className="family-demo-card"><p className="family-demo-eyebrow">{t[11]}</p><h2>{t[31]}</h2><div className="family-demo-game"><span className="family-demo-game-art" aria-hidden="true">✦</span><div><strong dir="auto">{suggestion.game}</strong><p>{t[11]} · {suggestion.style === 'direct' ? t[20] : t[21]}</p></div></div><p>{t[12]}</p></section>
        </> : <>
          <section className="family-demo-card"><p className="family-demo-eyebrow">{t[15]}</p><h2>{t[29]}</h2><div className="family-demo-activity"><span className="family-demo-game-art" aria-hidden="true">▶</span><div><strong>Merge Royal</strong><p>{t[16]} · {t[7]}</p></div></div><p>{t[17]}</p></section>
          <section className="family-demo-card"><p className="family-demo-eyebrow">{t[11]}</p><h2>{t[18]}</h2><div className="family-demo-form"><label>{t[31]}<select value={game} onChange={e => {setGame(e.target.value); setMessage(false);}}>{samples.map(g=><option key={g} value={g}>{g}</option>)}</select></label><fieldset><legend>{t[19]}</legend><label><input type="radio" name="style" value="direct" checked={style === 'direct'} onChange={e=>{setStyle(e.target.value);setMessage(false);}} /> {t[20]}</label><label><input type="radio" name="style" value="gentle" checked={style === 'gentle'} onChange={e=>{setStyle(e.target.value);setMessage(false);}} /> {t[21]}</label></fieldset><p>{t[22]}</p><button type="button" className="family-demo-action" onClick={()=>{setSuggestion({game,style});setMessage(true);}}>{t[23]}</button>{message && <p className="family-demo-feedback" role="status">{t[28]}</p>}</div></section>
        </>}
      </div>
      <aside className="family-demo-side"><section className="family-demo-card family-demo-connection"><p className="family-demo-eyebrow">{t[13]}</p><h2>{t[30]}</h2><p>{t[14]}</p><div className="family-demo-divider" /><strong>{t[24]}</strong><p>{t[25]}</p></section></aside>
    </div>
  </main>;
}
