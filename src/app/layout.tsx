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
      <body
        style={{
          margin: 0,
          padding: 0,
          minHeight: "100vh",
          backgroundColor: "#040b18",
          color: "#f4f8ff",
          fontFamily:
            'Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
        }}
      >
        {children}
      </body>
    </html>
  );
}
