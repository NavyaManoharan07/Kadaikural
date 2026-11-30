import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Link } from "react-router-dom";
import { Badge, Button, Card } from "../../components/ui/UI.jsx";
import {
  createCustomer,
  CustomerApiError,
  getTransactionSummary,
  listCustomers,
  listTransactions,
  updateCustomer,
} from "./customerApi.js";

const emptyCustomerForm = { name: "", phone: "" };

function normalizePhone(phone) {
  return phone.trim().replace(/[\s()-]/g, "");
}

function getFormErrors(form) {
  const errors = {};
  if (!form.name.trim()) errors.name = "Enter the customer's name.";

  const phone = normalizePhone(form.phone);
  const tenDigitPhone = phone.startsWith("+91") ? phone.slice(3) : phone;
  if (!phone) {
    errors.phone = "Enter a phone number.";
  } else if (!/^[6-9]\d{9}$/.test(tenDigitPhone)) {
    errors.phone = "Enter a valid 10-digit Indian mobile number (an optional +91 is accepted).";
  }

  return errors;
}

function amountInCents(value) {
  const match = String(value ?? "").trim().match(/^(-?)(\d+)(?:\.(\d{1,2}))?$/);
  if (!match) return null;
  const cents = BigInt(match[2]) * 100n + BigInt((match[3] || "").padEnd(2, "0") || "0");
  return match[1] ? -cents : cents;
}

function formatCurrency(value) {
  const cents = amountInCents(value);
  if (cents === null) return "Unavailable";
  const negative = cents < 0n;
  const absolute = negative ? -cents : cents;
  const whole = (absolute / 100n).toLocaleString("en-IN");
  const fraction = String(absolute % 100n).padStart(2, "0");
  return (negative ? "\u2212" : "") + "\u20b9" + whole + "." + fraction;
}

function formatTransactionDate(value) {
  if (!value) return "Date unavailable";
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return "Date unavailable";
  return new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short" }).format(date);
}

function hasSummaryFields(summary) {
  return Boolean(summary)
    && amountInCents(summary.total_outstanding_amount) !== null
    && [summary.total_customers, summary.customers_with_outstanding_balances, summary.settled_accounts]
      .every((value) => value !== null && value !== undefined
        && Number.isSafeInteger(Number(value)) && Number(value) >= 0);
}

function InfoMessage({ children, className = "" }) {
  return (
    <div
      role="note"
      className={`rounded-xl border border-green-200 bg-cream p-3 text-sm text-slate-700 ${className}`}
      style={{
        display: "block",
        width: "100%",
        maxWidth: "100%",
        minWidth: 0,
        whiteSpace: "normal",
        overflowWrap: "break-word",
        boxSizing: "border-box",
        lineHeight: 1.5,
      }}
    >
      <p
        className="m-0 w-full min-w-0"
        style={{
          display: "block",
          width: "100%",
          maxWidth: 760,
          minWidth: 0,
          whiteSpace: "normal",
          overflowWrap: "break-word",
          boxSizing: "border-box",
          lineHeight: 1.5,
        }}
      >
        {children}
      </p>
    </div>
  );
}

