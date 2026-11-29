import test from "node:test";
import assert from "node:assert/strict";
import {
  buildTransactionsCsv,
  canExportTransactions,
  filterTransactions,
  summarizeTransactions,
} from "./ledgerData.js";

const records = [
  { id: "T-1", date: "2026-04-01", customerId: "c-1", customerName: "Ravi Kumar", type: "Credit", amount: 1000, notes: "Monthly stock", status: "Completed" },
  { id: "T-2", date: "2026-04-05", customerId: "c-1", customerName: "Ravi Kumar", type: "Payment", amount: 250, notes: 'Cash, "partial"\ncounter', status: "Completed" },
  { id: "T-3", date: "2026-05-01", customerId: "c-2", customerName: "Priya Sundaram", type: "Credit", amount: 500, notes: "Order", status: "Pending" },
];

test("filters transactions by customer name, type, customer, and inclusive date range", () => {
  assert.deepEqual(filterTransactions(records, {
    search: "ravi",
    type: "credit",
    customer: "c-1",
    startDate: "2026-04-01",
    endDate: "2026-04-30",
  }).map((record) => record.id), ["T-1"]);

  assert.deepEqual(filterTransactions(records, {
    search: "",
    type: "all",
    customer: "all",
    startDate: "2026-04-05",
    endDate: "2026-04-30",
  }).map((record) => record.id), ["T-2"]);
});

test("calculates totals only from supplied transactions", () => {
  assert.deepEqual(summarizeTransactions(records), {
    totalCredit: 1500,
    totalPayments: 250,
    outstanding: 1250,
  });
});

test("CSV export escapes quotes, commas and newlines and signs payments negatively", () => {
  const csv = buildTransactionsCsv(records.slice(0, 2));
  assert.match(csv, /"T-2","2026-04-05","Ravi Kumar","Payment","-250"/);
  assert.ok(csv.includes('"Cash, ""partial""\ncounter"'));
  assert.match(csv.split("\r\n")[0], /"Transaction ID","Date","Customer name"/);
});

test("CSV export is disabled for empty or preview-only datasets", () => {
  assert.equal(buildTransactionsCsv([]), "");
  assert.equal(canExportTransactions([], false), false);
  assert.equal(canExportTransactions(records, true), false);
  assert.equal(canExportTransactions(records, false), true);
});
