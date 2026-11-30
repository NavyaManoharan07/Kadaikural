import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Badge, Button, Card } from "../../components/ui/UI.jsx";
import { getTransactionSummary, listTransactions } from "../customers/customerApi.js";

const summaryCards = [
  { label: "Total outstanding", tamil: "Outstanding across customer accounts", key: "total_outstanding_amount", format: "currency", icon: "\u20b9", tone: "text-amber-900", iconTone: "bg-amber-100" },
  { label: "Customers with balance", tamil: "Accounts with an outstanding balance", key: "customers_with_outstanding_balances", format: "number", icon: "\u2193", tone: "text-primary", iconTone: "bg-green-100" },
  { label: "Total customers", tamil: "Customers in your directory", key: "total_customers", format: "number", icon: "\u25c9", tone: "text-primary", iconTone: "bg-slate-100" },
  { label: "Settled accounts", tamil: "Accounts with no remaining balance", key: "settled_accounts", format: "number", icon: "\u25a4", tone: "text-primary", iconTone: "bg-green-100" },
];

const quickLinks = [
  { to: "/voice-assistant", label: "Voice Assistant", tamil: "குரல் உதவி", icon: "◉", tone: "bg-green-100 text-primary" },
  { to: "/customers", label: "Customers", tamil: "வாடிக்கையாளர்கள்", icon: "◎", tone: "bg-slate-100 text-slate-700" },
  { to: "/credit-ledger", label: "Credit Ledger", tamil: "கடன் பதிவேடு", icon: "▤", tone: "bg-amber-100 text-amber-900" },
  { to: "/settings", label: "Settings", tamil: "அமைப்புகள்", icon: "⚙", tone: "bg-slate-100 text-slate-700" },
];

