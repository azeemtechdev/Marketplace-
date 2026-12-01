import { cache } from "react";
import Link from "next/link";
import { BottomNav, DesktopNav } from "@/components/SiteChrome";
import { createClient, getUser } from "@/lib/supabase/server";

type Counts = { signedIn: boolean; unreadChats: number; pendingOrders: number };
type Part = "top" | "bottom";

/** The navigation links: "top" is the top bar, "bottom" is the tab bar on phones. */
export function Nav({ part, ...counts }: Counts & { part: Part }) {
  if (part === "bottom") return <BottomNav {...counts} />;
  return (
    <>
      <DesktopNav {...counts} />
      {!counts.signedIn && (
        <Link href="/login" className="btn btn-sm md:hidden">
          Log in
        </Link>
      )}
    </>
  );
}

// One request per page for both bars.
const getCounts = cache(async (): Promise<Counts> => {
  const user = await getUser();
  if (!user) return { signedIn: false, unreadChats: 0, pendingOrders: 0 };
  const supabase = await createClient();
  const { data: badges } = await supabase.rpc("my_badges");
  return {
    signedIn: true,
    unreadChats: Number(badges?.unread_chats ?? 0),
    pendingOrders: Number(badges?.pending_orders ?? 0),
  };
});

/**
 * Navigation with the unread-chat and new-order badges. It loads on its
 * own, after the page has started appearing, so the badges never hold up
 * the content.
 */
export async function NavWithBadges({ part }: { part: Part }) {
  return <Nav part={part} {...(await getCounts())} />;
}
