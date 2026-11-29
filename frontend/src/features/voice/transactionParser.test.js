import test from "node:test";
import assert from "node:assert/strict";
import { parseTransactionTranscript } from "./transactionParser.js";

test("parses customer-first credit", () => {
  assert.deepEqual(parseTransactionTranscript("Ravi credit 500"), {
    customerName: "Ravi",
    amount: "500",
    type: "credit",
    complete: true,
    missingFields: [],
  });
});

test("parses customer-first payment", () => {
  assert.deepEqual(parseTransactionTranscript("Ravi paid 300"), {
    customerName: "Ravi",
    amount: "300",
    type: "payment",
    complete: true,
    missingFields: [],
  });
});

test("parses add-amount-credit-for-customer form", () => {
  assert.deepEqual(parseTransactionTranscript("Add 500 credit for Ravi"), {
    customerName: "Ravi",
    amount: "500",
    type: "credit",
    complete: true,
    missingFields: [],
  });
});

test("leaves missing amount incomplete while retaining clear fields", () => {
  const parsed = parseTransactionTranscript("Ravi credit");
  assert.equal(parsed.customerName, "Ravi");
  assert.equal(parsed.amount, "");
  assert.equal(parsed.type, "credit");
  assert.equal(parsed.complete, false);
  assert.deepEqual(parsed.missingFields, ["amount"]);
});

test("leaves missing customer or transaction type incomplete", () => {
  const missingCustomer = parseTransactionTranscript("Add 500 credit for");
  assert.equal(missingCustomer.customerName, "");
  assert.equal(missingCustomer.amount, "500");
  assert.equal(missingCustomer.type, "credit");
  assert.equal(missingCustomer.complete, false);

  const missingType = parseTransactionTranscript("Ravi 500");
  assert.equal(missingType.customerName, "Ravi");
  assert.equal(missingType.amount, "500");
  assert.equal(missingType.type, "");
  assert.equal(missingType.complete, false);
});

test("does not invent transaction details for ambiguous text", () => {
  const parsed = parseTransactionTranscript("Kumar oda balance evlo?");
  assert.equal(parsed.complete, false);
  assert.equal(parsed.customerName, "");
  assert.equal(parsed.amount, "");
  assert.equal(parsed.type, "");
  assert.deepEqual(parsed.missingFields, ["customer name", "amount", "transaction type"]);
});
