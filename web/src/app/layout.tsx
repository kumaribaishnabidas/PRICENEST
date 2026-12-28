import type { Metadata } from 'next';
import './globals.css';
const siteUrl=process.env.NEXT_PUBLIC_SITE_URL;
export const metadata: Metadata = { title: 'PRICENEST | Product price discovery', description: 'Search products and compare verified retailer price observations.', ...(siteUrl?{metadataBase:new URL(siteUrl),alternates:{canonical:'/'}}:{}), openGraph:{title:'PRICENEST | Product price discovery',description:'Search products and compare verified retailer price observations.',type:'website',siteName:'PRICENEST'}, twitter:{card:'summary_large_image',title:'PRICENEST | Product price discovery',description:'Search products and compare verified retailer price observations.'}, applicationName:'PRICENEST', referrer:'strict-origin-when-cross-origin' };
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) { return <html lang="en"><body>{children}</body></html>; }
