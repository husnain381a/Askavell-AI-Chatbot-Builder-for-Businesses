import type { NextConfig } from "next";

const privateRoutes = ["app", "admin", "sign-in", "register", "invite", "forgot-password", "reset-password"];

const config: NextConfig = {
  poweredByHeader: false,
  devIndicators: false,
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=()",
          },
        ],
      },
      {
        source: "/((?!widget/).*)",
        headers: [{ key: "X-Frame-Options", value: "DENY" }],
      },
      ...privateRoutes.map((route) => ({
        source: `/${route}/:path*`,
        headers: [{ key: "X-Robots-Tag", value: "noindex" }],
      })),
    ];
  },
};
export default config;
