import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import { AuthProvider } from "@/contexts/auth-context";
import { Toaster } from "sonner";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "FlashURL — Fast, Reliable URL Management",
    template: "%s | FlashURL",
  },
  description:
    "Shorten links, manage expiration rules, and track click & referrer analytics with FlashURL.",
  applicationName: "FlashURL",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#ffffff",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={inter.variable}>
      <body className={inter.className}>
        <AuthProvider>
          {children}
          <Toaster
            position="top-right"
            duration={4000}
            richColors
            closeButton
          />
        </AuthProvider>
      </body>
    </html>
  );
}
