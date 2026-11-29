from decimal import Decimal, InvalidOperation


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
