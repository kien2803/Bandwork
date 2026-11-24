export default function NotebookLoading() {
  return (
    <div className="mx-auto w-full max-w-[1100px] px-4 pb-10 pt-6 md:px-6 md:pt-8">
      <div className="h-8 w-56 animate-pulse rounded-lg bg-panel" />
      <div className="mt-2 h-4 w-96 max-w-full animate-pulse rounded-lg bg-panel" />
      <div className="mt-6 grid grid-cols-2 gap-3 md:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="h-20 animate-pulse rounded-[18px] bg-panel" />
        ))}
      </div>
      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-5">
        <div className="h-64 animate-pulse rounded-xl bg-panel lg:col-span-2" />
        <div className="h-64 animate-pulse rounded-xl bg-panel lg:col-span-3" />
      </div>
    </div>
  );
}
