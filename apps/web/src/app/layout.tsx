import type { Metadata, Viewport } from "next";
import "./globals.css";
import "./storefront.css";
import "./storefront-setup.css";
import { ToastProvider } from "../components/ToastProvider";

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
      <body>
        <ToastProvider>{children}</ToastProvider>
      </body>
    </html>
  );
}
