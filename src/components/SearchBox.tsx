export function SearchBox({
  defaultValue,
  category,
}: {
  defaultValue?: string;
  category?: string; // keep the search inside one market section
}) {
  return (
    <form action="/search" role="search" className="flex gap-2">
      {category && <input type="hidden" name="category" value={category} />}
      <input
        className="input !mt-0"
        type="search"
        name="q"
        defaultValue={defaultValue}
        placeholder="Search products or stores"
        aria-label="Search products or stores"
        maxLength={100}
      />
      <button className="btn shrink-0">Search</button>
    </form>
  );
}
