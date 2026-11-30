function typeName(type) {
  return String(type || "").trim().toLowerCase();
}

function transactionDateKey(dateValue) {
  if (typeof dateValue === "string") {
    const isoDate = dateValue.match(/^(\d{4}-\d{2}-\d{2})/);
    if (isoDate) return isoDate[1];
  }

  const date = new Date(dateValue);
  if (!Number.isFinite(date.getTime())) return "";
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function filterTransactions(transactions, filters) {
  const query = String(filters.search || "").trim().toLocaleLowerCase();
  return transactions.filter((transaction) => {
    const customerName = String(transaction.customerName || "");
    const customerPhone = String(transaction.customerPhone || "");
    const matchesSearch = !query
      || customerName.toLocaleLowerCase().includes(query)
      || customerPhone.toLocaleLowerCase().includes(query);
    const matchesType = filters.type === "all" || typeName(transaction.type) === filters.type;
    const customerKey = String(transaction.customerId || customerName);
    const matchesCustomer = filters.customer === "all" || customerKey === filters.customer;
    const dateKey = transactionDateKey(transaction.date);
    const matchesStart = !filters.startDate || (dateKey && dateKey >= filters.startDate);
    const matchesEnd = !filters.endDate || (dateKey && dateKey <= filters.endDate);
    return matchesSearch && matchesType && matchesCustomer && matchesStart && matchesEnd;
  });
}

export function summarizeTransactions(transactions) {
  return transactions.reduce((summary, transaction) => {
    const amount = Number(transaction.amount);
    if (!Number.isFinite(amount)) return summary;

    if (typeName(transaction.type) === "credit") summary.totalCredit += Math.abs(amount);
    if (typeName(transaction.type) === "payment") summary.totalPayments += Math.abs(amount);
    summary.outstanding = summary.totalCredit - summary.totalPayments;
    return summary;
  }, { totalCredit: 0, totalPayments: 0, outstanding: 0 });
}

function escapeCsvCell(value) {
  const text = String(value ?? "");
  return `"${text.replace(/"/g, '""')}"`;
}

export function buildTransactionsCsv(transactions) {
  if (!Array.isArray(transactions) || transactions.length === 0) return "";

  const columns = [
    "Transaction ID",
    "Date",
    "Customer name",
    "Transaction type",
    "Amount",
    "Notes",
    "Status",
  ];
  const rows = transactions.map((transaction) => {
    const amount = String(transaction.amount ?? "").trim();
    const validAmount = /^\d+(?:\.\d{1,2})?$/.test(amount);
    const signedAmount = validAmount
      ? `${typeName(transaction.type) === "payment" ? "-" : ""}${amount}`
      : "";
    return [
      transaction.id,
      transaction.date,
      transaction.customerName,
      transaction.type,
      signedAmount,
      transaction.notes,
      transaction.status,
    ];
  });

  return [columns, ...rows]
    .map((row) => row.map(escapeCsvCell).join(","))
    .join("\r\n");
}

export function canExportTransactions(transactions, isPreviewMode = false) {
  return !isPreviewMode && Array.isArray(transactions) && transactions.length > 0;
}
