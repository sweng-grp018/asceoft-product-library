import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";

import { TooltipProvider } from "@/components/ui/tooltip";
import { BrowseSearchSessionProvider } from "@/modules/catalog/features/public-search/browse-search-session";
import { themeScript } from "@/components/layout/theme-script";

import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "Lensistry | Product Library",
    template: "%s | Lensistry",
  },
  description:
    "A shared product library for teams in the Philippines. Find products, save photos, and keep product details in one place.",
  applicationName: "Lensistry",
};

export const viewport: Viewport = { viewportFit: "cover" };

export default function RootLayout({
  children,
}: Readonly<{
  children: ReactNode;
}>) {
  return (
    <html lang="en" className="h-full font-sans antialiased" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="flex min-h-svh flex-col bg-background font-sans text-foreground">
        <TooltipProvider>
          <BrowseSearchSessionProvider>{children}</BrowseSearchSessionProvider>
        </TooltipProvider>
      </body>
    </html>
  );
}
