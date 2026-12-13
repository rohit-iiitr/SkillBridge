export function PlaceholderPage({ title, description }: { title: string; description: string }) {
  return (
    <section>
      <h1 className="text-2xl font-bold tracking-tight text-brand-900">{title}</h1>
      <p className="mt-2 text-slate-600">{description}</p>
      <p className="mt-6 inline-block rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600">
        Coming soon
      </p>
    </section>
  );
}
