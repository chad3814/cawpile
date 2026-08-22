import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  outputFileTracingIncludes: {
    '/share/reviews/[shareToken]/opengraph-image': ['./src/lib/og/fonts/**'],
    '/b/[bookId]/opengraph-image': ['./src/lib/og/fonts/**'],
  },
  images: {
    loader: 'default',
    unoptimized: true,
    remotePatterns: [
      {
        protocol: 'https',
        hostname: '*.googleusercontent.com',
      },
      {
        protocol: 'http',
        hostname: 'books.google.com',
      },
      {
        protocol: 'https',
        hostname: 'books.google.com',
      },
      {
        protocol: 'https',
        hostname: '*.amazonaws.com',
      },
      {
        protocol: 'https',
        hostname: 'cawpile-avatars.s3.*.amazonaws.com',
      }
    ]
  }
};

export default nextConfig;
