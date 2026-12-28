import Link from 'next/link';
export default function NotFound(){return <main className="not-found"><p className="eyebrow">404 · PAGE NOT FOUND</p><h1>This page is not available.</h1><p className="lede">The address may be incorrect or the page may have moved.</p><Link href="/" className="primary">Return to the application</Link></main>;}
