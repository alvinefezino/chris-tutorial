import type { Metadata, Viewport } from "next";
import "@fontsource-variable/montserrat";
import { ThemeProvider } from "next-themes";
import { CookieManager } from "@/components/cookie-manager";
import { ToastProvider } from "@/components/ui/toast";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Chris Tutorial", template: "%s | Chris Tutorial" },
  description: "Tutorial registration, schedules, attendance, exams and results for FUTES Iyin-Ekiti students.",
  icons: {
    icon: "/chris-tutorial-logo.png",
    apple: "/chris-tutorial-logo.png",
  },
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className="font-sans antialiased">
        <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
          <ToastProvider>
            {children}
            <CookieManager />
          </ToastProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
