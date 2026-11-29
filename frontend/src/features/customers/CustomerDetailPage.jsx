import { useEffect, useRef, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { Badge, Button, Card } from "../../components/ui/UI.jsx";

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
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(amount);
}

export default function CustomerDetailPage() {
  const { customerId = "" } = useParams();
  const [searchParams] = useSearchParams();
  const previewMode = customerId === "preview" && searchParams.get("preview") === "1";
  const customer = previewMode ? previewCustomer : null;
  const [draftType, setDraftType] = useState("");
  const [amount, setAmount] = useState("");
  const [notes, setNotes] = useState("");
  const [draft, setDraft] = useState(null);
  const [amountError, setAmountError] = useState("");
  const [acknowledged, setAcknowledged] = useState(false);
  const amountRef = useRef(null);

  const closeDraft = () => {
    setDraftType("");
    setDraft(null);
    setAcknowledged(false);
    setAmountError("");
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
    setDraftType(type);
    setAmount("");
    setNotes("");
    setDraft(null);
    setAmountError("");
    setAcknowledged(false);
  };

  const reviewDraft = (event) => {
    event.preventDefault();
    const parsedAmount = Number(amount);
    if (!amount.trim() || !Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setAmountError("Enter an amount greater than zero.");
      amountRef.current?.focus();
      return;
    }
    setAmountError("");
    setDraft({ amount: parsedAmount, notes: notes.trim() });
    setAcknowledged(false);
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
              <h1 className="text-xl font-bold tracking-tight text-ink sm:text-2xl">{customer?.name || "Customer details"}</h1>
              <dl className="mt-3 grid w-full grid-cols-1 gap-x-12 gap-y-3 text-sm sm:grid-cols-2">
                <div className="min-w-0">
                  <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">Customer name</dt>
                  <dd className="mt-0.5 font-medium text-slate-700">{customer?.name || "Not available"}</dd>
                </div>
                <div className="min-w-0">
                  <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">Phone number</dt>
                  <dd className="mt-0.5 font-medium text-slate-700">{customer?.phone || "Not available"}</dd>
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
        ) : (
          <p className="mt-5 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm leading-6 text-amber-950" role="status">
            Customer data is not connected yet. This page cannot confirm whether this customer ID exists, so no customer details are shown.
          </p>
        )}
      </Card>

      <section aria-label="Customer account summary" className="grid gap-4 sm:grid-cols-3">
        <Card className="flex min-w-0 flex-col gap-2 border-amber-200 bg-amber-50/60 p-5">
          <h2 className="text-xs font-semibold uppercase tracking-wide text-amber-900">Outstanding balance</h2>
          <p className="text-2xl font-bold text-amber-900">{customer ? formatCurrency(customer.outstandingBalance) : "—"}</p>
          {!previewMode && <p className="text-xs text-amber-900/80">Unavailable until customer data is connected</p>}
        </Card>
        <Card className="flex min-w-0 flex-col gap-2 p-5">
          <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-600">Total credit</h2>
          <p className="text-2xl font-bold text-ink">{customer ? formatCurrency(customer.totalCredit) : "—"}</p>
          {!previewMode && <p className="text-xs text-slate-600">Unavailable until transaction data is connected</p>}
        </Card>
        <Card className="flex min-w-0 flex-col gap-2 border-green-200 bg-green-50/60 p-5">
          <h2 className="text-xs font-semibold uppercase tracking-wide text-primary">Total payments</h2>
          <p className="text-2xl font-bold text-primary">{customer ? formatCurrency(customer.totalPayments) : "—"}</p>
          {!previewMode && <p className="text-xs text-slate-600">Unavailable until transaction data is connected</p>}
        </Card>
      </section>

      <section aria-labelledby="customer-actions-title" className="flex flex-col gap-3">
        <div>
          <h2 id="customer-actions-title" className="text-base font-bold text-ink">Quick actions</h2>
          <p className="mt-1 text-sm leading-5 text-slate-600">Create an editable draft. Nothing will be saved.</p>
        </div>
        <div className="flex flex-col gap-3 sm:flex-row">
          <Button
            onClick={() => openDraft("credit")}
            className="w-full border border-amber-200 bg-amber-50 text-amber-950 hover:bg-amber-100 sm:w-auto"
          >
            <span aria-hidden="true" className="mr-2">＋</span>Record Credit
          </Button>
          <Button onClick={() => openDraft("payment")} className="w-full sm:w-auto">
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
              {previewMode ? previewCustomer.transactions.map((transaction) => (
                <tr key={transaction.id}>
                  <td className="whitespace-nowrap px-5 py-4 text-slate-700">{transaction.date}</td>
                  <td className="px-5 py-4">
                    <Badge tone={transaction.type === "Credit" ? "credit" : "success"}>{transaction.type}</Badge>
                  </td>
                  <td className={`whitespace-nowrap px-5 py-4 text-right font-semibold tabular-nums ${transaction.type === "Credit" ? "text-amber-900" : "text-primary"}`}>
                    {transaction.type === "Credit" ? "+" : "−"}{formatCurrency(transaction.amount)}
                  </td>
                  <td className="px-5 py-4 text-slate-600">{transaction.notes}</td>
                </tr>
              )) : (
                <tr>
                  <td colSpan="4" className="px-5 py-10 text-center text-sm leading-6 text-slate-600">
                    Transaction history is unavailable until transaction data is connected.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>

      <Card className="p-5 sm:p-6">
        <h2 className="text-base font-bold text-ink">Customer notes</h2>
        <p className="mt-2 text-sm leading-6 text-slate-600">
          {customer?.notes || "Customer notes are unavailable until customer data is connected."}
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
                <Badge tone={draftType === "credit" ? "credit" : "success"}>Editable draft</Badge>
                <h2 id="transaction-draft-title" className="mt-3 text-xl font-bold text-ink">
                  {draft ? `Review ${displayType.toLowerCase()} draft` : `Record ${displayType.toLowerCase()}`}
                </h2>
                <p className="mt-1 text-sm leading-5 text-slate-600">For customer ID {customerId}</p>
              </div>
              <button
                type="button"
                aria-label="Close transaction draft"
                onClick={closeDraft}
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
                    step="any"
                    value={amount}
                    onChange={(event) => {
                      setAmount(event.target.value);
                      setAmountError("");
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
                    onChange={(event) => setNotes(event.target.value)}
                    rows={3}
                    placeholder="Add a note for this draft"
                    className="w-full resize-y rounded-xl border border-line px-3.5 py-3 text-sm leading-6 text-ink placeholder:text-slate-500 focus:border-primary focus:outline-none focus:ring-2 focus:ring-green-200"
                  />
                </div>
                <div className="rounded-xl border border-green-200 bg-cream p-3 text-sm leading-6 text-slate-700">
                  Saving is not available until backend integration. Reviewing this draft will not create or save a transaction.
                </div>
                <footer className="flex flex-col-reverse gap-3 border-t border-line pt-4 sm:flex-row sm:justify-end">
                  <Button variant="ghost" onClick={closeDraft} className="w-full sm:w-auto">Cancel</Button>
                  <Button type="submit" className="w-full sm:w-auto">Review draft</Button>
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
                  This is an editable draft only. Backend saving is not connected, so no transaction will be saved.
                </p>
                <div className="mt-5 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
                  <Button
                    variant="ghost"
                    onClick={() => {
                      setDraft(null);
                      setAcknowledged(false);
                    }}
                    className="w-full sm:w-auto"
                  >
                    Edit draft
                  </Button>
                  <Button onClick={() => setAcknowledged(true)} className="w-full sm:w-auto">Acknowledge draft</Button>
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
