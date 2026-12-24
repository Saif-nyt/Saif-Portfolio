import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./admin.css";

export const instant = false;

export const metadata: Metadata = {
  title: {
    default: "Admin — Portfolio",
    template: "%s · Portfolio Admin",
  },
  description: "Private administration console for portfolio submissions.",
  robots: { index: false, follow: false, nocache: true },
  referrer: "no-referrer",
};

export default function AdminRootLayout({ children }: { children: ReactNode }) {
  return <div className="admin-root">{children}</div>;
}
