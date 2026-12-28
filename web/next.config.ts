import type { NextConfig } from 'next';
const isProduction = process.env.NODE_ENV === 'production';
const apiOrigin = process.env.NEXT_PUBLIC_API_BASE_URL ? new URL(process.env.NEXT_PUBLIC_API_BASE_URL).origin : "'self'";
const scriptSources = `'self' 'unsafe-inline'${isProduction ? '' : " 'unsafe-eval'"}`;
const connectSources = ["'self'", apiOrigin, ...(!isProduction ? ['http://localhost:*', 'ws://localhost:*'] : [])].join(' ');
const policy = ["default-src 'self'", "base-uri 'self'", "object-src 'none'", "frame-ancestors 'none'", "form-action 'self'", `script-src ${scriptSources}`, "style-src 'self' 'unsafe-inline'", "img-src 'self' data: blob:", "font-src 'self' data:", `connect-src ${connectSources}`].join('; ');
const nextConfig: NextConfig = {
  poweredByHeader: false,
  async headers() {
    const security = [
      { key: 'Content-Security-Policy', value: policy },
      { key: 'X-Content-Type-Options', value: 'nosniff' },
      { key: 'X-Frame-Options', value: 'DENY' },
      { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
      { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
      { key: 'Cross-Origin-Resource-Policy', value: 'same-origin' },
      ...(isProduction ? [{ key: 'Strict-Transport-Security', value: 'max-age=31536000; includeSubDomains' }] : []),
    ];
    return [{ source: '/:path*', headers: security }];
  },
};
export default nextConfig;
