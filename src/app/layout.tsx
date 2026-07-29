import type { Metadata } from 'next';
import { Inter, JetBrains_Mono } from 'next/font/google';
import './globals.css';

const inter = Inter({
  subsets: ['latin'],
  variable: '--font-inter',
  display: 'swap',
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  variable: '--font-jetbrains',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'Solar2D Sprite Studio — Texture Packer & Auto Slicer',
  description: 'Auto-slicer sprite sheet & Lua exporter untuk Solar2D/Corona SDK.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id" className={`${inter.variable} ${jetbrainsMono.variable}`}>
      <body className="bg-[#090d16] text-slate-50 font-sans min-h-screen flex flex-col antialiased">
        {children}
      </body>
    </html>
  );
}
