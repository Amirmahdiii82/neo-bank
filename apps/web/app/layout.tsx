import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import './globals.css';

export const metadata: Metadata = {
  title: 'Neo Bank — Digital Banking & Onboarding Platform',
  description:
    'Modern digital banking onboarding portal powered by NestJS, PostgreSQL, Redis, and S3-backed video KYC.',
};

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
