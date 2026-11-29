from decimal import Decimal, InvalidOperation, localcontext
import re
from datetime import datetime, timezone

from ..db import database_connection


CENT = Decimal("0.01")
TRANSACTION_TYPES = {"credit", "payment"}
IDEMPOTENCY_KEY_PATTERN = re.compile(r"^[\x21-\x7e]{1,128}$")


class TransactionValidationError(ValueError):
    def __init__(self, fields):
        self.fields = fields
        super().__init__("Transaction details are invalid.")


class CustomerNotFoundError(ValueError):
    pass


class IdempotencyConflictError(ValueError):
    pass


def format_amount(amount):
    decimal_amount = Decimal(amount)
    with localcontext() as context:
        context.prec = max(
            context.prec,
            len(decimal_amount.as_tuple().digits) + 1,
            decimal_amount.adjusted() + 3,
        )
        return format(decimal_amount.quantize(CENT), "f")


def parse_amount(value):
    if isinstance(value, bool) or value is None:
        raise ValueError("Amount must be a valid decimal number.")
    try:
        amount = Decimal(str(value))
    except (InvalidOperation, ValueError):
        raise ValueError("Amount must be a valid decimal number.") from None
    if not amount.is_finite():
        raise ValueError("Amount must be a finite decimal number.")
    if amount <= 0:
        raise ValueError("Amount must be greater than zero.")
    try:
        rounded = amount.quantize(CENT)
    except InvalidOperation:
        raise ValueError("Amount is outside the supported range.") from None
    if rounded != amount:
        raise ValueError("Amount can have no more than two decimal places.")
    return rounded


def validate_transaction(data):
    if not isinstance(data, dict):
        raise TransactionValidationError({"body": "A JSON object is required."})
    fields = {}
    transaction_type = data.get("type")
    if not isinstance(transaction_type, str) or transaction_type not in TRANSACTION_TYPES:
        fields["type"] = "Transaction type must be 'credit' or 'payment'."
    try:
        amount = parse_amount(data.get("amount"))
    except ValueError as error:
        fields["amount"] = str(error)
        amount = None
    raw_notes = data.get("notes", "")
    if raw_notes is None:
        notes = ""
    elif not isinstance(raw_notes, str):
        fields["notes"] = "Notes must be text."
        notes = ""
    else:
        notes = raw_notes.strip()
        if len(notes) > 1000:
            fields["notes"] = "Notes must be 1000 characters or fewer."
    if fields:
        raise TransactionValidationError(fields)
    return {"type": transaction_type, "amount": amount, "notes": notes}


def validate_idempotency_key(value):
    if value is None:
        return None
    if not IDEMPOTENCY_KEY_PATTERN.fullmatch(value):
        raise TransactionValidationError(
            {"idempotency_key": "Idempotency-Key must contain 1 to 128 visible ASCII characters."}
        )
    return value


def serialize_transaction(row):
    return {
        "id": row["id"],
        "customer_id": row["customer_id"],
        "customer_name": row["customer_name"],
        "customer_phone": row["customer_phone"],
        "type": row["type"],
        "amount": format_amount(row["amount"]),
        "notes": row["notes"],
        "created_at": row["created_at"],
    }


TRANSACTION_SELECT = """SELECT t.id, t.customer_id, c.name AS customer_name,
       c.phone AS customer_phone, t.type, t.amount, t.notes, t.created_at
       FROM transactions t JOIN customers c ON c.id = t.customer_id"""


def create_transaction(database_path, customer_id, data, idempotency_key=None):
    transaction = validate_transaction(data)
    key = validate_idempotency_key(idempotency_key)
    now = datetime.now(timezone.utc).isoformat()
    with database_connection(database_path) as connection:
        connection.execute("BEGIN IMMEDIATE")
        customer = connection.execute(
            "SELECT id FROM customers WHERE id = ?", (customer_id,)
        ).fetchone()
        if customer is None:
            raise CustomerNotFoundError("Customer not found.")

        if key:
            existing = connection.execute(
                f"{TRANSACTION_SELECT} WHERE t.idempotency_key = ?", (key,)
            ).fetchone()
            if existing:
                is_same_request = (
                    existing["customer_id"] == customer_id
                    and existing["type"] == transaction["type"]
                    and Decimal(existing["amount"]) == transaction["amount"]
                    and existing["notes"] == transaction["notes"]
                )
                if not is_same_request:
                    raise IdempotencyConflictError(
                        "This Idempotency-Key was already used for a different transaction."
                    )
                return serialize_transaction(existing), False

        cursor = connection.execute(
            """INSERT INTO transactions
               (customer_id, type, amount, notes, created_at, idempotency_key)
               VALUES (?, ?, ?, ?, ?, ?)""",
            (
                customer_id,
                transaction["type"],
                format_amount(transaction["amount"]),
                transaction["notes"],
                now,
                key,
            ),
        )
        row = connection.execute(
            f"{TRANSACTION_SELECT} WHERE t.id = ?", (cursor.lastrowid,)
        ).fetchone()
    return serialize_transaction(row), True


def customer_exists(database_path, customer_id):
    with database_connection(database_path) as connection:
        return connection.execute(
            "SELECT 1 FROM customers WHERE id = ?", (customer_id,)
        ).fetchone() is not None


