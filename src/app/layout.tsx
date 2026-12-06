import type { Metadata } from "next";
import "./globals.css";
import { GlobalLanguageProvider, GlobalLanguageSwitcher } from "@/components/GlobalLanguageProvider";
import GlobalQuickAccess from "@/components/GlobalQuickAccess";

export const metadata: Metadata = {
  title: "BLIN9 — Global Social & Business Ecosystem",
  description: "Connect people, communities, professionals, and businesses through one global social and business ecosystem.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>
        <GlobalLanguageProvider>
          <GlobalLanguageSwitcher />
          {children}
          <GlobalQuickAccess />
        </GlobalLanguageProvider>
      </body>
    </html>
  );
}
