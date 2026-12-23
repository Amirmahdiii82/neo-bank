import type { Metadata } from 'next';
import { Vazirmatn } from 'next/font/google';
import type { ReactNode } from 'react';
import './globals.css';

const vazirmatn = Vazirmatn({
  subsets: ['arabic', 'latin'],
  weight: ['400', '500', '600', '700', '800'],
  variable: '--font-vazirmatn',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'نئوبانک — افتتاح حساب دیجیتال',
  description: 'پرتال افتتاح حساب و احراز هویت آنلاین نئوبانک',
};

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="fa" dir="rtl" className={vazirmatn.variable}>
      <body>{children}</body>
    </html>
  );
}
