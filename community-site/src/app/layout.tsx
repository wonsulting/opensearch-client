import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Wonsulting Community",
  description:
    "The Wonsulting community — live roles from our hiring network, curated weekly postings, and resources to help active job seekers get hired faster.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full flex flex-col bg-slate-50 text-navy-900">{children}</body>
    </html>
  );
}
