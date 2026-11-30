import json

import pytest

from app import create_app
from app.db import database_connection, initialize_database


@pytest.fixture
def app(tmp_path):
    database_path = tmp_path / "test-customers.sqlite"
    application = create_app({"TESTING": True, "DATABASE": str(database_path)})
    application.config["TEST_DATABASE_PATH"] = str(database_path)
    return application


@pytest.fixture
def client(app):
    return app.test_client()


def make_customer(client, **overrides):
    payload = {"name": "Ravi Kumar", "phone": "9876543210"}
    payload.update(overrides)
    return client.post("/api/customers", json=payload)


def test_database_initialization_is_safe_and_idempotent(app):
    database_path = app.config["TEST_DATABASE_PATH"]
    created = make_customer(app.test_client()).get_json()["data"]

    initialize_database(database_path)

    with database_connection(database_path) as connection:
        row = connection.execute("SELECT id, name FROM customers").fetchone()
    assert dict(row) == {"id": created["id"], "name": "Ravi Kumar"}


def test_create_customer_returns_created_record(client):
    response = make_customer(client, address="12 Market Road")

    assert response.status_code == 201
    customer = response.get_json()["data"]
    assert customer["name"] == "Ravi Kumar"
    assert customer["phone"] == "+91 9876543210"
    assert customer["address"] == "12 Market Road"
    assert customer["created_at"] == customer["updated_at"]


def test_empty_customer_list_is_a_valid_json_response(client):
    response = client.get("/api/customers")

    assert response.status_code == 200
    assert response.is_json
    assert response.get_json() == {"data": [], "meta": {"count": 0}}


def test_unknown_api_route_returns_json_error(client):
    response = client.get("/api/customer-directory")

    assert response.status_code == 404
    assert response.get_json() == {
        "error": {"code": "not_found", "message": "API endpoint not found."}
    }


def test_list_and_search_customers(client):
    make_customer(client)
    make_customer(client, name="Anitha Stores", phone="+91 9123456789")

    all_response = client.get("/api/customers")
    by_name = client.get("/api/customers?search=anitha")
    by_phone = client.get("/api/customers?q=123456")

    assert all_response.status_code == 200
    assert all_response.get_json()["meta"]["count"] == 2
    assert [row["name"] for row in by_name.get_json()["data"]] == ["Anitha Stores"]
    assert [row["name"] for row in by_phone.get_json()["data"]] == ["Anitha Stores"]


def test_list_customers_supports_sorting(client):
    make_customer(client, name="Zoya", phone="9876543210")
    make_customer(client, name="Anu", phone="9123456789")

    response = client.get("/api/customers?sort=name_desc")

    assert [row["name"] for row in response.get_json()["data"]] == ["Zoya", "Anu"]


def test_retrieve_one_customer_and_not_found(client):
    created = make_customer(client).get_json()["data"]

    found = client.get(f"/api/customers/{created['id']}")
    missing = client.get("/api/customers/999")

    assert found.status_code == 200
    assert found.get_json()["data"]["id"] == created["id"]
    assert missing.status_code == 404
    assert missing.get_json()["error"]["code"] == "not_found"


def test_update_customer_details(client):
    created = make_customer(client).get_json()["data"]

    response = client.put(
        f"/api/customers/{created['id']}",
        json={"name": "Ravi Stores", "address": "2 Main Street"},
    )

    assert response.status_code == 200
    updated = response.get_json()["data"]
    assert updated["name"] == "Ravi Stores"
    assert updated["phone"] == "+91 9876543210"
    assert updated["address"] == "2 Main Street"
    assert updated["updated_at"] >= created["updated_at"]


def test_duplicate_phone_numbers_conflict_even_with_different_formatting(client):
    make_customer(client)

    response = make_customer(client, name="Another Shop", phone="+91 (98765) 43210")

    assert response.status_code == 409
    assert response.get_json()["error"]["code"] == "duplicate_phone"


@pytest.mark.parametrize("phone", ["1234567890", "5876543210", "+91 1234567890", "98765"])
def test_invalid_phone_is_rejected(client, phone):
    response = make_customer(client, phone=phone)

    assert response.status_code == 400
    assert "phone" in response.get_json()["error"]["fields"]


@pytest.mark.parametrize("payload", [{"phone": "9876543210"}, {"name": "Ravi"}, {}])
def test_missing_required_fields_are_rejected(client, payload):
    response = client.post("/api/customers", json=payload)

    assert response.status_code == 400
    fields = response.get_json()["error"]["fields"]
    assert "name" in fields or "phone" in fields


def test_invalid_and_nonexistent_customer_ids(client):
    invalid = client.get("/api/customers/zero")
    missing_update = client.put("/api/customers/55", json={"name": "New name"})

    assert invalid.status_code == 400
    assert invalid.get_json()["error"]["code"] == "invalid_id"
    assert missing_update.status_code == 404


def test_malformed_json_uses_consistent_error_response(client):
    response = client.post(
        "/api/customers",
        data="{not-json",
        content_type="application/json",
    )

    assert response.status_code == 400
    assert response.get_json()["error"]["code"] == "validation_error"


def test_database_errors_are_not_exposed(client, app, tmp_path):
    app.config["DATABASE"] = str(tmp_path)

    response = client.get("/api/customers")

    assert response.status_code == 500
    assert response.get_json() == {
        "error": {
            "code": "database_error",
            "message": "The customer request could not be completed.",
        }
    }
    assert "sqlite" not in json.dumps(response.get_json()).lower()
