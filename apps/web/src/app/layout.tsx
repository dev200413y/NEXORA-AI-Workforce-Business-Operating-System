import type { Metadata } from "next";
import "@/app/globals.css";
import { ThemeProvider } from "@/components/theme-provider";
import { AuthProvider } from "@/components/auth-provider";
import { LiveAssistantProvider } from "@/components/live-assistant-provider";

export const metadata: Metadata = {
  title: "NEXORA — Say it once, watch it get done",
  description: "Multilingual voice-first AI Execution Studio powered by Sarvam AI.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="dark" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        {/* eslint-disable-next-line @next/next/no-page-custom-font */}
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:wght@500;600;700;800&family=Gelasio:wght@500;600;700&family=Noto+Sans+Devanagari:wght@400;500;600;700&family=PT+Sans:wght@400;700&family=Red+Hat+Mono:wght@400;500;600&display=swap"
        />
      </head>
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
