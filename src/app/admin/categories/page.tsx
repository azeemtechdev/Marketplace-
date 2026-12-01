import { Notice } from "@/components/Notice";
import { requireAdmin } from "@/lib/admin";
import { saveCategory } from "../actions";

export default async function AdminCategories({ searchParams }: PageProps<"/admin/categories">) {
  const params = (await searchParams) as Record<string, string>;
  const { supabase } = await requireAdmin("/admin/categories");
  const { data: categories } = await supabase
    .from("categories")
    .select("id, name, slug, description, icon, sort_order, is_active")
    .order("sort_order");

  const fields = (category?: NonNullable<typeof categories>[number]) => (
    <>
      <div className="grid grid-cols-4 gap-2">
        <label className="label col-span-3">
          Name
          <input
            className="input"
            name="name"
            defaultValue={category?.name}
            required
            minLength={2}
            maxLength={60}
          />
        </label>
        <label className="label">
          Icon
          <input className="input" name="icon" defaultValue={category?.icon} maxLength={8} placeholder="🛍️" />
        </label>
      </div>
      <label className="label">
        Short description
        <input className="input" name="description" defaultValue={category?.description} maxLength={200} />
      </label>
      <label className="label">
        Position (lower numbers show first)
        <input
          className="input"
          type="number"
          name="sort_order"
          step={1}
          defaultValue={category?.sort_order ?? ((categories?.at(-1)?.sort_order ?? 0) + 10)}
        />
      </label>
    </>
  );

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Market sections</h1>
      <Notice error={params.error} message={params.message} />

      <details className="card p-4">
        <summary className="cursor-pointer font-semibold text-brand">Add a new section</summary>
        <form action={saveCategory} className="mt-3 space-y-3">
          {fields()}
          <button className="btn">Add section</button>
        </form>
      </details>

      <ul className="space-y-3">
        {categories?.map((category) => (
          <li key={category.id}>
            <details className="card p-4">
              <summary className="cursor-pointer font-medium">
                <span aria-hidden>{category.icon}</span> {category.name}
                {!category.is_active && (
                  <span className="ml-2 rounded-full bg-slate-200 px-2 py-0.5 text-xs text-slate-700">
                    Hidden
                  </span>
                )}
              </summary>
              <form action={saveCategory} className="mt-3 space-y-3">
                <input type="hidden" name="category_id" value={category.id} />
                {fields(category)}
                <label className="flex items-center gap-2 text-sm text-slate-700">
                  <input
                    type="checkbox"
                    name="is_active"
                    defaultChecked={category.is_active}
                    className="h-4 w-4 accent-[var(--color-brand-600)]"
                  />
                  Show this section in the market
                </label>
                <button className="btn">Save</button>
                <p className="text-xs text-slate-500">
                  Link: /market/{category.slug} (stays the same if you rename the section)
                </p>
              </form>
            </details>
          </li>
        ))}
      </ul>
    </div>
  );
}
