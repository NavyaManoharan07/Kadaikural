import { Card } from "./UI.jsx";

export default function PlaceholderPage({ title, tamilTitle, subtitle, status = "Foundation ready" }) {
  return (
    <Card className="min-h-[420px] p-6 sm:p-8">
      <div className="flex h-full flex-col">
        <div className="mb-10 flex items-center justify-between gap-4">
          <div>
            <p className="text-sm font-semibold text-primary">{tamilTitle}</p>
            <h1 className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">{title}</h1>
          </div>
          <span className="hidden rounded-full bg-green-100 px-3 py-1.5 text-xs font-bold text-green-800 sm:inline-flex">{status}</span>
        </div>
        <div className="my-auto max-w-xl">
          <p className="text-base leading-7 text-slate-600">{subtitle}</p>
        </div>
      </div>
    </Card>
  );
}
