'use client';
import Link from 'next/link';
import { VietnameseContentNotice, useLanguage } from '../components/language';
import SiteHeader from '../components/site-header';
import translations from '../../data/about-intro-translations.json';
import solutionTranslations from '../../data/about-solution-translations.json';
import foundationTranslations from '../../data/about-foundation-translations.json';

const pillars = [
  { number: '01', title: 'K1 · KNOW', values: ['KNOWLEDGE', 'KREATIVITY', 'KURIOSITY'], caption: 'INDIVIDUAL · Con người', tone: 'know' },
  { number: '02', title: 'K2 · KINSHIP', values: ['KINDNESS', 'KEEP PROMISES', 'KAIZEN'], caption: 'TEAM · Tập thể', tone: 'kinship' },
  { number: '03', title: 'K3 · KREATE', values: ['KINETIC', 'KATALYST', 'KINGDOM'], caption: 'FUTURE · Tương lai', tone: 'kreate' },
];
const logic = [
  { title: 'MINDSET', line: 'KNOW → CREATE → DISCOVER', caption: 'Học hỏi → Sáng tạo → Khám phá', tone: 'know' },
  { title: 'ACTION', line: 'COMMIT → ACT → IMPROVE', caption: 'Cam kết → Hành động → Cải tiến', tone: 'kinship' },
  { title: 'IMPACT', line: 'CARE → CONNECT → BUILD', caption: 'Tử tế → Gắn kết → Kiến tạo', tone: 'kreate' },
];

