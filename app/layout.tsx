import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "NewsSnap",
  description:
    "Search any topic and get a cleaner AI-powered news briefing with source comparison and key takeaways."
};

export default function RootLayout({
  children
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
