// Shown while a page is loading, so the screen never looks frozen.
export default function Loading() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading">
      <div className="skeleton h-8 w-48" />
      <div className="skeleton h-28 w-full !rounded-2xl" />
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {Array.from({ length: 8 }, (_, index) => (
          <li key={index} className="space-y-2">
            <div className="skeleton aspect-square w-full !rounded-2xl" />
            <div className="skeleton h-4 w-4/5" />
            <div className="skeleton h-5 w-1/2" />
          </li>
        ))}
      </ul>
    </div>
  );
}
