import sqlite3

import pytest

from app import create_app
from app.db import connect


@pytest.fixture
def app(tmp_path):
    database_path = tmp_path / "transactions.sqlite"
    application = create_app({"TESTING": True, "DATABASE": str(database_path)})
    application.config["TEST_DATABASE_PATH"] = str(database_path)
    return application


@pytest.fixture
def client(app):
    return app.test_client()


def create_customer(client, name="Ravi Kumar", phone="9876543210"):
    response = client.post("/api/customers", json={"name": name, "phone": phone})
    assert response.status_code == 201
    return response.get_json()["data"]


def post_transaction(client, customer_id, transaction_type="credit", amount="10.00", **kwargs):
    payload = {"type": transaction_type, "amount": amount}
    payload.update(kwargs)
    return client.post(f"/api/customers/{customer_id}/transactions", json=payload)


def test_create_credit_and_payment_transactions(client):
    customer = create_customer(client)

    credit = post_transaction(client, customer["id"], amount="500.25", notes="Stock")
    payment = post_transaction(client, customer["id"], "payment", "125.10")

    assert credit.status_code == 201
    assert credit.get_json()["data"]["type"] == "credit"
    assert credit.get_json()["data"]["amount"] == "500.25"
    assert credit.get_json()["data"]["notes"] == "Stock"
    assert payment.status_code == 201
    assert payment.get_json()["data"]["type"] == "payment"
    assert payment.get_json()["data"]["amount"] == "125.10"


def test_reject_invalid_transaction_types_and_amounts(client):
    customer = create_customer(client)
    invalid_type = post_transaction(client, customer["id"], "refund", "10")

    assert invalid_type.status_code == 400
    assert "type" in invalid_type.get_json()["error"]["fields"]
    for amount in ("0", "-0.01", "not-a-number", "NaN", "Infinity", "1.001"):
        response = post_transaction(client, customer["id"], amount=amount)
        assert response.status_code == 400
        assert "amount" in response.get_json()["error"]["fields"]


def test_reject_invalid_and_missing_customer_ids(client):
    invalid = post_transaction(client, "invalid", amount="10")
    out_of_range = post_transaction(client, "9223372036854775808", amount="10")
    missing = post_transaction(client, 55, amount="10")

    assert invalid.status_code == 400
    assert invalid.get_json()["error"]["code"] == "invalid_id"
    assert out_of_range.status_code == 400
    assert out_of_range.get_json()["error"]["code"] == "invalid_id"
    assert missing.status_code == 404
    assert missing.get_json()["error"]["code"] == "not_found"


def test_customer_transaction_history_is_newest_first(client):
    customer = create_customer(client)
    first = post_transaction(client, customer["id"], amount="1.00").get_json()["data"]
    second = post_transaction(client, customer["id"], "payment", "0.50").get_json()["data"]

    response = client.get(f"/api/customers/{customer['id']}/transactions")

    assert response.status_code == 200
    assert [row["id"] for row in response.get_json()["data"]] == [second["id"], first["id"]]
    assert response.get_json()["meta"]["count"] == 2


def test_global_transaction_list_filters_customer_type_and_search(client):
    ravi = create_customer(client, "Ravi Kumar", "9876543210")
    anitha = create_customer(client, "Anitha Stores", "9123456789")
    ravi_credit = post_transaction(client, ravi["id"], amount="11").get_json()["data"]
    post_transaction(client, ravi["id"], "payment", "4")
    post_transaction(client, anitha["id"], amount="25")

    all_transactions = client.get("/api/transactions").get_json()["data"]
    by_customer = client.get(f"/api/transactions?customer_id={ravi['id']}").get_json()["data"]
    by_type = client.get("/api/transactions?type=payment").get_json()["data"]
    by_name = client.get("/api/transactions?search=anitha").get_json()["data"]
    by_phone = client.get("/api/transactions?search=123456").get_json()["data"]

    assert len(all_transactions) == 3
    assert len(by_customer) == 2
    assert all(row["customer_id"] == ravi["id"] for row in by_customer)
    assert len(by_type) == 1 and by_type[0]["type"] == "payment"
    assert len(by_name) == 1 and by_name[0]["customer_name"] == "Anitha Stores"
    assert [row["customer_id"] for row in by_phone] == [anitha["id"]]
    assert ravi_credit["customer_phone"] == "+91 9876543210"


def test_invalid_global_transaction_filters_return_validation_errors(client):
    invalid_customer = client.get("/api/transactions?customer_id=0")
    invalid_type = client.get("/api/transactions?type=refund")

    assert invalid_customer.status_code == 400
    assert invalid_customer.get_json()["error"]["code"] == "invalid_id"
    assert invalid_type.status_code == 400
    assert "type" in invalid_type.get_json()["error"]["fields"]


def test_customer_balance_is_decimal_safe_and_available_on_customer_responses(client):
    customer = create_customer(client)
    post_transaction(client, customer["id"], amount="0.10")
    post_transaction(client, customer["id"], amount="0.20")
    post_transaction(client, customer["id"], "payment", "0.10")

    detail = client.get(f"/api/customers/{customer['id']}").get_json()["data"]
    listed = client.get("/api/customers").get_json()["data"][0]

    assert detail["total_credit"] == "0.30"
    assert detail["total_payments"] == "0.10"
    assert detail["outstanding_balance"] == "0.20"
    assert listed["outstanding_balance"] == "0.20"