export default function DashboardPage() {
  const [summary, setSummary] = useState(null);
  const [summaryState, setSummaryState] = useState("loading");
  const [summaryError, setSummaryError] = useState("");
  const [transactions, setTransactions] = useState([]);
  const [transactionsState, setTransactionsState] = useState("loading");
  const [transactionsError, setTransactionsError] = useState("");
  const [retryToken, setRetryToken] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setSummaryState("loading");
    setTransactionsState("loading");
    setSummaryError("");
    setTransactionsError("");
    getTransactionSummary({ signal: controller.signal })
      .then((data) => {
        setSummary(data);
        setSummaryState("ready");
      })
      .catch((error) => {
        if (error.name === "AbortError") return;
        setSummary(null);
        setSummaryError(error.message || "Dashboard summary could not be loaded.");
        setSummaryState("error");
      });
    listTransactions({ signal: controller.signal })
      .then((records) => {
        setTransactions(records.slice(0, 5));
        setTransactionsState("ready");
      })
      .catch((error) => {
        if (error.name === "AbortError") return;
        setTransactions([]);
        setTransactionsError(error.message || "Recent transactions could not be loaded.");
        setTransactionsState("error");
      });
    return () => controller.abort();
  }, [retryToken]);

  const formatCurrency = (amount) => {
    const raw = String(amount ?? "").trim();
    const negative = raw.startsWith("-");
    const value = negative ? raw.slice(1) : raw;
    const [whole = "0", fraction = ""] = value.split(".");
    if (!/^\d+$/.test(whole) || (fraction && !/^\d+$/.test(fraction))) return "Unavailable";
    const groupedWhole = BigInt(whole || "0").toLocaleString("en-IN");
    const decimals = fraction.slice(0, 2).replace(/0+$/, "");
    return (negative ? "\u2212" : "") + "\u20b9" + groupedWhole + (decimals ? "." + decimals.padEnd(2, "0") : "");
  };

  const formatTransactionDate = (value) => {
    if (!value) return "Date unavailable";
    const date = new Date(value);
    if (!Number.isFinite(date.getTime())) return "Date unavailable";
    return new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short" }).format(date);
  };

  const renderSummaryValue = (card) => {
    if (summaryState !== "ready" || !summary || summary[card.key] === undefined || summary[card.key] === null) return "\u2014";
    return card.format === "currency"
      ? formatCurrency(summary[card.key])
      : Number(summary[card.key]).toLocaleString("en-IN");
  };

  return (
    <div className="flex flex-col gap-6">
      <section className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm font-semibold text-primary">வணக்கம் • Welcome</p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight text-ink sm:text-4xl">Your shop overview</h1>
        </div>
        <div className="flex flex-wrap items-center gap-2"><Badge>{summaryState === "loading" || transactionsState === "loading" ? "Refreshing dashboard" : summaryState === "error" || transactionsState === "error" ? "Some data unavailable" : "Live data"}</Badge><p className="max-w-md text-sm leading-6 text-muted">A clear view of customer accounts and recorded transactions.</p></div>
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
        {summaryState === "error" && <p className="col-span-full text-sm text-red-800" role="alert">{summaryError}<Button variant="ghost" className="ml-2" onClick={() => setRetryToken((value) => value + 1)}>Retry</Button></p>}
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
            <p className={"mt-5 text-3xl font-bold tabular-nums " + item.tone} aria-label={item.label + ": " + (summaryState === "error" ? "unavailable" : summaryState === "loading" ? "loading" : renderSummaryValue(item))}>{renderSummaryValue(item)}</p>
            <p className="mt-1 text-xs font-semibold text-muted">{summaryState === "loading" ? "Loading..." : summaryState === "error" ? "Unavailable" : "From recorded account data"}</p>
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
          <Badge tone={transactionsState === "error" ? "neutral" : "success"}>{transactionsState === "loading" ? "Loading" : transactionsState === "error" ? "Unavailable" : "Latest activity"}</Badge>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] table-fixed text-left">
            <caption className="sr-only">Recent shop transactions</caption>
            <thead className="bg-cream text-xs font-bold uppercase tracking-[0.08em] text-muted">
              <tr>
                <th scope="col" className="px-5 py-3">Customer</th>
                <th scope="col" className="px-5 py-3">Date</th>
                <th scope="col" className="px-5 py-3">Type</th>
                <th scope="col" className="px-5 py-3">Amount</th>
                <th scope="col" className="px-5 py-3">Notes</th>
              </tr>
            </thead>
            <tbody>
              {transactionsState === "loading" ? (
                <tr><td colSpan={5} className="px-5 py-12 text-center text-sm text-muted" role="status">Loading recent transactions...</td></tr>
              ) : transactionsState === "error" ? (
                <tr><td colSpan={5} className="px-5 py-10 text-center">
                  <p className="text-sm text-red-800" role="alert">{transactionsError}</p>
                  <Button variant="ghost" className="mt-3" onClick={() => setRetryToken((value) => value + 1)}>Retry</Button>
                </td></tr>
              ) : transactions.length === 0 ? (
                <tr><td colSpan={5} className="px-5 py-12 text-center">
                  <p className="text-sm font-semibold text-ink">No transactions available yet</p>
                  <p className="mt-2 text-xs leading-5 text-muted">Recent credit and payment activity will appear here when it is recorded.</p>
                </td></tr>
              ) : transactions.map((transaction) => {
                const isPayment = transaction.type === "payment";
                return (
                  <tr key={transaction.id} className="border-t border-line">
                    <td className="max-w-40 break-words px-5 py-4 text-sm font-semibold text-ink">{transaction.customer_name || "Customer unavailable"}</td>
                    <td className="whitespace-nowrap px-5 py-4 text-sm text-muted">{formatTransactionDate(transaction.created_at)}</td>
                    <td className="px-5 py-4"><Badge tone={isPayment ? "success" : "credit"}>{isPayment ? "Payment" : "Credit"}</Badge></td>
                    <td className={"whitespace-nowrap px-5 py-4 text-sm font-bold tabular-nums " + (isPayment ? "text-primary" : "text-amber-900")}>{isPayment ? "\u2212" : "+"}{formatCurrency(transaction.amount)}</td>
                    <td className="max-w-56 break-words px-5 py-4 text-sm text-muted">{transaction.notes || "\u2014"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
