import type { Metadata, Viewport } from "next";
import { Inter, JetBrains_Mono, Montserrat } from "next/font/google";
import "./globals.css";

const montserrat = Montserrat({ subsets: ["latin", "latin-ext"], weight: ["600", "700"], variable: "--f-titulo" });
const inter = Inter({ subsets: ["latin", "latin-ext"], weight: ["400", "500", "600"], variable: "--f-texto" });
const mono = JetBrains_Mono({ subsets: ["latin"], weight: ["500"], variable: "--f-mono" });

export const metadata: Metadata = {
  title: "Blackout · Acompanhe em Central IA Solutions",
  description:
    "Painel ao vivo com as notícias do mundo sobre a queda de WhatsApp, Instagram e Facebook em 14/12/2026: países, horários e fontes.",
  icons: { icon: "/marca/04_centralia_icone.svg" },
};

export const viewport: Viewport = { themeColor: "#071324" };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="pt-BR" className={`${montserrat.variable} ${inter.variable} ${mono.variable}`}>
      <body>{children}</body>
    </html>
  );
}
