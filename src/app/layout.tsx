import type { Metadata } from "next";
import "./globals.css";
import { GlobalLanguageProvider, GlobalLanguageSwitcher } from "@/components/GlobalLanguageProvider";
import GlobalQuickAccess from "@/components/GlobalQuickAccess";

export const metadata: Metadata = {
  title: "BLIN9 — Social Media",
  description: "Share stories, photos, and videos. Discover creators and connect with people.",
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
