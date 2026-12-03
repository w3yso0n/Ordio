import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // La Caja web vive en public/caja (scripts/build-caja.mjs). Sus archivos se sirven tal cual;
  // cualquier otra ruta de /caja (ej. /caja/sale) abre su index.html, porque es una SPA.
  async rewrites() {
    return [
      { source: "/caja", destination: "/caja/index.html" },
      { source: "/caja/:path*", destination: "/caja/index.html" },
    ];
  },
  async headers() {
    return [
      { source: "/caja/sw.js", headers: [{ key: "Cache-Control", value: "no-cache" }] },
      { source: "/caja/index.html", headers: [{ key: "Cache-Control", value: "no-cache" }] },
      {
        source: "/caja/_expo/static/:path*",
        headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }],
      },
    ];
  },
};

export default nextConfig;