export default function CustomersPage() {
  const [customers, setCustomers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [listError, setListError] = useState("");
  const [refreshToken, setRefreshToken] = useState(0);
  const [summary, setSummary] = useState(null);
  const [summaryLoading, setSummaryLoading] = useState(true);
  const [summaryError, setSummaryError] = useState("");
  const [latestTransactionByCustomer, setLatestTransactionByCustomer] = useState({});
  const [transactionsLoading, setTransactionsLoading] = useState(true);
  const [transactionsError, setTransactionsError] = useState("");
  const [search, setSearch] = useState("");
  const [sortBy, setSortBy] = useState("name");
  const [balanceFilter, setBalanceFilter] = useState("all");
  const [modalOpen, setModalOpen] = useState(false);
  const [formMode, setFormMode] = useState("create");
  const [editingId, setEditingId] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [statusMessage, setStatusMessage] = useState("");
  const [form, setForm] = useState(emptyCustomerForm);
  const [formErrors, setFormErrors] = useState({});
  const [draft, setDraft] = useState(null);
  const nameInputRef = useRef(null);
  const returnFocusRef = useRef(null);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setCustomers([]);
    setListError("");
    listCustomers({
      search,
      sort: sortBy === "recent" ? "created_desc" : "name_asc",
      signal: controller.signal,
    }).then(({ customers: records }) => {
      setCustomers(records);
    }).catch((error) => {
      if (error.name !== "AbortError") {
        setListError(error.message || "Customer records could not be loaded.");
      }
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, [search, sortBy, refreshToken]);

  useEffect(() => {
    const controller = new AbortController();
    setSummaryLoading(true);
    setTransactionsLoading(true);
    setSummaryError("");
    setTransactionsError("");
    setLatestTransactionByCustomer({});
    getTransactionSummary({ signal: controller.signal })
      .then((data) => {
        if (!hasSummaryFields(data)) throw new Error("The customer summary response is missing required fields.");
        setSummary(data);
      })
      .catch((error) => {
        if (error.name === "AbortError") return;
        setSummary(null);
        setSummaryError(error.message || "Customer summary could not be loaded.");
      })
      .finally(() => {
        if (!controller.signal.aborted) setSummaryLoading(false);
      });
    listTransactions({ signal: controller.signal })
      .then((records) => {
        const latest = {};
        records.forEach((transaction) => {
          const customerId = String(transaction.customer_id);
          if (!latest[customerId]) latest[customerId] = transaction.created_at;
        });
        setLatestTransactionByCustomer(latest);
      })
      .catch((error) => {
        if (error.name === "AbortError") return;
        setLatestTransactionByCustomer({});
        setTransactionsError(error.message || "Transaction dates could not be loaded.");
      })
      .finally(() => {
        if (!controller.signal.aborted) setTransactionsLoading(false);
      });
    return () => controller.abort();
  }, [refreshToken]);

  useEffect(() => {
    if (!modalOpen) return undefined;
    const previousBodyOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    nameInputRef.current?.focus();
    const handleKeyDown = (event) => {
      if (event.key === "Escape") closeModal();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousBodyOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [modalOpen]);

  function openModal(customer = null) {
    returnFocusRef.current = document.activeElement;
    setFormMode(customer ? "edit" : "create");
    setEditingId(customer?.id ?? null);
    setForm(customer ? { name: customer.name, phone: customer.phone } : emptyCustomerForm);
    setFormErrors({});
    setSubmitError("");
    setStatusMessage("");
    setDraft(null);
    setModalOpen(true);
  }

  function closeModal() {
    if (submitting) return;
    setModalOpen(false);
    setTimeout(() => returnFocusRef.current?.focus(), 0);
  }

  function updateForm(field, value) {
    setForm((current) => ({ ...current, [field]: value }));
    setFormErrors((current) => ({ ...current, [field]: "" }));
    setSubmitError("");
  }

  function prepareDraft(event) {
    event.preventDefault();
    const errors = getFormErrors(form);
    setFormErrors(errors);
    if (Object.keys(errors).length) {
      if (errors.name) nameInputRef.current?.focus();
      return;
    }

    const phone = normalizePhone(form.phone);
    setDraft({
      name: form.name.trim(),
      phone: phone.startsWith("+91") ? phone : `+91 ${phone}`,
    });
  }

  async function saveCustomer() {
    if (submitting || !draft) return;
    setSubmitting(true);
    setSubmitError("");
    try {
      if (formMode === "edit") {
        await updateCustomer(editingId, draft);
        setStatusMessage("Customer details updated successfully.");
      } else {
        await createCustomer(draft);
        setStatusMessage("Customer added successfully.");
      }
      setModalOpen(false);
      setDraft(null);
      setRefreshToken((token) => token + 1);
    } catch (error) {
      if (error instanceof CustomerApiError && Object.keys(error.fields).length) {
        setFormErrors((current) => ({ ...current, ...error.fields }));
      }
      setSubmitError(error.message || "The customer could not be saved.");
    } finally {
      setSubmitting(false);
    }
  }

  const balanceDataReady = !loading && !listError && (
    customers.length > 0
      ? customers.every((customer) => amountInCents(customer.outstanding_balance) !== null
        && Number.isInteger(Number(customer.transaction_count))
        && Number(customer.transaction_count) >= 0)
      : !summaryLoading && !summaryError && hasSummaryFields(summary)
  );
  const visibleCustomers = balanceDataReady
    ? customers.filter((customer) => {
      const balance = amountInCents(customer.outstanding_balance);
      const transactionCount = Number(customer.transaction_count);
      if (balanceFilter === "outstanding") return balance !== null && balance > 0n;
      if (balanceFilter === "settled") return transactionCount > 0 && balance === 0n;
      if (balanceFilter === "no-transactions") return transactionCount === 0;
      if (balanceFilter === "overpaid") return balance !== null && balance < 0n;
      return true;
    })
    : customers;
  const noCustomers = !loading && !listError && customers.length === 0 && !search.trim() && balanceFilter === "all";
  const noMatches = !loading && !listError && customers.length === 0 && Boolean(search.trim());
  const noBalanceFilterMatches = !loading && !listError && !search.trim() && balanceFilter !== "all" && visibleCustomers.length === 0;

  return (
    <div className="flex flex-col gap-5 sm:gap-6">
      <section className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-ink sm:text-3xl">Customer Directory</h1>
          <p className="mt-1.5 max-w-2xl text-sm leading-6 text-slate-600">
            Manage your customer records and contact details.
          </p>
        </div>
        <Button onClick={() => openModal()} className="w-full shrink-0 sm:w-auto" aria-haspopup="dialog">
          <span aria-hidden="true" className="mr-2">＋</span>Add Customer
        </Button>
      </section>

      <Card className="grid grid-cols-1 px-3 py-1 sm:grid-cols-2 lg:grid-cols-4 sm:px-4">
        <div className="flex min-w-0 flex-col gap-1.5 px-2 py-3 sm:px-4 sm:py-2">
          <span className="text-base font-bold tabular-nums text-ink">{loading || listError ? "\u2014" : customers.length}</span>
          <span className="text-xs font-medium text-slate-600">Customers shown</span>
        </div>
        <div className="flex min-w-0 flex-col gap-1.5 border-t border-line px-2 py-3 sm:border-l sm:border-t-0 sm:px-4 sm:py-2">
          <span className="flex items-center gap-2 text-base font-bold tabular-nums text-amber-800">
            <span aria-hidden="true" className="h-2 w-2 shrink-0 rounded-full bg-amber-500" />
            {summaryLoading || summaryError || summary?.customers_with_outstanding_balances === undefined ? "\u2014" : Number(summary.customers_with_outstanding_balances).toLocaleString("en-IN")}
          </span>
          <span className="text-xs font-medium text-slate-600">With outstanding balance</span>
        </div>
        <div className="flex min-w-0 flex-col gap-1.5 border-t border-line px-2 py-3 sm:px-4 sm:py-2 lg:border-l lg:border-t-0">
          <span className="flex items-center gap-2 text-base font-bold tabular-nums text-primary">
            <span aria-hidden="true" className="h-2 w-2 shrink-0 rounded-full bg-secondary" />
            {summaryLoading || summaryError || summary?.settled_accounts === undefined ? "\u2014" : Number(summary.settled_accounts).toLocaleString("en-IN")}
          </span>
          <span className="text-xs font-medium text-slate-600">Settled accounts</span>
        </div>
        <div className="flex min-w-0 flex-col gap-1.5 border-t border-line px-2 py-3 sm:border-l sm:px-4 sm:py-2 lg:border-t-0">
          <span className="text-base font-bold tabular-nums text-ink">{summaryLoading || summaryError || summary?.total_outstanding_amount === undefined ? "\u2014" : formatCurrency(summary.total_outstanding_amount)}</span>
          <span className="text-xs font-semibold uppercase tracking-wide text-slate-600">Total outstanding</span>
        </div>
        {summaryError && <p className="col-span-full px-2 pb-2 text-sm text-red-800" role="alert">{summaryError}<Button variant="ghost" className="ml-2" onClick={() => setRefreshToken((token) => token + 1)}>Retry</Button></p>}
      </Card>

      <Card className="p-4 sm:p-5">
        <div className="grid gap-3 md:grid-cols-[minmax(14rem,1fr)_auto_auto] md:items-center">
          <div className="relative">
            <label htmlFor="customer-search" className="sr-only">Search customers by name or phone number</label>
            <span aria-hidden="true" className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-lg text-slate-500">⌕</span>
            <input
              id="customer-search"
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search by customer name or phone number"
              className="min-h-11 w-full rounded-xl border border-line bg-cream py-2.5 pl-10 pr-3.5 text-sm text-ink placeholder:text-slate-500 focus:border-primary focus:bg-white focus:outline-none focus:ring-2 focus:ring-green-200"
            />
          </div>
          <div>
            <label htmlFor="customer-balance-filter" className="sr-only">Filter by balance</label>
            <select
              id="customer-balance-filter"
              value={balanceFilter}
              onChange={(event) => setBalanceFilter(event.target.value)}
              disabled={!balanceDataReady}
              className="min-h-11 w-full rounded-lg border border-line bg-white px-3 text-sm text-ink focus:border-primary focus:outline-none focus:ring-2 focus:ring-green-200 disabled:cursor-not-allowed disabled:bg-cream disabled:text-slate-500"
            >
              <option value="all">All balance statuses</option>
              <option value="outstanding">Outstanding balance</option>
              <option value="settled">Settled accounts</option>
              <option value="no-transactions">No transactions</option>
              <option value="overpaid">Payments exceed credit</option>
            </select>
          </div>
          <div className="flex items-center gap-2">
            <label htmlFor="customer-sort" className="shrink-0 text-xs font-semibold text-slate-600">Sort by</label>
            <select
              id="customer-sort"
              value={sortBy}
              onChange={(event) => setSortBy(event.target.value)}
              className="min-h-11 min-w-0 flex-1 rounded-lg border border-line bg-white px-3 text-sm text-ink focus:border-primary focus:outline-none focus:ring-2 focus:ring-green-200"
            >
              <option value="name">Name</option>
              <option value="recent">Recently added</option>
            </select>
          </div>
        </div>
        {!balanceDataReady && (
          <p className="mt-3 text-xs text-slate-600" role={listError || summaryError ? "alert" : "status"}>
            {loading || summaryLoading
              ? "Loading customer balance data..."
              : listError || summaryError
                ? "Balance filters are unavailable because balance data could not be loaded."
                : "Customer balance fields were not included in the response."}
          </p>
        )}
        {transactionsError && <p className="mt-3 text-sm text-amber-900" role="status">Latest transaction dates are unavailable: {transactionsError}</p>}
      </Card>

      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] border-collapse text-left">
            <thead className="bg-cream text-xs uppercase tracking-wide text-slate-600">
              <tr>
                <th scope="col" className="px-5 py-4 font-bold">Customer name</th>
                <th scope="col" className="px-5 py-4 font-bold">Phone number</th>
                <th scope="col" className="px-5 py-4 font-bold">Outstanding balance</th>
                <th scope="col" className="px-5 py-4 font-bold">Last transaction</th>
                <th scope="col" className="px-5 py-4 text-right font-bold">Actions</th>
              </tr>
            </thead>
            {visibleCustomers.length > 0 && (
              <tbody className="divide-y divide-line">
                {visibleCustomers.map((customer) => {
                  const transactionCount = Number(customer.transaction_count);
                  const latestTransaction = latestTransactionByCustomer[String(customer.id)];
                  return (
                    <tr key={customer.id} className="bg-white">
                      <td className="px-5 py-4 font-semibold text-ink">{customer.name}</td>
                      <td className="px-5 py-4 text-sm text-slate-700">{customer.phone}</td>
                      <td className="px-5 py-4 text-sm font-semibold text-ink">{balanceDataReady ? formatCurrency(customer.outstanding_balance) : "Unavailable"}</td>
                      <td className="px-5 py-4 text-sm text-slate-600">
                        {transactionCount === 0
                          ? "No transactions"
                          : latestTransaction
                            ? formatTransactionDate(latestTransaction)
                            : transactionsLoading ? "Loading..." : "Unavailable"}
                      </td>
                      <td className="px-5 py-4">
                        <div className="flex justify-end gap-2">
                          <Link to={`/customers/${customer.id}`} className="inline-flex min-h-10 items-center rounded-lg px-3 text-sm font-semibold text-primary hover:bg-green-50 focus-visible:outline-primary">Details</Link>
                          <Button variant="ghost" onClick={() => openModal(customer)} className="min-h-10 px-3">Edit</Button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            )}
          </table>
        </div>

        {(loading || listError || noCustomers || noMatches || noBalanceFilterMatches) && (
          <div className="flex flex-col items-center border-t border-line px-5 py-12 text-center sm:py-16">
            {loading ? (
              <p className="text-sm font-semibold text-slate-600" role="status" aria-live="polite">Loading customer records…</p>
            ) : listError ? (
              <>
                <p className="max-w-lg text-sm leading-6 text-red-800" role="alert">{listError}</p>
                <Button variant="ghost" className="mt-4" onClick={() => setRefreshToken((token) => token + 1)}>Try again</Button>
              </>
            ) : (
              <>
                <h2 className="text-lg font-bold text-ink">{noCustomers ? "No customer records yet" : noBalanceFilterMatches ? "No customers match this balance filter" : "No customers match your search"}</h2>
                <p className="mt-2 max-w-md text-sm leading-6 text-slate-600">
                  {noCustomers ? "Customer records from your directory will appear here. Add a customer to get started." : noBalanceFilterMatches ? "Choose another balance status to see matching accounts." : "Try a different name or phone number."}
                </p>
                {noCustomers && <Button onClick={() => openModal()} className="mt-5">Add customer</Button>}
              </>
            )}
          </div>
        )}

        <div className="flex flex-col gap-2 border-t border-line bg-white px-5 py-3 text-xs text-slate-600 sm:flex-row sm:items-center sm:justify-between">
          <span>{loading ? "Loading customer records..." : listError ? "Customer list unavailable" : "Showing " + visibleCustomers.length + " customer" + (visibleCustomers.length === 1 ? "" : "s")}</span>
          <span>{balanceDataReady ? (transactionsError ? "Balances loaded; latest transaction dates unavailable" : "Balances and latest transaction dates from your records") : "Balance data unavailable"}</span>
        </div>
      </Card>
      {statusMessage && <p className="rounded-lg border border-green-200 bg-green-50 px-4 py-3 text-sm leading-6 text-green-950" role="status" aria-live="polite">{statusMessage}</p>}

      {modalOpen && createPortal(
        <div
          className="fixed inset-0 z-[1000] flex items-center justify-center overflow-y-auto bg-slate-950/45 p-4 backdrop-blur-sm"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeModal();
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="customer-dialog-title"
            className="my-auto max-h-[calc(100dvh-32px)] w-[calc(100vw-32px)] max-w-[520px] overflow-x-hidden overflow-y-auto rounded-2xl border border-line bg-white shadow-lift"
          >
            <header className="flex items-start justify-between gap-4 border-b border-line bg-cream/70 px-5 py-5 sm:px-6">
              <div>
                <Badge tone="success">{formMode === "edit" ? "Edit customer" : "New customer"}</Badge>
                <h2 id="customer-dialog-title" className="mt-3 text-xl font-bold text-ink">
                  {draft ? "Review customer details" : formMode === "edit" ? "Edit customer" : "Add customer"}
                </h2>
                <p className="mt-1 text-sm leading-5 text-slate-600">
                  {draft ? "Confirm the details before saving them to your directory." : "Enter the customer's name and mobile number."}
                </p>
              </div>
              <button
                type="button"
                aria-label="Close customer form"
                onClick={closeModal}
                disabled={submitting}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-xl text-slate-600 hover:bg-white focus-visible:outline-primary"
              >
                ×
              </button>
            </header>

            {!draft ? (
              <form onSubmit={prepareDraft} noValidate className="space-y-5 px-5 py-5 sm:px-6">
                <div>
                  <label htmlFor="new-customer-name" className="mb-1.5 block text-sm font-semibold text-slate-800">
                    Customer name <span className="text-red-700" aria-hidden="true">*</span>
                  </label>
                  <input
                    ref={nameInputRef}
                    id="new-customer-name"
                    type="text"
                    autoComplete="name"
                    required
                    value={form.name}
                    onChange={(event) => updateForm("name", event.target.value)}
                    aria-invalid={Boolean(formErrors.name)}
                    aria-describedby={formErrors.name ? "customer-name-error" : undefined}
                    placeholder="Enter full name"
                    className="min-h-12 w-full rounded-xl border border-line bg-white px-3.5 text-base text-ink placeholder:text-slate-500 focus:border-primary focus:outline-none focus:ring-2 focus:ring-green-200"
                  />
                  {formErrors.name && <p id="customer-name-error" className="mt-1.5 text-sm font-medium text-red-800" role="alert">{formErrors.name}</p>}
                </div>

                <div>
                  <label htmlFor="new-customer-phone" className="mb-1.5 block text-sm font-semibold text-slate-800">
                    Mobile number <span className="text-red-700" aria-hidden="true">*</span>
                  </label>
                  <input
                    id="new-customer-phone"
                    type="tel"
                    inputMode="numeric"
                    autoComplete="tel-national"
                    required
                    value={form.phone}
                    onChange={(event) => updateForm("phone", event.target.value)}
                    aria-invalid={Boolean(formErrors.phone)}
                    aria-describedby={formErrors.phone ? "customer-phone-error" : "customer-phone-hint"}
                    placeholder="Enter 10-digit mobile number"
                    className="min-h-12 w-full rounded-xl border border-line bg-white px-3.5 text-base text-ink placeholder:text-slate-500 focus:border-primary focus:outline-none focus:ring-2 focus:ring-green-200"
                  />
                  <p id="customer-phone-hint" className="mt-1.5 text-xs text-slate-600">Use a 10-digit Indian mobile number. +91 is optional.</p>
                  {formErrors.phone && <p id="customer-phone-error" className="mt-1.5 text-sm font-medium text-red-800" role="alert">{formErrors.phone}</p>}
                </div>

                <InfoMessage>
                  Review the customer details before saving. Your customer directory will update after the server confirms the change.
                </InfoMessage>

                <footer className="flex flex-col-reverse gap-3 border-t border-line pt-4 sm:flex-row sm:justify-end">
                  <Button variant="ghost" onClick={closeModal} disabled={submitting} className="w-full sm:w-auto">Cancel</Button>
                  <Button type="submit" disabled={submitting} className="w-full sm:w-auto">Review details</Button>
                </footer>
              </form>
            ) : (
              <div className="px-5 py-5 sm:px-6">
                <dl className="grid gap-4 rounded-xl border border-line bg-cream p-4 sm:grid-cols-2">
                  <div className="min-w-0">
                    <dt className="text-xs font-semibold uppercase tracking-wide text-slate-600">Customer name</dt>
                    <dd className="mt-1 break-words font-semibold text-ink">{draft.name}</dd>
                  </div>
                  <div className="min-w-0">
                    <dt className="text-xs font-semibold uppercase tracking-wide text-slate-600">Phone number</dt>
                    <dd className="mt-1 break-words font-semibold text-ink">{draft.phone}</dd>
                  </div>
                </dl>
                <InfoMessage className="mt-4">
                  Saving sends these details to the customer API. The directory changes only after the server confirms the request.
                </InfoMessage>
                {submitError && <p className="mt-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm leading-6 text-red-900" role="alert">{submitError}</p>}
                <div className="mt-5 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
                  <Button
                    variant="ghost"
                    onClick={() => {
                      setDraft(null);
                      setSubmitError("");
                    }}
                    disabled={submitting}
                    className="w-full sm:w-auto"
                  >
                    Edit details
                  </Button>
                  <Button onClick={saveCustomer} disabled={submitting} className="w-full sm:w-auto">
                    {submitting ? "Saving…" : formMode === "edit" ? "Save changes" : "Save customer"}
                  </Button>
                </div>
              </div>
            )}
          </section>
        </div>
      , document.body)}
    </div>
  );
}
