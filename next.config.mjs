/** @type {import('next').NextConfig} */
const nextConfig = {
  // Access checks must run before any byte is streamed so forbidden() returns a real 403.
  // Cache Components sends a static shell first (status 200), so it stays off.
  cacheComponents: false,
  poweredByHeader: false,
  experimental: {
    authInterrupts: true,
  },
};

export default nextConfig;
