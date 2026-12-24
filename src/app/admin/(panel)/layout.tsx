import type { ReactNode } from "react";
import { connection } from "next/server";
import { AdminShell } from "@/components/admin/AdminShell";
import { requireAdminPage } from "@/server/admin-auth";

export const instant = false;

export default async function AdminPanelLayout({ children }: { children: ReactNode }) {
  await connection();
  const session = await requireAdminPage();
  return <AdminShell email={session.email}>{children}</AdminShell>;
}
