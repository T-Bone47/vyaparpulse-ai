from datetime import timedelta

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app import crud, models, schemas
from app.config import DEFAULT_MERCHANT_ID, MATCH_TIME_WINDOW_SECONDS
from app.database import get_db
from app.models import as_utc, utcnow

router = APIRouter(prefix="/payments", tags=["payments"])


@router.get("", response_model=list[schemas.PaymentOut])
def list_payments(
    merchant_id: str = DEFAULT_MERCHANT_ID,
    limit: int | None = Query(None, ge=1),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    return crud.get_payments(db, merchant_id=merchant_id, limit=limit, offset=offset)


@router.post("", include_in_schema=False)
@router.post("/raw", include_in_schema=False)
@router.patch("/{payment_id}/match", include_in_schema=False)
def retired():
    raise HTTPException(410, "Confirm a specific bill on the device and use /payments/settle")


@router.post("/settle", response_model=schemas.PaymentResult)
def settle(payload: schemas.Settlement, db: Session = Depends(get_db)):
    """Record a client-confirmed outcome. The ledger does not verify bank transfers."""
    merchant = payload.merchant_id or DEFAULT_MERCHANT_ID
    txn = crud.get_transaction(db, payload.transaction_id, merchant)
    if txn is None:
        raise HTTPException(404, "Transaction not found")
    if txn.amount != payload.amount:
        raise HTTPException(409, "Amount differs from the bill total")

    def replay_or_conflict():
        db.rollback()
        current = crud.get_transaction(db, payload.transaction_id, merchant)
        payment = current.payment if current else None
        if (payment and payment.merchant_id == merchant and payment.kind == payload.kind
                and payment.evidence_id == payload.evidence_id):
            return schemas.PaymentResult(
                payment=payment, matched_transaction=current, message="Duplicate confirmation ignored."
            )
        raise HTTPException(409, "Bill already closed or evidence already used")

    if payload.kind == "cash" and txn.method != "credit":
        raise HTTPException(409, "Only a credit bill can receive a cash repayment")
    if txn.status != "PENDING":
        return replay_or_conflict()
    if payload.timestamp > utcnow() + timedelta(seconds=60):
        raise HTTPException(409, "Confirmation is in the future")
    # Compare event times, not arrival time. Offline confirmations may sync later.
    distance = payload.timestamp - as_utc(txn.created_at)
    if payload.kind == "alert":
        if txn.method != "upi" or abs(distance) > timedelta(seconds=MATCH_TIME_WINDOW_SECONDS):
            raise HTTPException(409, "Alert does not correspond to this UPI bill")
    elif distance < -timedelta(seconds=60):
        raise HTTPException(409, "Manual confirmation predates the bill")

    payment = models.Payment(
        merchant_id=merchant, type="CASH" if payload.kind == "cash" else "CREDIT", amount=txn.amount, timestamp=payload.timestamp,
        kind=payload.kind, dedupe_key=payload.evidence_id, processed=True, matched=True,
    )
    db.add(payment)
    try:
        # The unique key claims this evidence. The conditional update claims this
        # bill. Both must succeed together, including when two devices race.
        db.flush()
        changed = db.query(models.Transaction).filter_by(
            transaction_id=payload.transaction_id, merchant_id=merchant, status="PENDING",
        ).update({"status": "PAID", "paid_at": payload.timestamp, "payment_id": payment.payment_id})
        if changed != 1:
            return replay_or_conflict()
        db.commit()
    except IntegrityError:
        return replay_or_conflict()
    db.refresh(txn)
    return schemas.PaymentResult(
        payment=payment, matched_transaction=txn, message="Recorded local payment confirmation."
    )
