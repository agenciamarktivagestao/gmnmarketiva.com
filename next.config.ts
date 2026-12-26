import type { NextConfig } from "next";

const config: NextConfig = {
  reactStrictMode: true,
  // Cabeçalhos básicos: impede que o painel seja aberto dentro de outro site (clickjacking) e limita recursos do navegador.
  // Sem CSP por enquanto: uma política estrita pode quebrar as telas sem teste do navegador.
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        ],
      },
    ];
  },
};

export default config;
