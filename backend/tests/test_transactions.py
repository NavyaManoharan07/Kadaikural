from decimal import Decimal

import pytest

from app.services.transactions import calculate_balance


def test_calculate_balance_adds_credit_and_subtracts_payment():
    assert calculate_balance("125.50", credit="40.25", payment="15.75") == Decimal(
        "150.00"
    )


def test_calculate_balance_supports_credit_or_payment_only():
    assert calculate_balance("100", credit="25") == Decimal("125")
    assert calculate_balance("100", payment="25") == Decimal("75")


@pytest.mark.parametrize(
    ("previous_balance", "credit", "payment"),
    [("-1", "0", "0"), ("0", "-1", "0"), ("0", "0", "-1")],
)
def test_calculate_balance_rejects_negative_amounts(
    previous_balance, credit, payment
):
    with pytest.raises(ValueError, match="cannot be negative"):
        calculate_balance(previous_balance, credit, payment)


def test_calculate_balance_rejects_invalid_amounts():
    with pytest.raises(ValueError, match="valid numbers"):
        calculate_balance("not-a-number")
