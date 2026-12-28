import type { Metadata } from 'next';
import './globals.css';
export const metadata: Metadata = { title: 'PRICENEST | Workspace', description: 'Product price discovery and comparison workspace' };
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) { return <html lang="en"><body>{children}</body></html>; }
