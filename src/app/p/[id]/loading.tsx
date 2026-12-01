// Shape of the product page, shown the instant a product is tapped.
export default function Loading() {
  return (
    <div className="flex flex-col gap-6" aria-busy="true" aria-label="Loading product">
      <div className="skeleton h-4 w-56" />
      <div className="grid gap-6 md:grid-cols-2 md:gap-10">
        <div className="skeleton aspect-square w-full !rounded-3xl" />
        <div className="space-y-4">
          <div className="skeleton h-6 w-24" />
          <div className="skeleton h-8 w-4/5" />
          <div className="skeleton h-10 w-1/2" />
          <div className="skeleton h-40 w-full !rounded-2xl" />
          <div className="skeleton h-20 w-full !rounded-2xl" />
        </div>
      </div>
    </div>
  );
}
