import type { Metadata } from "next";
import {
  Bricolage_Grotesque,
  Gelasio,
  Noto_Sans_Devanagari,
  PT_Sans,
  Red_Hat_Mono,
} from "next/font/google";
import "@/app/globals.css";
import { ThemeProvider } from "@/components/theme-provider";
import { AuthProvider } from "@/components/auth-provider";
import { LiveAssistantProvider } from "@/components/live-assistant-provider";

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
const bricolage = Bricolage_Grotesque({
  subsets: ["latin"],
  weight: ["500", "600", "700", "800"],
  variable: "--font-bricolage",
});
const devanagari = Noto_Sans_Devanagari({
  subsets: ["devanagari"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-devanagari",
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
      className={`dark ${bricolage.variable} ${devanagari.variable} ${gelasio.variable} ${ptSans.variable} ${redHatMono.variable}`}
      suppressHydrationWarning
    >
      <body className="min-h-screen antialiased">
        <ThemeProvider>
          <AuthProvider>
            <LiveAssistantProvider>{children}</LiveAssistantProvider>
          </AuthProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
