import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "BOMI",
  description: "Business Operations and Management Infrastructure",
  applicationName: "BOMI",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  themeColor: "#0e1a24",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
