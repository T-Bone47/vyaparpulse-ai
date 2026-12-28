from app import models
from app.models import as_utc, utcnow


def is_stale(transaction: models.Transaction, after_minutes: int) -> bool:
    """True if a PENDING transaction has been unmatched for longer than the threshold."""
    if transaction.status != "PENDING":
        return False
    return (utcnow() - as_utc(transaction.created_at)).total_seconds() >= after_minutes * 60
