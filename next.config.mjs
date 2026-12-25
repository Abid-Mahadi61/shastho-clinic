// The browser may load nothing from another origin. If AI output ever carried an image or link
// past the sanitizer, it still couldn't send data out (docs/PLAN.md, Security). Inline styles and
// Next's inline scripts need 'unsafe-inline'; React needs eval in development only.
const isDev = process.env.NODE_ENV === "development";
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self'",
  "font-src 'self'",
  `connect-src 'self'${isDev ? " ws:" : ""}`,
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

/** @type {import('next').NextConfig} */
const nextConfig = {
  // Access checks must run before any byte is streamed so forbidden() returns a real 403.
  // Cache Components sends a static shell first (status 200), so it stays off.
  cacheComponents: false,
  poweredByHeader: false,
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "Content-Security-Policy", value: csp },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "same-origin" },
        ],
      },
    ];
  },
  experimental: {
    authInterrupts: true,
  },
};

export default nextConfig;
