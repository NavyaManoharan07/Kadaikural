const number = "(?:\\u20b9\\s*|rs\\.?\\s*)?((?:[0-9]+|[0-9]{1,3}(?:,[0-9]{3})+)(?:\\.[0-9]{1,2})?)(?:\\s*(?:rupees?|rs\\.?))?";
const customer = "([A-Za-z][A-Za-z.'-]*(?:\\s+[A-Za-z][A-Za-z.'-]*)*)";
const transactionTypes = "(credit|paid|payment)";

function normalizeAmount(value) {
  const normalized = value.replace(/,/g, "").trim();
  if (!/^\d+(?:\.\d{1,2})?$/.test(normalized)) return "";
  const [whole, fraction] = normalized.split(".");
  const cleanWhole = whole.replace(/^0+(?=\d)/, "");
  const amount = fraction === undefined ? cleanWhole : cleanWhole + "." + fraction;
  return /^0(?:\.0{1,2})?$/.test(amount) ? "" : amount;
}

function typeFor(word) {
  if (word === "credit") return "credit";
  if (word === "paid" || word === "payment") return "payment";
  return "";
}

function result(customerName = "", amount = "", type = "") {
  const fields = { customerName: customerName.trim(), customerId: "", amount, type, notes: "" };
  const missing = [
    !fields.customerName && "customer name",
    !fields.amount && "amount",
    !fields.type && "transaction type",
  ].filter(Boolean);

  return {
    ...fields,
    complete: missing.length === 0,
    missingFields: missing,
  };
}

/**
 * Recognizes only three simple English transaction patterns. This is local,
 * deterministic parsing; text outside those patterns remains incomplete.
 */
export function parseTransactionTranscript(transcript) {
  const text = String(transcript || "").trim().replace(/[.!?]+$/, "").trim();
  if (!text) return result();

  const addPattern = new RegExp(`^add\\s+${number}\\s+${transactionTypes}\\s+for\\s+${customer}$`, "i");
  const addMatch = text.match(addPattern);
  if (addMatch) return result(addMatch[3], normalizeAmount(addMatch[1]), typeFor(addMatch[2].toLowerCase()));

  const customerFirstPattern = new RegExp(`^${customer}\\s+${transactionTypes}\\s+${number}$`, "i");
  const customerFirstMatch = text.match(customerFirstPattern);
  if (customerFirstMatch) {
    return result(
      customerFirstMatch[1],
      normalizeAmount(customerFirstMatch[3]),
      typeFor(customerFirstMatch[2].toLowerCase()),
    );
  }

  const missingAmountPattern = new RegExp(`^${customer}\\s+${transactionTypes}$`, "i");
  const missingAmountMatch = text.match(missingAmountPattern);
  if (missingAmountMatch) {
    return result(missingAmountMatch[1], "", typeFor(missingAmountMatch[2].toLowerCase()));
  }

  const missingNamePattern = new RegExp(`^add\\s+${number}\\s+${transactionTypes}(?:\\s+for)?$`, "i");
  const missingNameMatch = text.match(missingNamePattern);
  if (missingNameMatch) {
    return result("", normalizeAmount(missingNameMatch[1]), typeFor(missingNameMatch[2].toLowerCase()));
  }

  const missingTypePattern = new RegExp(`^${customer}\\s+${number}$`, "i");
  const missingTypeMatch = text.match(missingTypePattern);
  if (missingTypeMatch) return result(missingTypeMatch[1], normalizeAmount(missingTypeMatch[2]), "");

  return result();
}