export default function AboutContent() {
  const { lang } = useLanguage();
  const t = translations[lang];
  const sol = solutionTranslations[lang];
  const f = foundationTranslations[lang];
  return <main className="about-page">
    <SiteHeader />
    <VietnameseContentNotice />

    <section className="about-hero pitch-hero">
      <p className="about-kicker"><span /> GAME9K · {t[0]}</p>
      <h1>{t[1]}<br /><em>{t[2]}</em></h1>
      <p>{t[3]}</p>
      <div className="pitch-actions"><a className="pitch-primary" href="#co-hoi">{t[4]} <span aria-hidden="true">↗</span></a><a className="pitch-secondary" href="#de-an">{t[5]} <span aria-hidden="true">↓</span></a></div>
      <div className="about-orbit" aria-hidden="true"><span>9K</span></div>
    </section>
    <div className="pitch-disclaimer"><span className="pitch-dot" /> {t[6]}</div>

    <section className="pitch-section" id="co-hoi">
      <div className="pitch-section-head"><div><p className="about-kicker">01 / {t[7]}</p><h2>{t[8]}<br /><em>{t[9]}</em></h2></div><p>{t[10]}</p></div>
      <div className="pitch-problems"><article><span>01</span><h3>{t[11]}</h3><p>{t[12]}</p></article><article><span>02</span><h3>{t[13]}</h3><p>{t[14]}</p></article><article><span>03</span><h3>{t[15]}</h3><p>{t[16]}</p></article></div>
    </section>

    <section className="pitch-section pitch-solution">
      <div className="pitch-section-head"><div><p className="about-kicker">02 / {sol[0]}</p><h2>{sol[1]}<br /><em>{sol[2]}</em></h2></div><p>{sol[3]}</p></div>
      <div className="pitch-products"><article><span className="product-index">01 / {sol[4]}</span><h3>{sol[5]}</h3><p>{sol[6]}</p><span className="product-status">{sol[7]}</span></article><article><span className="product-index">02 / {sol[8]}</span><h3>{sol[9]}</h3><p>{sol[10]}</p><span className="product-status">{sol[11]}</span></article><article><span className="product-index">03 / {sol[12]}</span><h3>Game9K Launchpad</h3><p>{sol[13]}</p><span className="product-status">{sol[11]}</span></article></div>
      <p className="pitch-note">{sol[14]}</p>
    </section>

    <section className="pitch-section pitch-model">
      <div className="pitch-section-head"><div><p className="about-kicker">03 / {sol[15]}</p><h2>{sol[16]}<br /><em>{sol[17]}</em></h2></div><p>{sol[18]}</p></div>
      <div className="model-grid"><article><span>01</span><h3>{sol[19]}</h3><p>{sol[20]}</p></article><article><span>02</span><h3>{sol[21]}</h3><p>{sol[22]}</p></article><article><span>03</span><h3>{sol[23]}</h3><p>{sol[24]}</p></article></div>
    </section>

    <section className="about-section" id="tri-ly">
      <div className="about-section-heading"><div><p className="about-kicker">04 / {f[0]}</p><h2>{f[1]}</h2></div><p>{f[2]}</p></div>
      <div className="philosophy-stack">
        {pillars.map((p, index) => <div key={p.title} className="pillar-wrap">
          {index > 0 && <div className="stack-arrow" aria-hidden="true">↓</div>}
          <article className={`pillar ${p.tone}`}><div className="pillar-top"><span className="pillar-number">{p.number} / 03</span><h3>{p.title}</h3><span className="pillar-spark" aria-hidden="true">✳</span></div>
            <div className="pillar-values">{p.values.map((value, valueIndex) => <span key={value}>{value}<br /><small>{f[3 + index * 3 + valueIndex]}</small></span>)}</div><p>{f[12 + index]}</p>
          </article>
        </div>)}
      </div>
    </section>

    <section className="about-section logic-section">
      <div className="about-section-heading"><div><p className="about-kicker">05 / {f[15]}</p><h2>{f[16]}</h2></div><p>{f[17]}</p></div>
      <div className="logic-stack">
        {logic.map((item, index) => <div key={item.title} className="logic-wrap">
          {index > 0 && <div className="stack-arrow" aria-hidden="true">↓</div>}
          <article className={`logic-card ${item.tone}`}><p className="logic-label">{item.title} · {f[18 + index * 2]}</p><h3>{item.line}</h3><p>{f[19 + index * 2]}</p></article>
        </div>)}
      </div>
    </section>

    <section className="pitch-section pitch-roadmap">
      <div className="pitch-section-head"><div><p className="about-kicker">06 / THE ROAD AHEAD</p><h2>Từ ý tưởng<br /><em>đến tác động.</em></h2></div><p>Lộ trình 24 tháng theo đề án; thời gian, phạm vi và điều kiện triển khai cần được xác thực.</p></div>
      <div className="roadmap-grid"><article><span>01—06 THÁNG</span><h3>Xây nền tảng</h3><p>Chuẩn bị pháp lý, phát triển hệ thống lõi và thử nghiệm danh mục giáo dục ban đầu.</p></article><article><span>07—12 THÁNG</span><h3>Thử nghiệm & kết nối</h3><p>Đề xuất thí điểm với trường học và thử nghiệm mô hình Launchpad theo cột mốc.</p></article><article><span>13—24 THÁNG</span><h3>Mở rộng có trách nhiệm</h3><p>Đánh giá sản phẩm nhiều người chơi, cơ hội quốc tế và các yêu cầu tuân thủ.</p></article></div>
    </section>
    <section className="pitch-section pitch-ask">
      <div><p className="about-kicker">07 / JOIN THE JOURNEY</p><h2>Cùng tạo nên thế hệ<br /><em>trải nghiệm học tập mới.</em></h2><p>Game9K tìm kiếm đối thoại với nhà đầu tư và đối tác giáo dục để cùng kiểm chứng và phát triển tầm nhìn này.</p><p className="pitch-note">Mức huy động, định giá, điều khoản và các chỉ số kinh doanh chưa được công bố.</p></div>
    </section>

    <section className="about-section strategy-section" id="de-an">
      <p className="about-kicker">08 / THE BIGGER PICTURE</p>
      <div className="strategy-heading"><div><h2>Định hướng hệ sinh thái</h2><p>Tài liệu đề án do Game9K cung cấp, trình bày ý tưởng về cổng game giáo dục, loyalty và Launchpad. Đây là định hướng đề xuất, không phải mô tả các tính năng đã triển khai.</p></div><span className="strategy-icon" aria-hidden="true">↗</span></div>
    </section>
    <footer className="about-footer"><span>GAME<span>9K</span> <small>· Chơi, học hỏi và kiến tạo.</small></span><Link href="/">← Trở về trang chủ</Link></footer>
  </main>;
}
