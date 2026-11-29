import { Link } from "react-router-dom";
import { Badge, Card } from "../../components/ui/UI.jsx";

const summaryCards = [
  { label: "Outstanding credit", tamil: "மீதமுள்ள கடன்", value: "—", icon: "₹", tone: "text-amber-900", iconTone: "bg-amber-100" },
  { label: "Today's collections", tamil: "இன்றைய வரவு", value: "—", icon: "↓", tone: "text-primary", iconTone: "bg-green-100" },
  { label: "Total customers", tamil: "மொத்த வாடிக்கையாளர்கள்", value: "—", icon: "◎", tone: "text-primary", iconTone: "bg-slate-100" },
  { label: "Transactions", tamil: "பரிவர்த்தனைகள்", value: "—", icon: "▤", tone: "text-primary", iconTone: "bg-green-100" },
];

const quickLinks = [
  { to: "/voice-assistant", label: "Voice Assistant", tamil: "குரல் உதவி", icon: "◉", tone: "bg-green-100 text-primary" },
  { to: "/customers", label: "Customers", tamil: "வாடிக்கையாளர்கள்", icon: "◎", tone: "bg-slate-100 text-slate-700" },
  { to: "/credit-ledger", label: "Credit Ledger", tamil: "கடன் பதிவேடு", icon: "▤", tone: "bg-amber-100 text-amber-900" },
  { to: "/settings", label: "Settings", tamil: "அமைப்புகள்", icon: "⚙", tone: "bg-slate-100 text-slate-700" },
];

export default function DashboardPage() {
  return (
    <div className="flex flex-col gap-6">
      <section className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm font-semibold text-primary">வணக்கம் • Welcome</p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight text-ink sm:text-4xl">Your shop overview</h1>
        </div>
        <p className="max-w-md text-sm leading-6 text-muted">A clear view of your shop. Live figures will appear when data is available.</p>
      </section>

      <section
        aria-labelledby="voice-assistant-heading"
        className="relative overflow-hidden rounded-2xl bg-primary p-5 text-white shadow-lift sm:p-7 lg:p-8"
      >
        <div aria-hidden="true" className="absolute -right-16 -top-20 h-64 w-64 rounded-full bg-secondary/10" />
        <div aria-hidden="true" className="absolute -bottom-24 left-1/3 h-48 w-48 rounded-full bg-white/5" />
        <div className="relative flex flex-col items-start gap-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="max-w-2xl">
            <Badge tone="success" className="mb-4 bg-white/15 text-green-50">
              Voice workspace
            </Badge>
            <h2 id="voice-assistant-heading" className="text-2xl font-bold tracking-tight sm:text-3xl">
              Your shop, in your voice
            </h2>
            <p className="mt-2 text-base leading-7 text-green-50/90">
              Open the voice workspace to continue from the dashboard.
            </p>
          </div>
          <Link
            to="/voice-assistant"
            className="flex w-full min-h-14 items-center justify-center gap-3 rounded-xl bg-secondary px-5 py-3 text-base font-bold text-primary-dark shadow-lift transition-colors hover:bg-green-400 sm:w-auto"
          >
            <span aria-hidden="true" className="text-xl">◉</span>
            <span>Open Voice Assistant</span>
          </Link>
        </div>
      </section>

      <section aria-label="Shop summary" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {summaryCards.map((item) => (
          <Card key={item.label} className="p-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.12em] text-muted">{item.label}</p>
                <p className="mt-1 text-xs leading-5 text-muted">{item.tamil}</p>
              </div>
              <span aria-hidden="true" className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-lg font-bold ${item.iconTone} ${item.tone}`}>
                {item.icon}
              </span>
            </div>
            <p className={`mt-5 text-3xl font-bold tabular-nums ${item.tone}`} aria-label={`${item.label}: awaiting live data`}>
              {item.value}
            </p>
            <p className="mt-1 text-xs font-semibold text-muted">Awaiting live data</p>
          </Card>
        ))}
      </section>

      <section aria-labelledby="quick-links-heading">
        <div className="mb-3 flex items-center justify-between gap-3">
          <h2 id="quick-links-heading" className="text-lg font-bold text-ink">Quick actions</h2>
          <span className="text-xs font-semibold text-muted">செயல்கள் • Actions</span>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {quickLinks.map((item) => (
            <Link
              key={item.to}
              to={item.to}
              className="flex min-h-20 items-center gap-3 rounded-2xl border border-line bg-white p-4 shadow-card transition-colors hover:border-primary/30 hover:bg-green-50/40"
            >
              <span aria-hidden="true" className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-lg font-bold ${item.tone}`}>
                {item.icon}
              </span>
              <span className="min-w-0">
                <span className="block text-sm font-bold text-ink">{item.label}</span>
                <span className="mt-1 block text-xs leading-5 text-muted">{item.tamil}</span>
              </span>
            </Link>
          ))}
        </div>
      </section>

      <Card as="section" className="overflow-hidden" aria-labelledby="recent-transactions-heading">
        <div className="flex flex-col gap-2 border-b border-line px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 id="recent-transactions-heading" className="text-lg font-bold text-ink">Recent transactions</h2>
            <p className="mt-1 text-xs text-muted">சமீபத்திய பரிவர்த்தனைகள் • Latest activity</p>
          </div>
          <Badge tone="neutral">Awaiting API</Badge>
        </div>
        <div className="overflow-hidden">
          <table className="w-full table-fixed text-left">
            <caption className="sr-only">Recent shop transactions</caption>
            <thead className="bg-cream text-xs font-bold uppercase tracking-[0.08em] text-muted">
              <tr>
                <th scope="col" className="px-5 py-3">Customer</th>
                <th scope="col" className="px-5 py-3">Item / detail</th>
                <th scope="col" className="px-5 py-3">Type</th>
                <th scope="col" className="px-5 py-3">Amount</th>
                <th scope="col" className="px-5 py-3">Status</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td colSpan={5} className="px-5 py-12 text-center">
                  <p className="text-sm font-semibold text-ink">No transactions available yet</p>
                  <p className="mt-2 text-xs leading-5 text-muted">Transaction data will appear here when the dashboard API is connected.</p>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
