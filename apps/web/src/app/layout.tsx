import type { Metadata, Viewport } from "next";
import "./globals.css";
import "./storefront.css";
import "./storefront-setup.css";
import { ToastProvider } from "../components/ToastProvider";
import { PwaRegister } from "../components/PwaRegister";
import { OfflineNotice } from "../components/OfflineNotice";

export const metadata: Metadata = {
  title: "BOMI",
  description: "Business Operations and Management Infrastructure",
  applicationName: "BOMI",
  robots: { index: false, follow: false },
  appleWebApp: {
    capable: true,
    title: "BOMI",
    statusBarStyle: "default",
  },
  other: {
    "apple-mobile-web-app-capable": "yes",
  },
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "any" },
      { url: "/brand/bomi/favicon-32.png", type: "image/png", sizes: "32x32" },
      { url: "/brand/bomi/favicon-16.png", type: "image/png", sizes: "16x16" },
    ],
    apple: [{ url: "/brand/bomi/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
};

export const viewport: Viewport = {
  themeColor: "#0e1a24",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <PwaRegister />
        <OfflineNotice />
        <ToastProvider>{children}</ToastProvider>
      </body>
    </html>
  );
}
