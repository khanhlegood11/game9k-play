import './globals.css';
import { LanguageProvider } from './components/language';

export const metadata = {
  title: 'Game9K – Trò chơi miễn phí',
  description: 'Chơi game miễn phí ngay trên trình duyệt cùng Game9K.',
};

export default function RootLayout({ children }) {
  return <html lang="vi"><body><LanguageProvider>{children}</LanguageProvider></body></html>;
}
