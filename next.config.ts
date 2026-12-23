import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Hide the floating Next.js Dev Tools badge so it does not sit on top of charts.
  devIndicators: false,
  // Let the Google sign-in popup talk back to the login page after Allow.
  async headers() {
    return [
      {
        source: "/login.html",
        headers: [{ key: "Cross-Origin-Opener-Policy", value: "same-origin-allow-popups" }]
      },
      {
        source: "/signup",
        headers: [{ key: "Cross-Origin-Opener-Policy", value: "same-origin-allow-popups" }]
      },
      {
        source: "/auth/:path*",
        headers: [{ key: "Cross-Origin-Opener-Policy", value: "same-origin-allow-popups" }]
      }
    ];
  },
  async rewrites() {
    return {
      beforeFiles: [
        // Proxy Firebase Auth helpers onto this origin so Google Allow can finish.
        {
          source: "/__/auth/:path*",
          destination: "https://dimad-b463c.firebaseapp.com/__/auth/:path*"
        },
        { source: "/signup", destination: "/login.html" },
        { source: "/dashboard", destination: "/dashboard/index.html" },
        { source: "/dashboard/", destination: "/dashboard/index.html" },
        { source: "/blog", destination: "/landing/blog/index.html" },
        { source: "/blog/", destination: "/landing/blog/index.html" },
        { source: "/blog/:slug", destination: "/landing/blog/post.html" }
      ],
      afterFiles: [
        { source: "/", destination: "/index.html" }
      ]
    };
  }
};

export default nextConfig;
