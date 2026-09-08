from datetime import datetime, timezone
from enum import Enum
from typing import Optional
from uuid import uuid4

from pydantic import BaseModel, Field

class TransactionStatus(str, Enum):
    pending = "PENDING"
    paid = "PAID"

class Transaction(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid4()))
    item: Optional[str] = None
    quantity: Optional[int] = None
    amount: float
    unit_price: Optional[float] = None
    timestamp: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    status: TransactionStatus = TransactionStatus.pending
    raw_text: str
    confidence: Optional[float] = None
    customer: Optional[str] = None

    def age_seconds(self, when: Optional[datetime] = None) -> float:
        now = when or datetime.now(timezone.utc)
        return (now - self.timestamp).total_seconds()

class TextCommand(BaseModel):
    text: str
    confidence: float = 1.0

class PaymentEvent(BaseModel):
    direction: str
    amount: float
    timestamp: datetime
