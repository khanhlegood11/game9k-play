import { readFile } from 'node:fs/promises';
import path from 'node:path';
import Link from 'next/link';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import './about.css';

export const metadata = {
  title: 'About Us – Game9K',
  description: 'Tìm hiểu triết lý văn hóa và định hướng phát triển của Game9K.',
};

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

export default async function AboutPage() {
  const strategy = await readFile(path.join(process.cwd(), 'data/game9k-strategy.md'), 'utf8');
  return <main className="about-page">
    <header className="toolbar about-toolbar">
      <Link className="brand" href="/" aria-label="Game9K"><span>▶</span> GAME<span>9K</span></Link>
      <nav className="site-nav" aria-label="Main navigation"><Link href="/">Trang chủ</Link><Link href="/about/" aria-current="page">About Us</Link></nav>
    </header>

    <section className="about-hero">
      <p className="about-kicker"><span /> ABOUT GAME9K</p>
      <h1>Chơi để khám phá.<br /><em>Cùng nhau kiến tạo.</em></h1>
      <p>Game9K hướng đến một hệ sinh thái nơi trò chơi, học hỏi và sự sáng tạo kết nối con người với những khả năng mới.</p>
      <a className="about-hero-link" href="#tri-ly">Khám phá triết lý của chúng tôi <span aria-hidden="true">↘</span></a>
      <div className="about-orbit" aria-hidden="true"><span>9K</span></div>
    </section>

    <section className="about-section" id="tri-ly">
      <div className="about-section-heading"><div><p className="about-kicker">01 / OUR FOUNDATION</p><h2>Sơ đồ triết lý văn hóa GAME9K</h2></div><p>Ba tầng giá trị. Một hành trình từ con người đến tương lai.</p></div>
      <div className="philosophy-stack">
        {pillars.map((p, index) => <div key={p.title} className="pillar-wrap">
          {index > 0 && <div className="stack-arrow" aria-hidden="true">↓</div>}
          <article className={`pillar ${p.tone}`}><div className="pillar-top"><span className="pillar-number">{p.number} / 03</span><h3>{p.title}</h3><span className="pillar-spark" aria-hidden="true">✳</span></div>
            <div className="pillar-values">{p.values.map(value => <span key={value}>{value}</span>)}</div><p>{p.caption}</p>
          </article>
        </div>)}
      </div>
    </section>

    <section className="about-section logic-section">
      <div className="about-section-heading"><div><p className="about-kicker">02 / HOW WE CONNECT</p><h2>Logic kết nối của bộ 9K</h2></div><p>Từ tư duy đến hành động, và từ hành động tạo nên tác động.</p></div>
      <div className="logic-stack">
        {logic.map((item, index) => <div key={item.title} className="logic-wrap">
          {index > 0 && <div className="stack-arrow" aria-hidden="true">↓</div>}
          <article className={`logic-card ${item.tone}`}><p className="logic-label">{item.title}</p><h3>{item.line}</h3><p>{item.caption}</p></article>
        </div>)}
      </div>
    </section>

    <section className="about-section strategy-section">
      <p className="about-kicker">03 / THE BIGGER PICTURE</p>
      <div className="strategy-heading"><div><h2>Định hướng hệ sinh thái</h2><p>Tài liệu đề án do Game9K cung cấp, trình bày ý tưởng về cổng game giáo dục, loyalty và Launchpad. Đây là định hướng đề xuất, không phải mô tả các tính năng đã triển khai.</p></div><span className="strategy-icon" aria-hidden="true">↗</span></div>
      <details className="strategy-details"><summary>Đọc toàn bộ đề án <span aria-hidden="true">＋</span></summary><div className="strategy-content"><ReactMarkdown remarkPlugins={[remarkGfm]}>{strategy}</ReactMarkdown></div></details>
    </section>
    <footer className="about-footer"><span>GAME<span>9K</span> <small>· Chơi, học hỏi và kiến tạo.</small></span><Link href="/">← Trở về trang chủ</Link></footer>
  </main>;
}
