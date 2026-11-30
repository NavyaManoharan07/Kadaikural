import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { useSearchParams } from "react-router-dom";
import { Badge, Button, Card } from "../../components/ui/UI.jsx";
import {
  buildTransactionsCsv,
  canExportTransactions,
  filterTransactions,
  summarizeTransactions,
} from "./ledgerData.js";
import { getTransactionSummary, listTransactions } from "../customers/customerApi.js";

const previewTransactions = [
  { id: "SAMPLE-001", date: "2026-10-24T11:42:00", customerId: "sample-ravi", customerName: "Ravi Kumar", type: "Credit", amount: 2000, notes: "Sample provisions purchase", status: "Sample" },
  { id: "SAMPLE-002", date: "2026-10-20T18:15:00", customerId: "sample-ravi", customerName: "Ravi Kumar", type: "Payment", amount: 1000, notes: "Sample cash payment", status: "Sample" },
  { id: "SAMPLE-003", date: "2026-10-15T20:30:00", customerId: "sample-ravi", customerName: "Ravi Kumar", type: "Credit", amount: 2000, notes: "Sample grocery purchase", status: "Sample" },
  { id: "SAMPLE-004", date: "2026-10-10T10:15:00", customerId: "sample-priya", customerName: "Priya Sundaram", type: "Payment", amount: 500, notes: "Sample partial payment", status: "Sample" },
  { id: "SAMPLE-005", date: "2026-10-08T14:20:00", customerId: "sample-priya", customerName: "Priya Sundaram", type: "Credit", amount: 850, notes: "Sample household goods", status: "Sample" },
];

const emptyFilters = {
  search: "",
  type: "all",
  customer: "all",
  startDate: "",
  endDate: "",
};

function formatCurrency(amount) {
  const raw = String(amount ?? "0").trim();
  const negative = raw.startsWith("-");
  const value = negative ? raw.slice(1) : raw;
  const [whole = "0", fraction = ""] = value.split(".");
  if (!/^\d+$/.test(whole) || (fraction && !/^\d+$/.test(fraction))) {
    return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 }).format(Number(amount) || 0);
  }
  const groupedWhole = BigInt(whole || "0").toLocaleString("en-IN");
  const trimmedFraction = fraction.slice(0, 2).replace(/0+$/, "");
  return `${negative ? "−" : ""}₹${groupedWhole}${trimmedFraction ? `.${trimmedFraction.padEnd(2, "0")}` : ""}`;
}

function signedAmount(transaction) {
  if (!/^\d+(?:\.\d{1,2})?$/.test(String(transaction.amount))) return "—";
  const sign = String(transaction.type).toLowerCase() === "payment" ? "−" : "+";
  return `${sign}${formatCurrency(String(transaction.amount).replace(/^-/, ""))}`;
}

function mapTransaction(record) {
  return {
    id: record.id,
    date: record.created_at,
    customerId: String(record.customer_id),
    customerName: record.customer_name,
    customerPhone: record.customer_phone,
    type: record.type,
    amount: record.amount,
    notes: record.notes,
    status: "",
  };
}

