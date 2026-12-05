import './globals.css';

export const metadata = {
  title: 'PlayCombo – Trò chơi miễn phí',
  description: 'Chơi game miễn phí ngay trên trình duyệt cùng PlayCombo.',
};

export default function RootLayout({ children }) {
  return <html lang="vi"><body>{children}</body></html>;
}
