import json
import re
import sqlite3
from decimal import Decimal

from flask import Blueprint, current_app, jsonify, request
from werkzeug.exceptions import BadRequest, UnsupportedMediaType

from .services.customers import (
    CustomerValidationError,
    DuplicatePhoneError,
    create_customer,
    get_customer,
    list_customers,
    update_customer,
)
from .services.transactions import (
    CustomerNotFoundError,
    IdempotencyConflictError,
    TransactionValidationError,
    create_transaction,
    customer_balance_map,
    customer_exists,
    get_transaction_summary,
    list_customer_transactions,
    list_transactions,
    serialize_balance,
)

api = Blueprint("api", __name__)


@api.get("/health")
def health():
    return jsonify(status="ok", service="kadaikural-api")


def error_response(code, message, status, fields=None):
    error = {"code": code, "message": message}
    if fields:
        error["fields"] = fields
    return jsonify(error=error), status


def request_json(validation_error=CustomerValidationError, decimal_numbers=False):
    if decimal_numbers:
        if not request.is_json:
            raise validation_error({"body": "A valid JSON request body is required."})
        try:
            return json.loads(
                request.get_data(cache=True),
                parse_float=Decimal,
                parse_constant=Decimal,
            )
        except (ValueError, UnicodeDecodeError):
            raise validation_error({"body": "A valid JSON request body is required."}) from None
    try:
        return request.get_json(silent=False)
    except (BadRequest, UnsupportedMediaType):
        raise validation_error({"body": "A valid JSON request body is required."}) from None


def parse_customer_id(raw_id):
    if not re.fullmatch(r"[1-9][0-9]*", raw_id):
        return None
    try:
        customer_id = int(raw_id)
    except ValueError:
        return None
    return customer_id if customer_id <= 9_223_372_036_854_775_807 else None


def attach_customer_balance(database_path, customer):
    if customer is None:
        return None
    balance = serialize_balance(
        customer_balance_map(database_path, [customer["id"]]).get(customer["id"])
    )
    customer.update(
        {key: value for key, value in balance.items() if key != "transaction_count"}
    )
    customer["transaction_count"] = balance["transaction_count"]
    return customer


def attach_customer_balances(database_path, customers):
    balances = customer_balance_map(database_path, (customer["id"] for customer in customers))
    for customer in customers:
        balance = serialize_balance(balances.get(customer["id"]))
        customer.update(
            {key: value for key, value in balance.items() if key != "transaction_count"}
        )
        customer["transaction_count"] = balance["transaction_count"]
    return customers


@api.errorhandler(CustomerValidationError)
def handle_customer_validation(error):
    return error_response("validation_error", "Customer details are invalid.", 400, error.fields)


@api.errorhandler(TransactionValidationError)
def handle_transaction_validation(error):
    return error_response("validation_error", "Transaction details are invalid.", 400, error.fields)


@api.errorhandler(CustomerNotFoundError)
def handle_transaction_customer_not_found(error):
    return error_response("not_found", str(error), 404)


@api.errorhandler(IdempotencyConflictError)
def handle_idempotency_conflict(error):
    return error_response("idempotency_conflict", str(error), 409)


@api.errorhandler(DuplicatePhoneError)
def handle_duplicate_phone(error):
    return error_response("duplicate_phone", str(error), 409)


@api.errorhandler(sqlite3.Error)
def handle_database_error(error):
    current_app.logger.exception("Customer database operation failed")
    return error_response("database_error", "The customer request could not be completed.", 500)


@api.get("/customers")
def customers_list():
    search = request.args.get("search", request.args.get("q", ""))
    sort = request.args.get("sort", "name_asc")
    database_path = current_app.config["DATABASE"]
    customers = list_customers(database_path, search, sort)
    attach_customer_balances(database_path, customers)
    return jsonify(data=customers, meta={"count": len(customers)})


@api.post("/customers")
def customers_create():
    database_path = current_app.config["DATABASE"]
    customer = create_customer(database_path, request_json())
    attach_customer_balance(database_path, customer)
    return jsonify(data=customer), 201


@api.get("/customers/<customer_id>")
def customer_detail(customer_id):
    parsed_id = parse_customer_id(customer_id)
    if parsed_id is None:
        return error_response("invalid_id", "Customer ID must be a positive integer.", 400)
    customer = get_customer(current_app.config["DATABASE"], parsed_id)
    if customer is None:
        return error_response("not_found", "Customer not found.", 404)
    attach_customer_balance(current_app.config["DATABASE"], customer)
    return jsonify(data=customer)


@api.put("/customers/<customer_id>")
def customer_update(customer_id):
    parsed_id = parse_customer_id(customer_id)
    if parsed_id is None:
        return error_response("invalid_id", "Customer ID must be a positive integer.", 400)
    database_path = current_app.config["DATABASE"]
    customer = update_customer(database_path, parsed_id, request_json())
    if customer is None:
        return error_response("not_found", "Customer not found.", 404)
    attach_customer_balance(database_path, customer)
    return jsonify(data=customer)


@api.post("/customers/<customer_id>/transactions")
def customer_transaction_create(customer_id):
    parsed_id = parse_customer_id(customer_id)
    if parsed_id is None:
        return error_response("invalid_id", "Customer ID must be a positive integer.", 400)
    transaction, created = create_transaction(
        current_app.config["DATABASE"],
        parsed_id,
        request_json(TransactionValidationError, decimal_numbers=True),
        request.headers.get("Idempotency-Key"),
    )
    return (
        jsonify(
            data=transaction,
            meta={"created": created, "idempotent_replay": not created},
        ),
        201 if created else 200,
    )


@api.get("/customers/<customer_id>/transactions")
def customer_transactions_list(customer_id):
    parsed_id = parse_customer_id(customer_id)
    if parsed_id is None:
        return error_response("invalid_id", "Customer ID must be a positive integer.", 400)
    database_path = current_app.config["DATABASE"]
    if not customer_exists(database_path, parsed_id):
        return error_response("not_found", "Customer not found.", 404)
    transactions = list_customer_transactions(database_path, parsed_id)
    return jsonify(data=transactions, meta={"count": len(transactions)})


@api.get("/transactions")
def transactions_list():
    raw_customer_id = request.args.get("customer_id")
    customer_id = None
    if raw_customer_id is not None:
        customer_id = parse_customer_id(raw_customer_id)
        if customer_id is None:
            return error_response("invalid_id", "Customer ID must be a positive integer.", 400)
    transaction_type = request.args.get("type")
    if transaction_type is not None and transaction_type not in {"credit", "payment"}:
        return error_response(
            "validation_error",
            "Transaction type must be 'credit' or 'payment'.",
            400,
            {"type": "Choose credit or payment."},
        )
    transactions = list_transactions(
        current_app.config["DATABASE"],
        customer_id=customer_id,
        transaction_type=transaction_type,
        search=request.args.get("search", ""),
    )
    return jsonify(data=transactions, meta={"count": len(transactions)})


@api.get("/summary")
def summary():
    return jsonify(data=get_transaction_summary(current_app.config["DATABASE"]))
