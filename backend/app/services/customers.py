import re
from datetime import datetime, timezone

from ..db import database_connection


PHONE_FORMAT = re.compile(r"^[6-9][0-9]{9}$")
PHONE_SEPARATORS = re.compile(r"[\s()-]")
SORT_ORDERS = {
    "name_asc": "name COLLATE NOCASE ASC, id ASC",
    "name_desc": "name COLLATE NOCASE DESC, id DESC",
    "created_asc": "created_at ASC, id ASC",
    "created_desc": "created_at DESC, id DESC",
}


class CustomerValidationError(ValueError):
    def __init__(self, fields):
        self.fields = fields
        super().__init__("Customer details are invalid.")


class DuplicatePhoneError(ValueError):
    pass


def normalize_phone(value):
    if not isinstance(value, str):
        return None
    phone = PHONE_SEPARATORS.sub("", value.strip())
    if phone.startswith("+91"):
        phone = phone[3:]
    if not PHONE_FORMAT.fullmatch(phone):
        return None
    return f"+91 {phone}"


def validate_customer(data, existing=None, partial=False):
    if not isinstance(data, dict):
        raise CustomerValidationError({"body": "A JSON object is required."})

    current = existing or {"name": "", "phone": "", "address": ""}
    fields = {}

    if partial and "name" not in data:
        name = current["name"]
    else:
        raw_name = data.get("name", "")
        name = raw_name.strip() if isinstance(raw_name, str) else ""
        if not name:
            fields["name"] = "Customer name is required."

    if partial and "phone" not in data:
        phone = current["phone"]
    else:
        phone = normalize_phone(data.get("phone"))
        if phone is None:
            fields["phone"] = "Enter a valid 10-digit Indian mobile number (an optional +91 is accepted)."

    if partial and "address" not in data:
        address = current["address"]
    else:
        raw_address = data.get("address", "")
        if raw_address is not None and not isinstance(raw_address, str):
            fields["address"] = "Address must be text."
            address = current["address"]
        else:
            address = (raw_address or "").strip()

    if fields:
        raise CustomerValidationError(fields)
    return {"name": name, "phone": phone, "address": address}


def serialize_customer(row):
    return {
        "id": row["id"],
        "name": row["name"],
        "phone": row["phone"],
        "address": row["address"],
        "created_at": row["created_at"],
        "updated_at": row["updated_at"],
    }


def list_customers(database_path, search="", sort="name_asc"):
    order_by = SORT_ORDERS.get(sort, SORT_ORDERS["name_asc"])
    term = search.strip()
    pattern = f"%{term}%"
    with database_connection(database_path) as connection:
        rows = connection.execute(
            f"""SELECT id, name, phone, address, created_at, updated_at
                FROM customers
                WHERE (? = '' OR name LIKE ? COLLATE NOCASE OR phone LIKE ?)
                ORDER BY {order_by}""",
            (term, pattern, pattern),
        ).fetchall()
    return [serialize_customer(row) for row in rows]


def get_customer(database_path, customer_id):
    with database_connection(database_path) as connection:
        row = connection.execute(
            "SELECT id, name, phone, address, created_at, updated_at FROM customers WHERE id = ?",
            (customer_id,),
        ).fetchone()
    return serialize_customer(row) if row else None


def create_customer(database_path, data):
    customer = validate_customer(data)
    now = datetime.now(timezone.utc).isoformat()
    try:
        with database_connection(database_path) as connection:
            cursor = connection.execute(
                "INSERT INTO customers (name, phone, address, created_at, updated_at) VALUES (?, ?, ?, ?, ?)",
                (customer["name"], customer["phone"], customer["address"], now, now),
            )
            row = connection.execute(
                "SELECT id, name, phone, address, created_at, updated_at FROM customers WHERE id = ?",
                (cursor.lastrowid,),
            ).fetchone()
    except Exception as error:
        if "UNIQUE constraint failed: customers.phone" in str(error):
            raise DuplicatePhoneError("A customer with this phone number already exists.") from None
        raise
    return serialize_customer(row)


def update_customer(database_path, customer_id, data):
    current = get_customer(database_path, customer_id)
    if current is None:
        return None
    customer = validate_customer(data, existing=current, partial=True)
    now = datetime.now(timezone.utc).isoformat()
    try:
        with database_connection(database_path) as connection:
            connection.execute(
                "UPDATE customers SET name = ?, phone = ?, address = ?, updated_at = ? WHERE id = ?",
                (customer["name"], customer["phone"], customer["address"], now, customer_id),
            )
            row = connection.execute(
                "SELECT id, name, phone, address, created_at, updated_at FROM customers WHERE id = ?",
                (customer_id,),
            ).fetchone()
    except Exception as error:
        if "UNIQUE constraint failed: customers.phone" in str(error):
            raise DuplicatePhoneError("A customer with this phone number already exists.") from None
        raise
    return serialize_customer(row)
