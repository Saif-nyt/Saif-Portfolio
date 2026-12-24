import type { Metadata } from "next";
import { connection } from "next/server";
import { InboxView } from "@/components/admin/InboxView";
import { requireAdminPage } from "@/server/admin-auth";

export const instant = false;

export const metadata: Metadata = {
  title: "Inbox",
};

type InboxSearchParams = Promise<{ open?: string | string[] }>;

export default async function AdminInboxPage({
  searchParams,
}: {
  searchParams: InboxSearchParams;
}) {
  await connection();
  await requireAdminPage();
  const params = await searchParams;
  const rawOpen = Array.isArray(params.open) ? params.open[0] : params.open;
  const initialOpenId =
    rawOpen && /^[a-f0-9]{24}$/i.test(rawOpen) ? rawOpen : undefined;
  return <InboxView archivedOnly={false} initialOpenId={initialOpenId} />;
}
