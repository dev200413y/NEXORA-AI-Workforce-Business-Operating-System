import type { Metadata } from "next";
import { Gelasio, PT_Sans, Red_Hat_Mono } from "next/font/google";
import "@/app/globals.css";
import { ThemeProvider } from "@/components/theme-provider";
import { AuthProvider } from "@/components/auth-provider";

const gelasio = Gelasio({
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  variable: "--font-gelasio",
});
const ptSans = PT_Sans({
  subsets: ["latin"],
  weight: ["400", "700"],
  variable: "--font-pt-sans",
});
const redHatMono = Red_Hat_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-red-hat-mono",
});

export const metadata: Metadata = {
  title: "NEXORA — Say it once, watch it get done",
  description: "Multilingual voice-first AI Execution Studio powered by Sarvam AI.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      className={`dark ${gelasio.variable} ${ptSans.variable} ${redHatMono.variable}`}
      suppressHydrationWarning
    >
      <body className="min-h-screen antialiased">
        <ThemeProvider>
          <AuthProvider>{children}</AuthProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
