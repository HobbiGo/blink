
import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "BLINK — Global Business Ecosystem",
  description:
    "Connect businesses, professionals, buyers, suppliers, and communities through one global ecosystem.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
