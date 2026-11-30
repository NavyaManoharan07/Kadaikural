import { useEffect, useRef, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { Badge, Button, Card } from "../../components/ui/UI.jsx";
import {
  createCustomerTransaction,
  getCustomer,
  listCustomerTransactions,
} from "./customerApi.js";

const previewCustomer = {
  name: "Ravi Kumar",
  phone: "9876543210",
  outstandingBalance: 2500,
  totalCredit: 4000,
  totalPayments: 1500,
  transactions: [
    { id: "sample-credit-1", date: "Oct 24, 2024", type: "Credit", amount: 2000, notes: "Sample provisions purchase" },
    { id: "sample-payment-1", date: "Oct 20, 2024", type: "Payment", amount: 1000, notes: "Sample cash payment" },
    { id: "sample-credit-2", date: "Oct 15, 2024", type: "Credit", amount: 2000, notes: "Sample grocery purchase" },
    { id: "sample-payment-2", date: "Oct 10, 2024", type: "Payment", amount: 500, notes: "Sample partial payment" },
  ],
  notes: "Sample note: Purchases weekly provisions and settles payments regularly.",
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

function formatDate(dateValue) {
  if (!dateValue) return "Not provided";
  const date = new Date(dateValue);
  if (!Number.isFinite(date.getTime())) return String(dateValue);
  return new Intl.DateTimeFormat("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

export default function CustomerDetailPage() {
  const { customerId = "" } = useParams();
  const [searchParams] = useSearchParams();
  const previewMode = customerId === "preview" && searchParams.get("preview") === "1";
  const [realCustomer, setRealCustomer] = useState(null);
  const [detailState, setDetailState] = useState(previewMode ? "ready" : "loading");
  const [loadError, setLoadError] = useState("");
  const [retryToken, setRetryToken] = useState(0);
  const [dataRefreshToken, setDataRefreshToken] = useState(0);
  const [realTransactions, setRealTransactions] = useState([]);
  const [historyState, setHistoryState] = useState(previewMode ? "ready" : "loading");
  const [historyError, setHistoryError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submissionError, setSubmissionError] = useState("");
  const [submissionMessage, setSubmissionMessage] = useState("");
  const customer = previewMode ? previewCustomer : realCustomer;
  const [draftType, setDraftType] = useState("");
  const [amount, setAmount] = useState("");
  const [notes, setNotes] = useState("");
  const [draft, setDraft] = useState(null);
  const [amountError, setAmountError] = useState("");
  const [acknowledged, setAcknowledged] = useState(false);
  const amountRef = useRef(null);
  const submittingRef = useRef(false);
  const idempotencyKeyRef = useRef(null);
  const transactions = previewMode ? previewCustomer.transactions : realTransactions;

  useEffect(() => {
    if (previewMode) {
      setRealCustomer(null);
      setRealTransactions([]);
      setDetailState("ready");
      setHistoryState("ready");
      setLoadError("");
      setHistoryError("");
      return undefined;
    }
    const controller = new AbortController();
    setDetailState("loading");
    setHistoryState("loading");
    setLoadError("");
    setHistoryError("");
    setRealCustomer(null);
    getCustomer(customerId, { signal: controller.signal })
      .then((record) => {
        setRealCustomer(record);
        setDetailState("ready");
      })
      .catch((error) => {
        if (error.name === "AbortError") return;
        if (error.status === 404 || error.code === "not_found") {
          setDetailState("not-found");
        } else if (error.code === "invalid_id") {
          setDetailState("invalid-id");
        } else {
          setDetailState("error");
          setLoadError(error.message || "Customer details could not be loaded.");
        }
      });
    listCustomerTransactions(customerId, { signal: controller.signal })
      .then((records) => {
        setRealTransactions(records);
        setHistoryState("ready");
      })
      .catch((error) => {
        if (error.name === "AbortError") return;
        setHistoryState("error");
        setHistoryError(error.message || "Transaction history could not be loaded.");
      });
    return () => controller.abort();
  }, [customerId, previewMode, retryToken, dataRefreshToken]);

  const closeDraft = () => {
    if (submittingRef.current) return;
    setDraftType("");
    setDraft(null);
    setAcknowledged(false);
    setAmountError("");
    setSubmissionError("");
    idempotencyKeyRef.current = null;
    setSubmissionMessage("");
  };

  useEffect(() => {
    if (!draftType) return undefined;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    if (!draft) amountRef.current?.focus();
    const onKeyDown = (event) => {
      if (event.key === "Escape") closeDraft();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [draftType, draft]);

  const openDraft = (type) => {
    if (!previewMode && (!customer || detailState !== "ready")) return;
    setDraftType(type);
    setAmount("");
    setNotes("");
    setDraft(null);
    setAmountError("");
    setAcknowledged(false);
    setSubmissionError("");
    setSubmissionMessage("");
    idempotencyKeyRef.current = null;
  };

  const reviewDraft = (event) => {
    event.preventDefault();
    const trimmedAmount = amount.trim();
    const parsedAmount = Number(trimmedAmount);
    if (!/^\d+(?:\.\d{1,2})?$/.test(trimmedAmount) || !Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setAmountError("Enter an amount greater than zero with no more than two decimal places.");
      amountRef.current?.focus();
      return;
    }
    setAmountError("");
    setSubmissionError("");
    setDraft({ amount: trimmedAmount, notes: notes.trim() });
    setAcknowledged(false);
  };

  const saveTransaction = async () => {
    if (previewMode) {
      setAcknowledged(true);
      return;
    }
    if (submittingRef.current || !draft || detailState !== "ready") return;

    submittingRef.current = true;
    setSubmitting(true);
    setSubmissionError("");
    if (!idempotencyKeyRef.current) {
      idempotencyKeyRef.current = globalThis.crypto?.randomUUID?.()
        || `transaction-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    }

    try {
      await createCustomerTransaction(
        customerId,
        { type: draftType, amount: draft.amount, notes: draft.notes },
        { idempotencyKey: idempotencyKeyRef.current },
      );
      setSubmissionMessage(`${displayType} recorded successfully.`);
      setDraftType("");
      setDraft(null);
      setAcknowledged(false);
      setDataRefreshToken((token) => token + 1);
      idempotencyKeyRef.current = null;
    } catch (error) {
      const fieldMessage = error.fields?.amount || Object.values(error.fields || {}).filter(Boolean).join(" ");
      setSubmissionError(fieldMessage
        ? `Please correct the transaction details. ${fieldMessage}`
        : error.message || `The ${displayType.toLowerCase()} could not be recorded.`);
      if (error.fields?.amount) setAmountError(error.fields.amount);
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  const displayType = draftType === "credit" ? "Credit" : "Payment";

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-5 sm:gap-6">
      {previewMode && (
        <p className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm font-bold leading-6 text-amber-950" role="status">
          DESIGN PREVIEW – SAMPLE DATA ONLY. Nothing is saved.
        </p>
      )}
      <Link
        to="/customers"
        className="inline-flex min-h-11 w-fit items-center gap-2 rounded-lg text-sm font-semibold text-slate-600 transition-colors hover:text-primary focus-visible:outline-primary"
      >
        <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="m14 18-6-6 6-6M8 12h12" />
        </svg>
        Back to Customers
      </Link>

      <Card className="p-5 sm:p-6">
        <div className="flex min-w-0 flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-center gap-4 sm:flex-1">
            <div aria-hidden="true" className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-green-50 text-primary sm:h-16 sm:w-16">
              <svg viewBox="0 0 24 24" className="h-7 w-7" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="8" r="3.5" />
                <path d="M5 20c.7-3.2 3.2-5 7-5s6.3 1.8 7 5" />
              </svg>
            </div>
            <div className="min-w-0 flex-1">
              <h1 className="break-words text-xl font-bold tracking-tight text-ink sm:text-2xl">{customer?.name || (detailState === "loading" ? "Loading customer…" : "Customer details")}</h1>
              <dl className="mt-3 grid w-full grid-cols-1 gap-x-12 gap-y-3 text-sm sm:grid-cols-2">
                <div className="min-w-0">
                  <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">Customer name</dt>
                  <dd className="mt-0.5 font-medium text-slate-700">{customer?.name || "Not available"}</dd>
                </div>
                <div className="min-w-0">
                  <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">Phone number</dt>
                  <dd className="mt-0.5 font-medium text-slate-700">{customer?.phone || "Not available"}</dd>
                </div>
                <div className="min-w-0 sm:col-span-2">
                  <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">Address</dt>
                  <dd className="mt-0.5 break-words font-medium text-slate-700">{customer?.address || (customer ? "Not provided" : "Not available")}</dd>
                </div>
              </dl>
            </div>
          </div>
          <Badge className="w-fit shrink-0">{previewMode ? "Preview customer" : `Customer ID: ${customerId}`}</Badge>
        </div>
        {previewMode ? (
          <p className="mt-5 rounded-xl border border-green-200 bg-cream p-3 text-sm leading-6 text-slate-700">
            All customer details and transactions on this screen are illustrative preview content.
          </p>
        ) : detailState === "loading" ? (
          <p className="mt-5 rounded-xl border border-line bg-cream p-3 text-sm leading-6 text-slate-700" role="status" aria-live="polite">
            Loading customer details…
          </p>
        ) : detailState === "not-found" ? (
          <p className="mt-5 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm leading-6 text-amber-950" role="status">
            No customer was found with this ID.
          </p>
        ) : detailState === "invalid-id" ? (
          <p className="mt-5 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm leading-6 text-amber-950" role="alert">
            This customer ID is invalid. Open a customer from the directory and try again.
          </p>
        ) : detailState === "error" ? (
          <div className="mt-5 rounded-xl border border-red-200 bg-red-50 p-3 text-sm leading-6 text-red-900" role="alert">
            <p>{loadError}</p>
            <Button variant="ghost" className="mt-2" onClick={() => setRetryToken((token) => token + 1)}>Try again</Button>
          </div>
        ) : (
          <p className="mt-5 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm leading-6 text-amber-950" role="status">
            Customer information and transaction totals are loaded from the backend.
          </p>
        )}
      </Card>

      <section aria-label="Customer account summary" className="grid gap-4 sm:grid-cols-3">
        <Card className="flex min-w-0 flex-col gap-2 border-amber-200 bg-amber-50/60 p-5">
          <h2 className="text-xs font-semibold uppercase tracking-wide text-amber-900">Outstanding balance</h2>
          <p className="text-2xl font-bold text-amber-900">{customer && detailState === "ready" ? formatCurrency(previewMode ? previewCustomer.outstandingBalance : customer.outstanding_balance) : "—"}</p>
          {!previewMode && <p className="text-xs text-amber-900/80">Calculated from recorded credits and payments</p>}
        </Card>
        <Card className="flex min-w-0 flex-col gap-2 p-5">
          <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-600">Total credit</h2>
          <p className="text-2xl font-bold text-ink">{customer && detailState === "ready" ? formatCurrency(previewMode ? previewCustomer.totalCredit : customer.total_credit) : "—"}</p>
          {!previewMode && <p className="text-xs text-slate-600">Recorded credit transactions</p>}
        </Card>
        <Card className="flex min-w-0 flex-col gap-2 border-green-200 bg-green-50/60 p-5">
          <h2 className="text-xs font-semibold uppercase tracking-wide text-primary">Total payments</h2>
          <p className="text-2xl font-bold text-primary">{customer && detailState === "ready" ? formatCurrency(previewMode ? previewCustomer.totalPayments : customer.total_payments) : "—"}</p>
          {!previewMode && <p className="text-xs text-slate-600">Recorded payment transactions</p>}
        </Card>
      </section>

      {submissionMessage && <p className="rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-sm font-semibold leading-6 text-green-950" role="status" aria-live="polite">{submissionMessage}</p>}

      <section aria-labelledby="customer-actions-title" className="flex flex-col gap-3">
        <div>
          <h2 id="customer-actions-title" className="text-base font-bold text-ink">Quick actions</h2>
          <p className="mt-1 text-sm leading-5 text-slate-600">{previewMode ? "Create an editable sample draft. Nothing will be saved." : "Review a credit or payment before recording it for this customer."}</p>
        </div>
        <div className="flex flex-col gap-3 sm:flex-row">
          <Button
            onClick={() => openDraft("credit")}
            disabled={!previewMode && (!customer || detailState !== "ready")}
            className="w-full border border-amber-200 bg-amber-50 text-amber-950 hover:bg-amber-100 sm:w-auto"
          >
            <span aria-hidden="true" className="mr-2">＋</span>Record Credit
          </Button>
          <Button onClick={() => openDraft("payment")} disabled={!previewMode && (!customer || detailState !== "ready")} className="w-full sm:w-auto">
            <span aria-hidden="true" className="mr-2">＋</span>Record Payment
          </Button>
        </div>
      </section>

      <Card className="overflow-hidden">
        <div className="border-b border-line p-5 sm:p-6">
          <h2 className="text-lg font-bold text-ink">Transaction history</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[540px] border-collapse text-left">
            <thead className="bg-cream text-xs uppercase tracking-wide text-slate-600">
              <tr>
                <th scope="col" className="px-5 py-3.5 font-bold">Date</th>
                <th scope="col" className="px-5 py-3.5 font-bold">Transaction type</th>
                <th scope="col" className="px-5 py-3.5 text-right font-bold">Amount</th>
                <th scope="col" className="px-5 py-3.5 font-bold">Notes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line text-sm">
              {historyState === "loading" && !previewMode ? (
                <tr><td colSpan="4" className="px-5 py-10 text-center text-sm leading-6 text-slate-600">Loading transaction history…</td></tr>
              ) : historyState === "error" && !previewMode ? (
                <tr>
                  <td colSpan="4" className="px-5 py-8 text-center text-sm leading-6 text-red-800">
                    <p role="alert">{historyError}</p>
                    <Button variant="ghost" className="mt-3" onClick={() => setRetryToken((token) => token + 1)}>Retry loading history</Button>
                  </td>
                </tr>
              ) : transactions.length > 0 ? transactions.map((transaction) => {
                const isCredit = String(transaction.type).toLowerCase() === "credit";
                const createdAt = transaction.created_at || transaction.date;
                return (
                  <tr key={transaction.id}>
                    <td className="whitespace-nowrap px-5 py-4 text-slate-700">{formatDate(createdAt)}</td>
                    <td className="px-5 py-4"><Badge tone={isCredit ? "credit" : "success"}>{isCredit ? "Credit" : "Payment"}</Badge></td>
                    <td className={`whitespace-nowrap px-5 py-4 text-right font-semibold tabular-nums ${isCredit ? "text-amber-900" : "text-primary"}`}>
                      {isCredit ? "+" : "−"}{formatCurrency(transaction.amount)}
                    </td>
                    <td className="px-5 py-4 text-slate-600">{transaction.notes || "—"}</td>
                  </tr>
                );
              }) : (
                <tr><td colSpan="4" className="px-5 py-10 text-center text-sm leading-6 text-slate-600">No transactions recorded for this customer yet.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>

      <Card className="p-5 sm:p-6">
        <h2 className="text-base font-bold text-ink">Customer notes</h2>
        <p className="mt-2 text-sm leading-6 text-slate-600">
          {customer?.notes || (customer && !previewMode ? "Notes are not included in the customer API yet." : "Customer notes are unavailable until customer data is connected.")}
        </p>
      </Card>

      {draftType && (
        <div
          className="fixed inset-0 z-[1000] flex items-center justify-center overflow-y-auto bg-slate-950/45 p-4 backdrop-blur-sm"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeDraft();
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="transaction-draft-title"
            className="my-auto max-h-[calc(100dvh-32px)] w-[calc(100vw-32px)] max-w-[520px] overflow-x-hidden overflow-y-auto rounded-2xl border border-line bg-white shadow-lift"
          >
            <header className="flex items-start justify-between gap-4 border-b border-line bg-cream px-5 py-5 sm:px-6">
              <div>
                <Badge tone={draftType === "credit" ? "credit" : "success"}>{previewMode ? "Editable sample draft" : "Review before saving"}</Badge>
                <h2 id="transaction-draft-title" className="mt-3 text-xl font-bold text-ink">
                  {draft ? `Review ${displayType.toLowerCase()} draft` : `Record ${displayType.toLowerCase()}`}
                </h2>
                <p className="mt-1 text-sm leading-5 text-slate-600">For customer ID {customerId}</p>
              </div>
              <button
                type="button"
                aria-label="Close transaction draft"
                onClick={closeDraft}
                disabled={submitting}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-xl text-slate-600 hover:bg-white focus-visible:outline-primary"
              >
                ×
              </button>
            </header>

            {!draft ? (
              <form onSubmit={reviewDraft} noValidate className="space-y-5 p-5 sm:p-6">
                <div>
                  <label htmlFor="transaction-draft-amount" className="mb-1.5 block text-sm font-semibold text-slate-800">Amount (₹)</label>
                  <input
                    ref={amountRef}
                    id="transaction-draft-amount"
                    type="number"
                    inputMode="decimal"
                    min="0.01"
                    step="0.01"
                    value={amount}
                    onChange={(event) => {
                      setAmount(event.target.value);
                      setAmountError("");
                      setSubmissionError("");
                      idempotencyKeyRef.current = null;
                    }}
                    aria-invalid={Boolean(amountError)}
                    aria-describedby={amountError ? "transaction-draft-amount-error" : undefined}
                    placeholder="0.00"
                    className="min-h-12 w-full rounded-xl border border-line px-3.5 text-base text-ink placeholder:text-slate-500 focus:border-primary focus:outline-none focus:ring-2 focus:ring-green-200"
                  />
                  {amountError && <p id="transaction-draft-amount-error" className="mt-1.5 text-sm font-medium text-red-800" role="alert">{amountError}</p>}
                </div>
                <div>
                  <label htmlFor="transaction-draft-notes" className="mb-1.5 block text-sm font-semibold text-slate-800">Notes (optional)</label>
                  <textarea
                    id="transaction-draft-notes"
                    value={notes}
                    onChange={(event) => {
                      setNotes(event.target.value);
                      setSubmissionError("");
                      idempotencyKeyRef.current = null;
                    }}
                    rows={3}
                    placeholder="Add a note for this draft"
                    className="w-full resize-y rounded-xl border border-line px-3.5 py-3 text-sm leading-6 text-ink placeholder:text-slate-500 focus:border-primary focus:outline-none focus:ring-2 focus:ring-green-200"
                  />
                </div>
                <div className="rounded-xl border border-green-200 bg-cream p-3 text-sm leading-6 text-slate-700">
                  {previewMode
                    ? "This preview creates an editable sample draft only. Nothing will be sent or saved."
                    : "Review the details before submitting. The transaction will appear after the server confirms it."}
                </div>
                <footer className="flex flex-col-reverse gap-3 border-t border-line pt-4 sm:flex-row sm:justify-end">
                  <Button variant="ghost" onClick={closeDraft} disabled={submitting} className="w-full sm:w-auto">Cancel</Button>
                  <Button type="submit" disabled={submitting} className="w-full sm:w-auto">Review details</Button>
                </footer>
              </form>
            ) : (
              <div className="p-5 sm:p-6">
                <dl className="grid gap-4 rounded-xl border border-line bg-cream p-4 sm:grid-cols-2">
                  <div>
                    <dt className="text-xs font-semibold uppercase tracking-wide text-slate-600">Transaction type</dt>
                    <dd className="mt-1 font-semibold text-ink">{displayType}</dd>
                  </div>
                  <div>
                    <dt className="text-xs font-semibold uppercase tracking-wide text-slate-600">Amount</dt>
                    <dd className="mt-1 font-bold tabular-nums text-primary">{formatCurrency(draft.amount)}</dd>
                  </div>
                  {draft.notes && (
                    <div className="sm:col-span-2">
                      <dt className="text-xs font-semibold uppercase tracking-wide text-slate-600">Notes</dt>
                      <dd className="mt-1 break-words text-slate-700">{draft.notes}</dd>
                    </div>
                  )}
                </dl>
                <p className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm leading-6 text-amber-950">
                  {previewMode
                    ? "This is sample preview content. Acknowledging it will not save a transaction."
                    : "Saving records this transaction for the customer. You will see confirmation only after the server responds."}
                </p>
                {submissionError && <p className="mt-4 rounded-xl border border-red-200 bg-red-50 p-3 text-sm leading-6 text-red-900" role="alert">{submissionError}</p>}
                <div className="mt-5 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
                  <Button
                    variant="ghost"
                    onClick={() => {
                      setDraft(null);
                      setAcknowledged(false);
                      setSubmissionError("");
                    }}
                    disabled={submitting}
                    className="w-full sm:w-auto"
                  >
                    Edit draft
                  </Button>
                  <Button onClick={saveTransaction} disabled={submitting} className="w-full sm:w-auto">
                    {submitting ? "Saving…" : previewMode ? "Acknowledge draft" : `Save ${displayType.toLowerCase()}`}
                  </Button>
                </div>
                {acknowledged && (
                  <p className="mt-4 rounded-xl border border-green-300 bg-green-50 p-4 text-sm font-semibold leading-6 text-green-950" role="status" aria-live="polite">
                    Draft acknowledged for this page session only. Nothing was saved.
                  </p>
                )}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
