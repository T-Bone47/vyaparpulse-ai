from datetime import datetime, timedelta, timezone
from typing import Optional

from fastapi import HTTPException
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app import models, schemas
from app.config import DEFAULT_MERCHANT_ID
from app.models import utcnow


# ------------------------------ Transactions ---------------------------------

def create_transaction(db: Session, payload: schemas.TransactionCreate) -> models.Transaction:
    fields = {
        "merchant_id": payload.merchant_id or DEFAULT_MERCHANT_ID,
        "customer_name": payload.customer_name,
        "item": payload.item,
        "quantity": payload.quantity,
        "items": [i.model_dump() for i in payload.items or []],
        "method": payload.method,
        "amount": payload.amount,
    }
    created = payload.created_at or utcnow()
    txn = models.Transaction(
        transaction_id=payload.transaction_id or models._uuid(),
        created_at=created, **fields,
    )
    if payload.method == "cash":
        txn.status = "PAID"
        txn.paid_at = created
        txn.payment = models.Payment(
            merchant_id=txn.merchant_id, type="CREDIT", kind="cash", amount=txn.amount,
            timestamp=created, processed=True, matched=True,
        )
    db.add(txn)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        if not payload.transaction_id:
            raise
        existing = db.get(models.Transaction, payload.transaction_id)
        if existing is None:
            raise
        # A legacy bill can round-trip through the item's modern display form.
        # The validated line still has to match its name, quantity and total.
        if not existing.items and len(fields["items"]) == 1:
            fields["items"] = []
            if not existing.customer_name and fields["customer_name"] == "Walk-in customer":
                fields["customer_name"] = existing.customer_name
        if any(getattr(existing, key) != value for key, value in fields.items()):
            raise HTTPException(409, "Transaction ID already used for another bill")
        return existing
    db.refresh(txn)
    return txn


def get_transactions(db: Session, merchant_id: str, status: Optional[str] = None,
                      limit: Optional[int] = 100, offset: int = 0):
    query = db.query(models.Transaction).filter(models.Transaction.merchant_id == merchant_id)
    if status:
        query = query.filter(models.Transaction.status == status.upper())
    return (
        query.order_by(models.Transaction.created_at.desc())
        .offset(offset)
        .limit(limit)
        .all()
    )


def get_transaction(db: Session, transaction_id: str, merchant_id: str) -> Optional[models.Transaction]:
    return db.query(models.Transaction).filter(
        models.Transaction.transaction_id == transaction_id,
        models.Transaction.merchant_id == merchant_id,
    ).first()


def get_todays_transactions(db: Session, merchant_id: str):
    today = utcnow().date()
    start = datetime.combine(today, datetime.min.time(), tzinfo=timezone.utc)
    end = datetime.combine(today, datetime.max.time(), tzinfo=timezone.utc)
    return (
        db.query(models.Transaction)
        .filter(
            models.Transaction.merchant_id == merchant_id,
            models.Transaction.created_at >= start,
            models.Transaction.created_at <= end,
        )
        .all()
    )


# -------------------------------- Payments -----------------------------------

def get_payments(db: Session, merchant_id: str, limit: Optional[int] = 100, offset: int = 0):
    return (
        db.query(models.Payment)
        .filter(models.Payment.merchant_id == merchant_id)
        .order_by(models.Payment.received_at.desc())
        .offset(offset)
        .limit(limit)
        .all()
    )


# -------------------------------- Insights ----------------------------------

def get_insights_data(db: Session, merchant_id: str, days: int = 7):
    """
    Returns (current_period_transactions, previous_period_transactions) for
    the last `days` calendar days and the `days` before that.
    Used to compute revenue change % and trend arrays.
    """
    now = utcnow()
    period_start = datetime.combine(
        (now - timedelta(days=days - 1)).date(), datetime.min.time(), tzinfo=timezone.utc
    )
    prev_start = datetime.combine(
        (now - timedelta(days=days * 2 - 1)).date(), datetime.min.time(), tzinfo=timezone.utc
    )

    current = (
        db.query(models.Transaction)
        .filter(
            models.Transaction.merchant_id == merchant_id,
            models.Transaction.created_at >= period_start,
        )
        .all()
    )
    previous = (
        db.query(models.Transaction)
        .filter(
            models.Transaction.merchant_id == merchant_id,
            models.Transaction.created_at >= prev_start,
            models.Transaction.created_at < period_start,
        )
        .all()
    )
    return current, previous
