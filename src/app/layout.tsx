import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Request Desk — Approvals workspace",
  description: "Draft, submit, and review internal requests in one workspace.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
