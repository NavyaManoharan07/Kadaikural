import re
import sqlite3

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

api = Blueprint("api", __name__)


@api.get("/health")
def health():
    return jsonify(status="ok", service="kadaikural-api")


def error_response(code, message, status, fields=None):
    error = {"code": code, "message": message}
    if fields:
        error["fields"] = fields
    return jsonify(error=error), status


def request_json():
    try:
        return request.get_json(silent=False)
    except (BadRequest, UnsupportedMediaType):
        raise CustomerValidationError({"body": "A valid JSON request body is required."}) from None


def parse_customer_id(raw_id):
    if not re.fullmatch(r"[1-9][0-9]*", raw_id):
        return None
    try:
        return int(raw_id)
    except ValueError:
        return None


@api.errorhandler(CustomerValidationError)
def handle_customer_validation(error):
    return error_response("validation_error", "Customer details are invalid.", 400, error.fields)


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
    customers = list_customers(current_app.config["DATABASE"], search, sort)
    return jsonify(data=customers, meta={"count": len(customers)})


@api.post("/customers")
def customers_create():
    customer = create_customer(current_app.config["DATABASE"], request_json())
    return jsonify(data=customer), 201


@api.get("/customers/<customer_id>")
def customer_detail(customer_id):
    parsed_id = parse_customer_id(customer_id)
    if parsed_id is None:
        return error_response("invalid_id", "Customer ID must be a positive integer.", 400)
    customer = get_customer(current_app.config["DATABASE"], parsed_id)
    if customer is None:
        return error_response("not_found", "Customer not found.", 404)
    return jsonify(data=customer)


@api.put("/customers/<customer_id>")
def customer_update(customer_id):
    parsed_id = parse_customer_id(customer_id)
    if parsed_id is None:
        return error_response("invalid_id", "Customer ID must be a positive integer.", 400)
    customer = update_customer(current_app.config["DATABASE"], parsed_id, request_json())
    if customer is None:
        return error_response("not_found", "Customer not found.", 404)
    return jsonify(data=customer)