def list_customer_transactions(database_path, customer_id):
    with database_connection(database_path) as connection:
        rows = connection.execute(
            f"{TRANSACTION_SELECT} WHERE t.customer_id = ? ORDER BY t.created_at DESC, t.id DESC",
            (customer_id,),
        ).fetchall()
    return [serialize_transaction(row) for row in rows]


def list_transactions(database_path, customer_id=None, transaction_type=None, search=""):
    conditions = []
    parameters = []
    if customer_id is not None:
        conditions.append("t.customer_id = ?")
        parameters.append(customer_id)
    if transaction_type is not None:
        conditions.append("t.type = ?")
        parameters.append(transaction_type)
    term = search.strip()
    if term:
        conditions.append("(c.name LIKE ? COLLATE NOCASE OR c.phone LIKE ?)")
        pattern = f"%{term}%"
        parameters.extend((pattern, pattern))
    where = f" WHERE {' AND '.join(conditions)}" if conditions else ""
    with database_connection(database_path) as connection:
        rows = connection.execute(
            f"{TRANSACTION_SELECT}{where} ORDER BY t.created_at DESC, t.id DESC",
            parameters,
        ).fetchall()
    return [serialize_transaction(row) for row in rows]


def customer_balance_map(database_path, customer_ids=None):
    balances = {}
    ids = list(customer_ids) if customer_ids is not None else None
    if ids == []:
        return balances
    with database_connection(database_path) as connection:
        if ids is None:
            rows = connection.execute(
                "SELECT customer_id, type, amount FROM transactions"
            ).fetchall()
        else:
            rows = []
            for offset in range(0, len(ids), 900):
                customer_batch = ids[offset : offset + 900]
                placeholders = ",".join("?" for _ in customer_batch)
                rows.extend(
                    connection.execute(
                        f"SELECT customer_id, type, amount FROM transactions WHERE customer_id IN ({placeholders})",
                        customer_batch,
                    ).fetchall()
                )
    with localcontext() as context:
        context.prec = max(context.prec, 28 + len(str(max(1, len(rows)))) + 2)
        for row in rows:
            balance = balances.setdefault(
                row["customer_id"],
                {"total_credit": Decimal("0.00"), "total_payments": Decimal("0.00"), "transaction_count": 0},
            )
            key = "total_credit" if row["type"] == "credit" else "total_payments"
            balance[key] += Decimal(row["amount"])
            balance["transaction_count"] += 1
        for balance in balances.values():
            balance["outstanding_balance"] = balance["total_credit"] - balance["total_payments"]
    return balances


def serialize_balance(balance):
    balance = balance or {
        "total_credit": Decimal("0.00"),
        "total_payments": Decimal("0.00"),
        "outstanding_balance": Decimal("0.00"),
        "transaction_count": 0,
    }
    return {
        "total_credit": format_amount(balance["total_credit"]),
        "total_payments": format_amount(balance["total_payments"]),
        "outstanding_balance": format_amount(balance["outstanding_balance"]),
        "transaction_count": balance["transaction_count"],
    }


def get_transaction_summary(database_path):
    from .customers import list_customers

    customers = list_customers(database_path)
    ids = [customer["id"] for customer in customers]
    balances = customer_balance_map(database_path, ids)
    total_transactions = sum(balance["transaction_count"] for balance in balances.values())
    with localcontext() as context:
        context.prec = max(
            context.prec,
            28 + len(str(max(1, total_transactions))) + len(str(max(1, len(balances)))) + 2,
        )
        total_credit = Decimal("0.00")
        total_payments = Decimal("0.00")
        outstanding_customers = 0
        settled_accounts = 0
        total_outstanding = Decimal("0.00")
        for balance in balances.values():
            total_credit += balance["total_credit"]
            total_payments += balance["total_payments"]
            outstanding = balance["outstanding_balance"]
            total_outstanding += outstanding
            if outstanding > 0:
                outstanding_customers += 1
            if balance["transaction_count"] > 0 and outstanding == 0:
                settled_accounts += 1
    return {
        "total_customers": len(customers),
        "customers_with_outstanding_balances": outstanding_customers,
        "settled_accounts": settled_accounts,
        "total_outstanding_amount": format_amount(total_outstanding),
        "total_credit": format_amount(total_credit),
        "total_payments": format_amount(total_payments),
    }


def calculate_balance(previous_balance, credit=0, payment=0):
    """Return a customer's balance after adding credit and subtracting payment."""
    try:
        previous = Decimal(str(previous_balance))
        credit_amount = Decimal(str(credit))
        payment_amount = Decimal(str(payment))
    except (InvalidOperation, ValueError):
        raise ValueError("Balance, credit, and payment must be valid numbers.") from None

    amounts = (previous, credit_amount, payment_amount)
    if any(not amount.is_finite() for amount in amounts):
        raise ValueError("Balance, credit, and payment must be finite numbers.")
    if previous < 0 or credit_amount < 0 or payment_amount < 0:
        raise ValueError("Balance, credit, and payment cannot be negative.")

    return previous + credit_amount - payment_amount
