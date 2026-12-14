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
    default: "FlashURL — Smart URL Management",
    template: "%s | FlashURL",
  },
  description:
    "Shorten links, track clicks, and understand your audience with FlashURL.",
  applicationName: "FlashURL",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#edf4fc",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className={inter.className}>
        <div className="app-background" aria-hidden="true">
          <div className="ambient-orb ambient-orb-blue" />
          <div className="ambient-orb ambient-orb-purple" />
          <div className="ambient-orb ambient-orb-pink" />
        </div>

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
