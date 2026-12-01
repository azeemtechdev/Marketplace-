import type { Metadata } from "next";
import { requireAdmin } from "@/lib/admin";
import { AdminTabs } from "./AdminTabs";

export const metadata: Metadata = { title: "Admin" };

export default async function AdminLayout({ children }: LayoutProps<"/admin">) {
  await requireAdmin();
  return (
    <div className="space-y-5">
      <AdminTabs />
      {children}
    </div>
  );
}
