import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Central Financeira",
  description: "Gestão financeira da TedPay, CLTECH e finanças pessoais",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR">
      <body className="antialiased text-[13px]">{children}</body>
    </html>
  );
}
