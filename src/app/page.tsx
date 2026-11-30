import Link from "next/link";
import { SearchBox } from "@/components/SearchBox";
import { APP_NAME, isSupabaseConfigured } from "@/lib/config";
import { createClient } from "@/lib/supabase/server";

export default async function HomePage() {
  if (!isSupabaseConfigured) return <SetupNeeded />;

  const supabase = await createClient();
  const { data: categories, error } = await supabase
    .from("categories")
    .select("id, name, slug, description, icon")
    .order("sort_order");

  return (
    <div className="space-y-6">
      <section className="rounded-2xl bg-brand px-5 py-8 text-white">
        <h1 className="text-2xl font-bold">Welcome to {APP_NAME}</h1>
        <p className="mt-2 max-w-xl text-sm text-teal-50">
          Walk into the market, pick a section, find a store and chat with the
          seller. Everything happens here.
        </p>
        <Link href="/sell" className="btn-outline mt-4">
          Open your own store
        </Link>
      </section>

      <SearchBox />

      <section>
        <h2 className="mb-3 text-lg font-semibold">Market sections</h2>
        {error ? (
          <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">
            Could not load the market sections. Check that the database
            migrations have been run (see supabase/README.md).
          </p>
        ) : (
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
            {categories?.map((category) => (
              <li key={category.id}>
                <Link
                  href={`/market/${category.slug}`}
                  className="card flex h-full flex-col gap-1 p-4 hover:border-brand"
                >
                  <span className="text-2xl" aria-hidden>
                    {category.icon}
                  </span>
                  <span className="font-semibold">{category.name}</span>
                  <span className="text-xs text-slate-500">{category.description}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function SetupNeeded() {
  return (
    <div className="card mx-auto max-w-xl space-y-3 p-6">
      <h1 className="text-xl font-bold">Almost there: connect the database</h1>
      <p className="text-sm text-slate-600">
        The app is running, but it is not connected to Supabase yet.
      </p>
      <ol className="list-decimal space-y-1 pl-5 text-sm text-slate-700">
        <li>
          Follow <code>supabase/README.md</code> to create the project and run
          the migrations.
        </li>
        <li>
          Copy <code>.env.example</code> to <code>.env.local</code> and fill in
          your project URL and anon key.
        </li>
        <li>
          Stop and restart <code>npm run dev</code>.
        </li>
      </ol>
    </div>
  );
}