function formatDate(dateValue) {
  if (!dateValue) return "Not provided";
  const date = new Date(dateValue);
  if (!Number.isFinite(date.getTime())) return String(dateValue);
  return new Intl.DateTimeFormat("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

function isPayment(transaction) {
  return String(transaction.type || "").toLowerCase() === "payment";
}

function DetailField({ label, value }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</dt>
      <dd className="mt-1 break-words text-sm font-medium text-ink">{value || "Not provided"}</dd>
    </div>
  );
}

export default function LedgerPage() {
  const [searchParams] = useSearchParams();
  const previewMode = searchParams.get("preview") === "1";
  const [allTransactions, setAllTransactions] = useState([]);
  const [loadState, setLoadState] = useState(previewMode ? "ready" : "loading");
  const [loadError, setLoadError] = useState("");
  const [summaryData, setSummaryData] = useState(null);
  const [summaryState, setSummaryState] = useState(previewMode ? "ready" : "loading");
  const [retryToken, setRetryToken] = useState(0);
  const [filters, setFilters] = useState(emptyFilters);
  const [apiFilteredTransactions, setApiFilteredTransactions] = useState(null);
  const [filterLoading, setFilterLoading] = useState(false);
  const [filterError, setFilterError] = useState("");
  const [selectedTransaction, setSelectedTransaction] = useState(null);

  useEffect(() => {
    if (previewMode) {
      setAllTransactions([]);
      setSummaryData(null);
      setLoadState("ready");
      setSummaryState("ready");
      setLoadError("");
      return undefined;
    }
    const controller = new AbortController();
    setLoadState("loading");
    setSummaryState("loading");
    setLoadError("");
    listTransactions({ signal: controller.signal })
      .then((records) => {
        setAllTransactions(records.map(mapTransaction));
        setLoadState("ready");
      })
      .catch((error) => {
        if (error.name === "AbortError") return;
        setLoadError(error.message || "Transactions could not be loaded.");
        setLoadState("error");
      });
    getTransactionSummary({ signal: controller.signal })
      .then((summary) => {
        setSummaryData(summary);
        setSummaryState("ready");
      })
      .catch((error) => {
        if (error.name === "AbortError") return;
        setSummaryState("error");
      });
    return () => controller.abort();
  }, [previewMode, retryToken]);

  useEffect(() => {
    const hasApiFilters = Boolean(filters.search.trim())
      || filters.type !== "all"
      || filters.customer !== "all";
    if (previewMode || !hasApiFilters) {
      setApiFilteredTransactions(null);
      setFilterError("");
      setFilterLoading(false);
      return undefined;
    }
    const controller = new AbortController();
    setFilterLoading(true);
    setFilterError("");
    listTransactions({
      search: filters.search,
      type: filters.type,
      customerId: filters.customer,
      signal: controller.signal,
    })
      .then((records) => setApiFilteredTransactions(records.map(mapTransaction)))
      .catch((error) => {
        if (error.name === "AbortError") return;
        setApiFilteredTransactions([]);
        setFilterError(error.message || "Transactions could not be filtered.");
      })
      .finally(() => {
        if (!controller.signal.aborted) setFilterLoading(false);
      });
    return () => controller.abort();
  }, [filters.search, filters.type, filters.customer, previewMode]);

  const transactions = previewMode
    ? previewTransactions
    : apiFilteredTransactions ?? allTransactions;

  const filteredTransactions = useMemo(
    () => filterTransactions(transactions, filters),
    [transactions, filters],
  );
  const summary = useMemo(() => {
    if (previewMode) {
      const previewSummary = summarizeTransactions(previewTransactions);
      return {
        totalCredit: String(previewSummary.totalCredit),
        totalPayments: String(previewSummary.totalPayments),
        outstanding: String(previewSummary.outstanding),
      };
    }
    if (!summaryData) return null;
    return {
      totalCredit: summaryData.total_credit,
      totalPayments: summaryData.total_payments,
      outstanding: summaryData.total_outstanding_amount,
    };
  }, [previewMode, summaryData]);
  const customerOptions = useMemo(() => {
    const options = new Map();
    allTransactions.forEach((transaction) => {
      const name = String(transaction.customerName || "").trim();
      if (!name) return;
      const key = String(transaction.customerId || name);
      if (!options.has(key)) options.set(key, name);
    });
    return [...options.entries()];
  }, [allTransactions]);

  const canExport = canExportTransactions(filteredTransactions, previewMode)
    && loadState === "ready" && !filterLoading && !filterError;

  useEffect(() => {
    if (!selectedTransaction) return undefined;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (event) => {
      if (event.key === "Escape") setSelectedTransaction(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [selectedTransaction]);

  const updateFilter = (key, value) => {
    setFilters((current) => ({ ...current, [key]: value }));
  };

  const clearFilters = () => setFilters(emptyFilters);

  const exportCsv = () => {
    if (!canExport) return;
    const csv = buildTransactionsCsv(filteredTransactions);
    const blob = new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `kadaikural-ledger-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
  };

  const hasRecords = transactions.length > 0;
  const filtersActive = Object.entries(filters).some(([key, value]) => value !== emptyFilters[key]);

  return (
    <div className="mx-auto flex w-full max-w-[1200px] flex-col gap-5 sm:gap-6">
      {previewMode && (
        <p className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm font-bold leading-6 text-amber-950" role="status">
          SAMPLE DATA ONLY — Preview records are illustrative and cannot be exported. Nothing is saved.
        </p>
      )}

      <section className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-ink sm:text-3xl">Credit Ledger</h1>
            {!previewMode && <Badge>{loadState === "loading" ? "Loading transactions" : loadState === "error" ? "Connection issue" : "Live transaction data"}</Badge>}
            {previewMode && <Badge tone="credit">Design preview</Badge>}
          </div>
          <p className="mt-1.5 max-w-2xl text-sm leading-6 text-slate-600">
            Review customer credit and payment transactions.
          </p>
        </div>
        <div className="flex flex-col items-start gap-1 sm:items-end">
          <Button
            onClick={exportCsv}
            disabled={!canExport}
            title={previewMode ? "CSV export is disabled for preview records" : "Export matching transactions to CSV"}
            className="w-full disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
          >
            <span aria-hidden="true" className="mr-2">↓</span>Export CSV
          </Button>
          {!canExport && (
            <p className="text-xs leading-5 text-slate-600">
              {previewMode ? "Export is disabled for sample preview data." : loadState === "loading" || filterLoading ? "Transactions are loading." : loadState === "error" || filterError ? "Export is unavailable while transaction data cannot be loaded." : "Export is available when matching transaction records exist."}
            </p>
          )}
        </div>
      </section>

      <section aria-label="Ledger summary" className="grid gap-4 sm:grid-cols-3">
        <Card className="flex min-w-0 flex-col gap-2 p-5">
          <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-600">Total credit</h2>
          <p className="text-2xl font-bold tabular-nums text-ink">{summaryState === "ready" && summary ? formatCurrency(summary.totalCredit) : "—"}</p>
          <p className="text-xs text-slate-600">{summaryState === "loading" ? "Loading totals" : summaryState === "error" ? "Totals could not be loaded" : `${allTransactions.length} available transactions`}</p>
        </Card>
        <Card className="flex min-w-0 flex-col gap-2 border-green-200 bg-green-50/50 p-5">
          <h2 className="text-xs font-semibold uppercase tracking-wide text-primary">Total payments</h2>
          <p className="text-2xl font-bold tabular-nums text-primary">{summaryState === "ready" && summary ? formatCurrency(summary.totalPayments) : "—"}</p>
          <p className="text-xs text-slate-600">{summaryState === "ready" ? "Payments received" : summaryState === "loading" ? "Loading totals" : "Totals could not be loaded"}</p>
        </Card>
        <Card className="flex min-w-0 flex-col gap-2 border-amber-200 bg-amber-50/60 p-5">
          <h2 className="text-xs font-semibold uppercase tracking-wide text-amber-900">Outstanding balance</h2>
          <p className="text-2xl font-bold tabular-nums text-amber-900">{summaryState === "ready" && summary ? formatCurrency(summary.outstanding) : "—"}</p>
          <p className="text-xs text-slate-600">{summaryState === "ready" ? "Credit less payments" : summaryState === "loading" ? "Loading totals" : "Totals could not be loaded"}</p>
        </Card>
      </section>

      <Card className="p-4 sm:p-5">
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
          <div className="xl:col-span-1">
            <label htmlFor="ledger-search" className="mb-1.5 block text-xs font-semibold text-slate-600">Search customer</label>
            <input
              id="ledger-search"
              type="search"
              value={filters.search}
              onChange={(event) => updateFilter("search", event.target.value)}
              placeholder="Customer name"
              className="min-h-11 w-full rounded-lg border border-line bg-white px-3 text-sm text-ink placeholder:text-slate-500 focus:border-primary focus:outline-none focus:ring-2 focus:ring-green-200"
            />
          </div>
          <div>
            <label htmlFor="ledger-type" className="mb-1.5 block text-xs font-semibold text-slate-600">Transaction type</label>
            <select
              id="ledger-type"
              value={filters.type}
              onChange={(event) => updateFilter("type", event.target.value)}
              className="min-h-11 w-full rounded-lg border border-line bg-white px-3 text-sm text-ink focus:border-primary focus:outline-none focus:ring-2 focus:ring-green-200"
            >
              <option value="all">All</option>
              <option value="credit">Credit</option>
              <option value="payment">Payment</option>
            </select>
          </div>
          <div>
            <label htmlFor="ledger-customer" className="mb-1.5 block text-xs font-semibold text-slate-600">Customer</label>
            <select
              id="ledger-customer"
              value={filters.customer}
              onChange={(event) => updateFilter("customer", event.target.value)}
              className="min-h-11 w-full rounded-lg border border-line bg-white px-3 text-sm text-ink focus:border-primary focus:outline-none focus:ring-2 focus:ring-green-200"
            >
              <option value="all">All customers</option>
              {customerOptions.map(([key, name]) => <option value={key} key={key}>{name}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="ledger-start-date" className="mb-1.5 block text-xs font-semibold text-slate-600">From date</label>
            <input
              id="ledger-start-date"
              type="date"
              value={filters.startDate}
              onChange={(event) => updateFilter("startDate", event.target.value)}
              className="min-h-11 w-full min-w-0 rounded-lg border border-line bg-white px-3 text-sm text-ink focus:border-primary focus:outline-none focus:ring-2 focus:ring-green-200"
            />
          </div>
          <div>
            <label htmlFor="ledger-end-date" className="mb-1.5 block text-xs font-semibold text-slate-600">To date</label>
            <input
              id="ledger-end-date"
              type="date"
              value={filters.endDate}
              onChange={(event) => updateFilter("endDate", event.target.value)}
              className="min-h-11 w-full min-w-0 rounded-lg border border-line bg-white px-3 text-sm text-ink focus:border-primary focus:outline-none focus:ring-2 focus:ring-green-200"
            />
          </div>
        </div>
        <div className="mt-3 flex flex-col gap-2 border-t border-line pt-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs text-slate-600" aria-live="polite">
            {loadState === "loading" ? "Loading transaction records…" : loadState === "error" ? "Transaction records could not be loaded." : filterLoading ? "Applying filters…" : filterError ? "The filtered transaction request failed." : `${filteredTransactions.length} matching ${filteredTransactions.length === 1 ? "transaction" : "transactions"}`}
          </p>
          <Button variant="ghost" onClick={clearFilters} disabled={!filtersActive} className="w-full sm:w-auto disabled:cursor-not-allowed disabled:opacity-50">
            Clear filters
          </Button>
        </div>
      </Card>

      <Card className="overflow-hidden">
        <div className="border-b border-line px-5 py-4 sm:px-6">
          <h2 className="text-lg font-bold text-ink">Transactions</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[900px] border-collapse text-left">
            <thead className="bg-cream text-xs uppercase tracking-wide text-slate-600">
              <tr>
                <th scope="col" className="px-4 py-3.5 font-bold">Date</th>
                <th scope="col" className="px-4 py-3.5 font-bold">Customer name</th>
                <th scope="col" className="px-4 py-3.5 font-bold">Transaction type</th>
                <th scope="col" className="px-4 py-3.5 text-right font-bold">Amount</th>
                <th scope="col" className="px-4 py-3.5 font-bold">Notes</th>
                <th scope="col" className="px-4 py-3.5 font-bold">Status</th>
                <th scope="col" className="px-4 py-3.5 text-right font-bold">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line text-sm">
              {loadState === "error" ? (
                <tr><td colSpan="7" className="px-5 py-12 text-center">
                  <p className="text-sm text-red-800" role="alert">{loadError}</p>
                  <Button variant="ghost" onClick={() => setRetryToken((token) => token + 1)} className="mt-3">Retry</Button>
                </td></tr>
              ) : filterError ? (
                <tr><td colSpan="7" className="px-5 py-12 text-center">
                  <p className="text-sm text-red-800" role="alert">{filterError}</p>
                  <Button variant="ghost" onClick={() => setRetryToken((token) => token + 1)} className="mt-3">Retry</Button>
                </td></tr>
              ) : loadState === "loading" || filterLoading ? (
                <tr><td colSpan="7" className="px-5 py-12 text-center text-sm text-slate-600" role="status">Loading transactions…</td></tr>
              ) : filteredTransactions.map((transaction) => (
                <tr key={transaction.id} className="transition-colors hover:bg-cream/60">
                  <td className="whitespace-nowrap px-4 py-4 text-slate-700">{formatDate(transaction.date)}</td>
                  <td className="max-w-56 px-4 py-4 font-semibold text-ink">
                    <span className="block break-words">{transaction.customerName || "Not provided"}</span>
                  </td>
                  <td className="whitespace-nowrap px-4 py-4">
                    <Badge tone={isPayment(transaction) ? "success" : "credit"}>
                      {isPayment(transaction) ? "Payment" : "Credit"}
                    </Badge>
                  </td>
                  <td className={`whitespace-nowrap px-4 py-4 text-right font-bold tabular-nums ${isPayment(transaction) ? "text-primary" : "text-amber-900"}`}>
                    {signedAmount(transaction)}
                  </td>
                  <td className="max-w-64 px-4 py-4 text-slate-600">
                    <span className="block break-words">{transaction.notes || "—"}</span>
                  </td>
                  <td className="whitespace-nowrap px-4 py-4">
                    {transaction.status ? <Badge tone={String(transaction.status).toLowerCase() === "completed" ? "success" : "neutral"}>{transaction.status}</Badge> : "—"}
                  </td>
                  <td className="whitespace-nowrap px-4 py-4 text-right">
                    <Button variant="ghost" onClick={() => setSelectedTransaction(transaction)} className="min-h-10 px-3">Details</Button>
                  </td>
                </tr>
              ))}
              {loadState === "ready" && !filterLoading && !filterError && filteredTransactions.length === 0 && (
                <tr>
                  <td colSpan="7" className="px-5 py-12 text-center">
                    <div className="mx-auto flex max-w-lg flex-col items-center">
                      <span aria-hidden="true" className="flex h-12 w-12 items-center justify-center rounded-2xl bg-green-50 text-xl text-primary">▤</span>
                      <h3 className="mt-4 text-base font-bold text-ink">
                        {hasRecords ? "No transactions match these filters" : "No transaction records yet"}
                      </h3>
                      <p className="mt-1.5 text-sm leading-6 text-slate-600">
                        {hasRecords
                          ? "Adjust or clear your filters to see more transactions."
                          : "No transaction records are available yet."}
                      </p>
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {selectedTransaction && createPortal(
        <div
          className="fixed inset-0 z-[1000] flex items-center justify-center overflow-y-auto bg-slate-950/45 p-4 backdrop-blur-sm"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setSelectedTransaction(null);
          }}
        >
          <section role="dialog" aria-modal="true" aria-labelledby="ledger-detail-title" className="my-auto max-h-[calc(100dvh-32px)] w-[calc(100vw-32px)] max-w-[560px] overflow-y-auto rounded-2xl border border-line bg-white shadow-lift">
            <header className="flex items-start justify-between gap-4 border-b border-line bg-cream px-5 py-5 sm:px-6">
              <div>
                <Badge tone={isPayment(selectedTransaction) ? "success" : "credit"}>{isPayment(selectedTransaction) ? "Payment" : "Credit"}</Badge>
                <h2 id="ledger-detail-title" className="mt-3 text-xl font-bold text-ink">Transaction details</h2>
              </div>
              <button type="button" aria-label="Close transaction details" onClick={() => setSelectedTransaction(null)} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-xl text-slate-600 hover:bg-white focus-visible:outline-primary">×</button>
            </header>
            <div className="p-5 sm:p-6">
              <dl className="grid gap-5 sm:grid-cols-2">
                <DetailField label="Transaction ID" value={selectedTransaction.id} />
                <DetailField label="Date" value={formatDate(selectedTransaction.date)} />
                <DetailField label="Customer name" value={selectedTransaction.customerName} />
                <DetailField label="Transaction type" value={isPayment(selectedTransaction) ? "Payment" : "Credit"} />
                <DetailField label="Amount" value={signedAmount(selectedTransaction)} />
                <DetailField label="Status" value={selectedTransaction.status} />
                <div className="sm:col-span-2">
                  <DetailField label="Notes" value={selectedTransaction.notes} />
                </div>
              </dl>
              <div className="mt-6 flex justify-end border-t border-line pt-4">
                <Button variant="ghost" onClick={() => setSelectedTransaction(null)}>Close details</Button>
              </div>
            </div>
          </section>
        </div>,
        document.body,
      )}
    </div>
  );
}
