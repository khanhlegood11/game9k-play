import { readFile } from 'node:fs/promises';
import path from 'node:path';
import Link from 'next/link';
import { LanguageSelector, HomeLabel, VietnameseContentNotice } from '../components/language';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import '../about/about.css';
import './whitepaper.css';

export const metadata = {
  title: 'White Paper – Game9K',
  description: 'Sách trắng dự thảo về tầm nhìn, kiến trúc và lộ trình phát triển Game9K.',
};
const contents = [
  ['tong-quan', '01', 'Tổng quan'], ['van-de', '02', 'Vấn đề & cơ hội'],
  ['he-sinh-thai', '03', 'Hệ sinh thái'], ['kien-truc', '04', 'Kiến trúc đề xuất'],
  ['van-hanh', '05', 'Tuyển chọn & vận hành'], ['kinh-doanh', '06', 'Mô hình kinh doanh'],
  ['lo-trinh', '07', 'Lộ trình'], ['rui-ro', '08', 'Rủi ro & tuân thủ'],
  ['tai-lieu', '09', 'Nguồn & tài liệu gốc'],
];

export default async function WhitePaper() {
  const strategy = await readFile(path.join(process.cwd(), 'data/game9k-strategy.md'), 'utf8');
  return <main className="whitepaper-page">
    <header className="toolbar about-toolbar">
      <Link className="brand" href="/" aria-label="Game9K"><span>▶</span> GAME<span>9K</span></Link>
      <nav className="site-nav" aria-label="Main navigation"><Link href="/"><HomeLabel /></Link><Link href="/about/">About Us</Link><Link href="/whitepaper/" aria-current="page">White Paper</Link></nav>
      <LanguageSelector />
    </header>
    <VietnameseContentNotice />
    <section className="wp-hero">
      <p className="about-kicker"><span /> GAME9K / WHITE PAPER</p>
      <h1>Chơi để học.<br /><em>Kiến tạo tương lai.</em></h1>
      <p>Sách trắng về định hướng xây dựng hệ sinh thái game giáo dục, kết nối người chơi, nhà trường và các nhà sáng tạo.</p>
      <div className="wp-meta"><span><b>TRẠNG THÁI</b> Bản dự thảo</span><span><b>PHIÊN BẢN</b> 1.0</span><span><b>PHẠM VI</b> Chiến lược & sản phẩm</span></div>
      <div className="wp-hero-mark" aria-hidden="true">9K</div>
    </section>
    <div className="wp-notice"><strong>Lưu ý về tài liệu</strong><p>Đây là bản dự thảo dựa trên đề án được cung cấp, không phải bản công bố đầu tư, lời hứa lợi nhuận hay tư vấn pháp lý. Các tính năng, mô hình tài chính và mốc thời gian là đề xuất; dữ liệu và nguồn tham khảo cần được kiểm chứng độc lập.</p></div>
    <div className="wp-layout">
      <aside className="wp-sidebar" aria-label="Mục lục"><p>TRONG TÀI LIỆU NÀY</p><nav>{contents.map(([id, number, label]) => <a key={id} href={`#${id}`}><span>{number}</span>{label}</a>)}</nav><Link className="wp-about-link" href="/about/">Khám phá About Us ↗</Link></aside>
      <article className="wp-content">
        <section id="tong-quan"><p className="wp-eyebrow">01 / EXECUTIVE SUMMARY</p><h2>Một hệ sinh thái nơi chơi và học cùng phát triển.</h2><p>Game9K hướng tới việc kết nối trải nghiệm chơi trên trình duyệt với mục tiêu học tập, cộng đồng và quá trình phát triển game. Tầm nhìn gồm ba cấu phần: danh mục game giáo dục được tuyển chọn, trải nghiệm gắn kết liên game và một mô hình hỗ trợ studio theo phiên bản.</p><div className="wp-callout"><b>Hiện trạng</b><p>Website hiện cung cấp danh mục game nhúng trên trình duyệt. Quy trình kiểm duyệt giáo dục, hệ thống loyalty, tài khoản học tập và Launchpad được trình bày trong sách trắng là định hướng, chưa được xác nhận đã triển khai.</p></div></section>
        <section id="van-de"><p className="wp-eyebrow">02 / THE CHALLENGE</p><h2>Vấn đề & cơ hội</h2><p>Nội dung game phân tán và không đồng đều khiến người học, gia đình và nhà trường khó lựa chọn trải nghiệm phù hợp. Ở phía nhà sáng tạo, việc kiểm chứng giá trị giáo dục và huy động nguồn lực cho từng giai đoạn phát triển cũng là những thách thức đáng quan tâm.</p><div className="wp-three"><div><b>01</b><h3>Chất lượng</h3><p>Cần tiêu chí tuyển chọn rõ ràng cho nội dung và trải nghiệm.</p></div><div><b>02</b><h3>Gắn kết</h3><p>Cần kết nối trải nghiệm mà không tạo áp lực học tập không cần thiết.</p></div><div><b>03</b><h3>Phát triển</h3><p>Cần cơ chế hỗ trợ studio minh bạch theo từng cột mốc.</p></div></div></section>
        <section id="he-sinh-thai"><p className="wp-eyebrow">03 / THE ECOSYSTEM</p><h2>Ba mảnh ghép của Game9K</h2><div className="wp-list"><div><span>01</span><div><h3>Cổng game giáo dục</h3><p>Đề xuất tuyển chọn game web theo mục tiêu học tập, chất lượng trải nghiệm và triết lý 3K.</p></div></div><div><span>02</span><div><h3>Loyalty liên game</h3><p>Đề xuất kết nối tiến trình và phần thưởng giữa các trò chơi, ưu tiên động lực học tập bền vững.</p></div></div><div><span>03</span><div><h3>Game9K Launchpad</h3><p>Đề xuất hỗ trợ studio phát triển từng phiên bản, gắn việc nghiệm thu và nguồn lực với các mốc cụ thể.</p></div></div></div></section>
        <section id="kien-truc"><p className="wp-eyebrow">04 / PRODUCT ARCHITECTURE</p><h2>Kiến trúc đề xuất</h2><p>Đề án định hướng web-first, với các thành phần độc lập kết nối người chơi, trò chơi và dữ liệu học tập. Những thành phần dưới đây cần được thiết kế, kiểm thử và đánh giá trước khi triển khai.</p><div className="wp-architecture"><div><b>01</b><strong>Web & game</strong><span>Trải nghiệm HTML5 trên trình duyệt</span></div><div><b>02</b><strong>Định danh</strong><span>Đăng nhập và quản lý quyền truy cập</span></div><div><b>03</b><strong>Dữ liệu học tập</strong><span>Đề xuất xAPI / LRS cho tiến trình</span></div><div><b>04</b><strong>Loyalty & Launchpad</strong><span>Hệ thống nghiệp vụ được tách biệt</span></div></div></section>
        <section id="van-hanh"><p className="wp-eyebrow">05 / QUALITY & CULTURE</p><h2>Tuyển chọn theo triết lý 3K</h2><p>Khung 3K là nền tảng văn hóa và là hướng đề xuất cho việc thẩm định: phát triển cá nhân, trách nhiệm tập thể và giá trị dài hạn của hệ sinh thái.</p><div className="wp-pillars"><div><strong>K1 · KNOW</strong><span>Knowledge · Kreativity · Kuriosity</span></div><div><strong>K2 · KINSHIP</strong><span>Kindness · Keep Promises · Kaizen</span></div><div><strong>K3 · KREATE</strong><span>Kinetic · Katalyst · Kingdom</span></div></div><p>Quy trình được đề xuất gồm đánh giá thiết kế, kiểm tra kỹ thuật, thẩm định sư phạm và thử nghiệm với người dùng. Đây không phải tuyên bố rằng danh mục hiện tại đã qua các bước này.</p><Link href="/about/#tri-ly" className="wp-text-link">Tìm hiểu triết lý 3K ↗</Link></section>
        <section id="kinh-doanh"><p className="wp-eyebrow">06 / BUSINESS MODEL</p><h2>Mô hình kinh doanh đề xuất</h2><p>Đề án xem xét ba hướng: hợp tác B2B2C với trường học và đối tác giáo dục; trải nghiệm freemium hoặc thuê bao B2C; và dịch vụ dành cho studio. Các giả định về giá, chi phí, chia sẻ doanh thu và tăng trưởng cần được kiểm chứng bằng nghiên cứu và dữ liệu vận hành.</p><div className="wp-callout"><b>Minh bạch về số liệu</b><p>Các con số mô phỏng trong đề án gốc không phải doanh thu, hiệu quả hay cam kết của Game9K. Tài liệu chưa công bố mức huy động, định giá hoặc điều khoản đầu tư.</p></div></section>
        <section id="lo-trinh"><p className="wp-eyebrow">07 / ROADMAP</p><h2>Lộ trình tham khảo</h2><p>Phác thảo 24 tháng trong đề án nhằm định hướng ưu tiên; mốc thời gian và phạm vi có thể thay đổi theo nguồn lực, kết quả thử nghiệm và yêu cầu pháp lý.</p><div className="wp-timeline"><div><span>THÁNG 01–06</span><h3>Xây nền tảng</h3><p>Chuẩn bị pháp lý, thiết kế hệ thống lõi và thử nghiệm danh mục giáo dục.</p></div><div><span>THÁNG 07–12</span><h3>Thử nghiệm & kết nối</h3><p>Đánh giá mô hình thí điểm với trường học và đề xuất Launchpad theo phiên bản.</p></div><div><span>THÁNG 13–24</span><h3>Mở rộng có trách nhiệm</h3><p>Đánh giá cơ hội hợp tác, mở rộng sản phẩm và tuân thủ tại các thị trường phù hợp.</p></div></div></section>
        <section id="rui-ro"><p className="wp-eyebrow">08 / RISKS & RESPONSIBILITY</p><h2>Rủi ro, an toàn & tuân thủ</h2><p>Thực hiện tầm nhìn phụ thuộc vào kiểm định nội dung, quyền sử dụng game, chất lượng tích hợp bên thứ ba, bảo vệ dữ liệu và an toàn trẻ em. Các sản phẩm và cơ chế huy động được đề xuất cần được chuyên gia độc lập thẩm định về pháp lý và bảo mật trước khi triển khai.</p><p>Danh mục nhúng có thể thay đổi theo nhà cung cấp; việc một game xuất hiện trên website không đồng nghĩa nội dung hoặc quảng cáo của game đã được Game9K kiểm duyệt.</p></section>
        <section id="tai-lieu"><p className="wp-eyebrow">09 / REFERENCES</p><h2>Nguồn & tài liệu gốc</h2><p>Bản tóm tắt này dựa trên đề án do người dùng cung cấp. Đề án có chứa nguồn trích dẫn, số liệu và nhận định pháp lý chưa được xác minh trong trang này; một số tham chiếu có thể thiếu hoặc không còn khả dụng. Đọc tài liệu gốc để xem ngữ cảnh và kiểm tra từng nguồn trước khi sử dụng.</p><details className="strategy-details"><summary>Đọc đề án gốc đầy đủ <span aria-hidden="true">＋</span></summary><div className="strategy-content"><ReactMarkdown remarkPlugins={[remarkGfm]}>{strategy}</ReactMarkdown></div></details></section>
      </article>
    </div>
    <footer className="about-footer"><span>GAME<span>9K</span> <small>· White Paper / Bản dự thảo</small></span><Link href="/">← Trở về trang chủ</Link></footer>
  </main>;
}
