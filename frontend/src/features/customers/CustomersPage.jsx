import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Badge, Button, Card } from "../../components/ui/UI.jsx";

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

function formatCurrency(amount) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(amount);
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

export default function CustomersPage({ customerRecords = [] }) {
  // Customer records will be supplied by the customer API in a later integration stage.
  const customers = customerRecords;
  const [search, setSearch] = useState("");
  const [balanceFilter, setBalanceFilter] = useState("all");
  const [sortBy, setSortBy] = useState("name");
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState(emptyCustomerForm);
  const [formErrors, setFormErrors] = useState({});
  const [draft, setDraft] = useState(null);
  const [draftAcknowledged, setDraftAcknowledged] = useState(false);
  const nameInputRef = useRef(null);
  const returnFocusRef = useRef(null);

  const filteredCustomers = useMemo(() => {
    const query = search.trim().toLocaleLowerCase();
    const phoneQuery = query.replace(/\D/g, "");
    return customers
      .filter((customer) => {
        const matchesQuery = !query
          || customer.name.toLocaleLowerCase().includes(query)
          || (phoneQuery.length > 0 && customer.phone.replace(/\D/g, "").includes(phoneQuery));
        const hasOutstanding = Number(customer.outstandingBalance) > 0;
        const matchesBalance = balanceFilter === "all"
          || (balanceFilter === "outstanding" && hasOutstanding)
          || (balanceFilter === "settled" && !hasOutstanding);
        return matchesQuery && matchesBalance;
      })
      .sort((first, second) => {
        if (sortBy === "balance-desc") {
          return Number(second.outstandingBalance) - Number(first.outstandingBalance);
        }
        if (sortBy === "recent") {
          return new Date(second.lastTransactionAt || 0) - new Date(first.lastTransactionAt || 0);
        }
        return first.name.localeCompare(second.name);
      });
  }, [customers, search, balanceFilter, sortBy]);

  const summary = useMemo(() => ({
    total: customers.length,
    outstanding: customers.filter((customer) => Number(customer.outstandingBalance) > 0).length,
    settled: customers.filter((customer) => Number(customer.outstandingBalance) <= 0).length,
    outstandingAmount: customers.reduce((total, customer) => total + Number(customer.outstandingBalance || 0), 0),
  }), [customers]);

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

  function openModal() {
    returnFocusRef.current = document.activeElement;
    setForm(emptyCustomerForm);
    setFormErrors({});
    setDraft(null);
    setDraftAcknowledged(false);
    setModalOpen(true);
  }

  function closeModal() {
    setModalOpen(false);
    setTimeout(() => returnFocusRef.current?.focus(), 0);
  }

  function updateForm(field, value) {
    setForm((current) => ({ ...current, [field]: value }));
    setFormErrors((current) => ({ ...current, [field]: "" }));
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
    setDraftAcknowledged(false);
  }

  const noCustomers = customers.length === 0;
  const noMatches = !noCustomers && filteredCustomers.length === 0;

  return (
    <div className="flex flex-col gap-5 sm:gap-6">
      <section className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-ink sm:text-3xl">Customer Directory</h1>
          <p className="mt-1.5 max-w-2xl text-sm leading-6 text-slate-600">
            Manage your customer records and outstanding balances.
          </p>
        </div>
        <Button onClick={openModal} className="w-full shrink-0 sm:w-auto" aria-haspopup="dialog">
          <span aria-hidden="true" className="mr-2">＋</span>Add Customer
        </Button>
      </section>

      <Card className="grid grid-cols-1 px-3 py-1 sm:grid-cols-2 lg:grid-cols-4 sm:px-4">
        <div className="flex min-w-0 flex-col gap-1.5 px-2 py-3 sm:px-4 sm:py-2">
          <span className="text-base font-bold tabular-nums text-ink">{summary.total}</span>
          <span className="text-xs font-medium text-slate-600">Total customers</span>
        </div>
        <div className="flex min-w-0 flex-col gap-1.5 border-t border-line px-2 py-3 sm:border-l sm:border-t-0 sm:px-4 sm:py-2">
          <span className="flex items-center gap-2 text-base font-bold tabular-nums text-amber-800">
            <span aria-hidden="true" className="h-2 w-2 shrink-0 rounded-full bg-amber-500" />
            {summary.outstanding}
          </span>
          <span className="text-xs font-medium text-slate-600">With outstanding balance</span>
        </div>
        <div className="flex min-w-0 flex-col gap-1.5 border-t border-line px-2 py-3 sm:px-4 sm:py-2 lg:border-l lg:border-t-0">
          <span className="flex items-center gap-2 text-base font-bold tabular-nums text-primary">
            <span aria-hidden="true" className="h-2 w-2 shrink-0 rounded-full bg-secondary" />
            {summary.settled}
          </span>
          <span className="text-xs font-medium text-slate-600">Settled accounts</span>
        </div>
        <div className="flex min-w-0 flex-col gap-1.5 border-t border-line px-2 py-3 sm:border-l sm:px-4 sm:py-2 lg:border-t-0">
          <span className="text-base font-bold tabular-nums text-ink">{formatCurrency(summary.outstandingAmount)}</span>
          <span className="text-xs font-semibold uppercase tracking-wide text-slate-600">Total outstanding</span>
        </div>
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
          <div className="flex flex-wrap gap-2" role="group" aria-label="Filter customers by balance">
            {[
              ["all", "All customers"],
              ["outstanding", "Outstanding"],
              ["settled", "Settled"],
            ].map(([value, label]) => (
              <button
                key={value}
                type="button"
                aria-pressed={balanceFilter === value}
                onClick={() => setBalanceFilter(value)}
                className={`min-h-11 rounded-lg px-3 text-xs font-semibold transition-colors sm:text-sm ${
                  balanceFilter === value
                    ? "bg-primary text-white"
                    : "bg-cream text-slate-700 hover:bg-green-50 hover:text-primary"
                }`}
              >
                {label}
              </button>
            ))}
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
              <option value="balance-desc">Highest balance</option>
              <option value="recent">Most recent transaction</option>
            </select>
          </div>
        </div>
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
            {filteredCustomers.length > 0 && (
              <tbody className="divide-y divide-line">
                {filteredCustomers.map((customer) => (
                  <tr key={customer.id} className="bg-white">
                    <td className="px-5 py-4 font-semibold text-ink">{customer.name}</td>
                    <td className="px-5 py-4 text-sm text-slate-700">{customer.phone}</td>
                    <td className="px-5 py-4">
                      <Badge tone={Number(customer.outstandingBalance) > 0 ? "credit" : "success"}>
                        {formatCurrency(Number(customer.outstandingBalance || 0))}
                      </Badge>
                    </td>
                    <td className="px-5 py-4 text-sm text-slate-600">
                      {customer.lastTransactionAt ? new Date(customer.lastTransactionAt).toLocaleDateString("en-IN") : "No transactions"}
                    </td>
                    <td className="px-5 py-4 text-right text-sm text-slate-500">Details unavailable</td>
                  </tr>
                ))}
              </tbody>
            )}
          </table>
        </div>

        {(noCustomers || noMatches) && (
          <div className="flex flex-col items-center border-t border-line px-5 py-12 text-center sm:py-16">
            <div aria-hidden="true" className="flex h-14 w-14 items-center justify-center rounded-2xl bg-green-50 text-2xl text-primary">♧</div>
            <h2 className="mt-4 text-lg font-bold text-ink">
              {noCustomers ? "No customer records yet" : "No customers match your search"}
            </h2>
            <p className="mt-2 max-w-md text-sm leading-6 text-slate-600">
              {noCustomers
                ? "Customer records will appear here after customer API integration. You can prepare a customer draft in the meantime."
                : "Try a different name or phone number, or change the balance filter."}
            </p>
            {noCustomers && (
              <Button onClick={openModal} className="mt-5">Prepare customer draft</Button>
            )}
          </div>
        )}

        <div className="flex flex-col gap-2 border-t border-line bg-white px-5 py-3 text-xs text-slate-600 sm:flex-row sm:items-center sm:justify-between">
          <span>{noCustomers ? "No customer records are stored." : `Showing ${filteredCustomers.length} of ${customers.length} customers`}</span>
          <span>Customer records are not connected yet</span>
        </div>
      </Card>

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
                <Badge tone="success">Draft only</Badge>
                <h2 id="customer-dialog-title" className="mt-3 text-xl font-bold text-ink">
                  {draft ? "Review customer draft" : "Add customer"}
                </h2>
                <p className="mt-1 text-sm leading-5 text-slate-600">
                  {draft ? "Check the details before acknowledging this draft." : "Enter the customer's name and mobile number."}
                </p>
              </div>
              <button
                type="button"
                aria-label="Close customer form"
                onClick={closeModal}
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
                  Customer saving is not connected yet. This form will prepare a draft only; no record will be stored.
                </InfoMessage>

                <footer className="flex flex-col-reverse gap-3 border-t border-line pt-4 sm:flex-row sm:justify-end">
                  <Button variant="ghost" onClick={closeModal} className="w-full sm:w-auto">Cancel</Button>
                  <Button type="submit" className="w-full sm:w-auto">Review draft</Button>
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
                  This is an editable draft only. Customer APIs are not available yet, so acknowledging it will not save or create a customer record.
                </InfoMessage>
                <div className="mt-5 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
                  <Button
                    variant="ghost"
                    onClick={() => {
                      setDraft(null);
                      setDraftAcknowledged(false);
                    }}
                    className="w-full sm:w-auto"
                  >
                    Edit details
                  </Button>
                  <Button onClick={() => setDraftAcknowledged(true)} className="w-full sm:w-auto">
                    Acknowledge draft
                  </Button>
                </div>
                {draftAcknowledged && (
                  <p className="mt-4 rounded-xl border border-green-300 bg-green-50 p-4 text-sm font-semibold leading-6 text-green-950" role="status" aria-live="polite">
                    Draft acknowledged for this page session only. The customer record was not saved.
                  </p>
                )}
              </div>
            )}
          </section>
        </div>
      , document.body)}
    </div>
  );
}
