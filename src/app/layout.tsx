import type { Metadata } from "next";
import "./globals.css";
import { GlobalLanguageProvider, GlobalLanguageSwitcher } from "@/components/GlobalLanguageProvider";

export const metadata: Metadata = {
  title: "BLIN9 — Global Business Ecosystem",
  description: "Connect businesses, professionals, buyers, suppliers, and communities through one global ecosystem.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>
        <GlobalLanguageProvider>
          <GlobalLanguageSwitcher />
          {children}
        </GlobalLanguageProvider>
      </body>
    </html>
  );
}