def test_json_numeric_amounts_keep_decimal_precision_without_binary_float_loss(client):
    customer = create_customer(client)

    response = client.post(
        f"/api/customers/{customer['id']}/transactions",
        data='{"type":"credit","amount":9007199254740993.01}',
        content_type="application/json",
    )

    assert response.status_code == 201
    assert response.get_json()["data"]["amount"] == "9007199254740993.01"


def test_large_decimal_totals_do_not_round_when_added(client):
    customer = create_customer(client)
    amount = "99999999999999999999999999.99"
    post_transaction(client, customer["id"], amount=amount)
    post_transaction(client, customer["id"], amount=amount)

    detail = client.get(f"/api/customers/{customer['id']}").get_json()["data"]

    assert detail["total_credit"] == "199999999999999999999999999.98"
    assert detail["outstanding_balance"] == "199999999999999999999999999.98"
    summary = client.get("/api/summary").get_json()["data"]
    assert summary["total_credit"] == "199999999999999999999999999.98"
    assert summary["total_outstanding_amount"] == "199999999999999999999999999.98"


def test_summary_counts_only_transacted_zero_balance_customers_as_settled(client):
    settled = create_customer(client, "Settled Shop", "9876543210")
    outstanding = create_customer(client, "Credit Shop", "9123456789")
    create_customer(client, "No Transactions Shop", "9988776655")
    post_transaction(client, settled["id"], amount="20")
    post_transaction(client, settled["id"], "payment", "20")
    post_transaction(client, outstanding["id"], amount="75.50")

    response = client.get("/api/summary")
    summary = response.get_json()["data"]

    assert response.status_code == 200
    assert summary == {
        "total_customers": 3,
        "customers_with_outstanding_balances": 1,
        "settled_accounts": 1,
        "total_outstanding_amount": "75.50",
        "total_credit": "95.50",
        "total_payments": "20.00",
    }


def test_customer_without_transactions_is_not_marked_settled(client):
    customer = create_customer(client)

    detail = client.get(f"/api/customers/{customer['id']}").get_json()["data"]
    history = client.get(f"/api/customers/{customer['id']}/transactions")
    summary = client.get("/api/summary").get_json()["data"]

    assert detail["total_credit"] == "0.00"
    assert detail["total_payments"] == "0.00"
    assert detail["outstanding_balance"] == "0.00"
    assert history.status_code == 200
    assert history.get_json() == {"data": [], "meta": {"count": 0}}
    assert summary["settled_accounts"] == 0


def test_idempotency_key_prevents_duplicate_transaction_creation(client):
    customer = create_customer(client)
    headers = {"Idempotency-Key": "voice-capture-01"}

    created = client.post(
        f"/api/customers/{customer['id']}/transactions",
        json={"type": "credit", "amount": "15.00", "notes": "Voice entry"},
        headers=headers,
    )
    replay = client.post(
        f"/api/customers/{customer['id']}/transactions",
        json={"type": "credit", "amount": "15.00", "notes": "Voice entry"},
        headers=headers,
    )
    conflict = client.post(
        f"/api/customers/{customer['id']}/transactions",
        json={"type": "credit", "amount": "16.00", "notes": "Voice entry"},
        headers=headers,
    )

    assert created.status_code == 201
    assert replay.status_code == 200
    assert replay.get_json()["meta"]["idempotent_replay"] is True
    assert replay.get_json()["data"]["id"] == created.get_json()["data"]["id"]
    assert conflict.status_code == 409
    assert client.get(f"/api/customers/{customer['id']}/transactions").get_json()["meta"]["count"] == 1


def test_transaction_persists_and_foreign_key_is_enforced(tmp_path):
    database_path = tmp_path / "persistent-transactions.sqlite"
    app = create_app({"TESTING": True, "DATABASE": str(database_path)})
    client = app.test_client()
    customer = create_customer(client)
    transaction = post_transaction(client, customer["id"], amount="1.25").get_json()["data"]

    restarted_app = create_app({"TESTING": True, "DATABASE": str(database_path)})
    persisted = restarted_app.test_client().get(
        f"/api/customers/{customer['id']}/transactions"
    ).get_json()["data"]
    connection = connect(str(database_path))
    try:
        assert connection.execute("PRAGMA foreign_keys").fetchone()[0] == 1
        with pytest.raises(sqlite3.IntegrityError):
            connection.execute(
                "INSERT INTO transactions (customer_id, type, amount, notes, created_at) VALUES (?, ?, ?, ?, ?)",
                (9999, "credit", "1.00", "", transaction["created_at"]),
            )
    finally:
        connection.close()

    assert len(persisted) == 1
    assert persisted[0]["id"] == transaction["id"]


def test_malformed_transaction_json_returns_clear_validation_error(client):
    customer = create_customer(client)

    response = client.post(
        f"/api/customers/{customer['id']}/transactions",
        data="{bad-json",
        content_type="application/json",
    )

    assert response.status_code == 400
    assert response.get_json()["error"]["message"] == "Transaction details are invalid."
    assert "body" in response.get_json()["error"]["fields"]
