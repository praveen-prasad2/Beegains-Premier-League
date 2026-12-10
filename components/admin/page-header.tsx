/** Title row for every admin page: title, one line of help, optional actions on the right. */
export function PageHeader({
  title,
  description,
  actions,
}: {
  title: React.ReactNode;
  description?: React.ReactNode;
  actions?: React.ReactNode;
}) {
  return (
    <header className="mb-6 flex flex-wrap items-end justify-between gap-4 border-b border-white/10 pb-5">
      <div className="min-w-0">
        <h1 className="font-heading text-4xl text-white sm:text-5xl">{title}</h1>
        {description ? <p className="mt-2 max-w-2xl text-mist">{description}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap gap-2">{actions}</div> : null}
    </header>
  );
}
