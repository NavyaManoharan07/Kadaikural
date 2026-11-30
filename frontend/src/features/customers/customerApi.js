export class CustomerApiError extends Error {
  constructor(message, { status = 0, code = "network_error", fields = {} } = {}) {
    super(message);
    this.name = "CustomerApiError";
    this.status = status;
    this.code = code;
    this.fields = fields;
  }
}

async function requestCustomerApi(path, { signal, ...options } = {}) {
  let response;
  try {
    response = await fetch(path, {
      ...options,
      signal,
      headers: {
        ...(options.body ? { "Content-Type": "application/json" } : {}),
        ...options.headers,
      },
    });
  } catch (error) {
    if (error.name === "AbortError") throw error;
    throw new CustomerApiError("Could not reach the customer service. Check your connection and try again.");
  }

  const contentType = response.headers.get("content-type") || "";
  let payload;
  if (contentType.toLowerCase().includes("application/json")) {
    try {
      payload = await response.json();
    } catch (error) {
      if (error.name === "AbortError") throw error;
      throw new CustomerApiError(
        response.ok
          ? "The customer service returned invalid JSON."
          : `The customer service returned HTTP ${response.status} with an invalid JSON error response.`,
        { status: response.status, code: "invalid_response" },
      );
    }
  } else {
    const statusText = response.statusText ? ` ${response.statusText}` : "";
    throw new CustomerApiError(
      response.ok
        ? "The customer service returned a non-JSON response."
        : `The customer service returned HTTP ${response.status}${statusText}. Check that the customer API is available.`,
      { status: response.status, code: response.ok ? "invalid_response" : "http_error" },
    );
  }

  if (!response.ok) {
    const apiError = payload?.error || {};
    throw new CustomerApiError(apiError.message || "The customer request could not be completed.", {
      status: response.status,
      code: apiError.code || "request_failed",
      fields: apiError.fields || {},
    });
  }

  return payload;
}

export async function listCustomers({ search = "", sort = "name_asc", signal } = {}) {
  const params = new URLSearchParams({ sort });
  if (search.trim()) params.set("search", search.trim());
  const payload = await requestCustomerApi(`/api/customers?${params}`, { signal });
  return { customers: payload.data, count: payload.meta?.count ?? payload.data.length };
}

export async function getCustomer(customerId, { signal } = {}) {
  const payload = await requestCustomerApi(`/api/customers/${encodeURIComponent(customerId)}`, { signal });
  return payload.data;
}

export async function createCustomer(customer, { signal } = {}) {
  const payload = await requestCustomerApi("/api/customers", {
    method: "POST",
    body: JSON.stringify(customer),
    signal,
  });
  return payload.data;
}

export async function updateCustomer(customerId, customer, { signal } = {}) {
  const payload = await requestCustomerApi(`/api/customers/${encodeURIComponent(customerId)}`, {
    method: "PUT",
    body: JSON.stringify(customer),
    signal,
  });
  return payload.data;
}

export async function listCustomerTransactions(customerId, { signal } = {}) {
  const payload = await requestCustomerApi(
    `/api/customers/${encodeURIComponent(customerId)}/transactions`,
    { signal },
  );
  return payload.data;
}

export async function createCustomerTransaction(
  customerId,
  transaction,
  { idempotencyKey, signal } = {},
) {
  const payload = await requestCustomerApi(
    `/api/customers/${encodeURIComponent(customerId)}/transactions`,
    {
      method: "POST",
      body: JSON.stringify(transaction),
      headers: idempotencyKey ? { "Idempotency-Key": idempotencyKey } : {},
      signal,
    },
  );
  return payload;
}

export async function listTransactions(
  { search = "", type = "all", customerId = "all", signal } = {},
) {
  const params = new URLSearchParams();
  if (search.trim()) params.set("search", search.trim());
  if (type !== "all") params.set("type", type);
  if (customerId !== "all") params.set("customer_id", customerId);
  const query = params.toString();
  const payload = await requestCustomerApi(`/api/transactions${query ? `?${query}` : ""}`, { signal });
  return payload.data;
}

export async function getTransactionSummary({ signal } = {}) {
  const payload = await requestCustomerApi("/api/summary", { signal });
  return payload.data;
}
