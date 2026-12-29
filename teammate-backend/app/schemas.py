from datetime import datetime
from decimal import Decimal, ROUND_HALF_UP
from typing import Annotated, List, Optional, Literal

from pydantic import AfterValidator, BaseModel, Field, ConfigDict, StringConstraints, model_validator

from app.models import as_utc


def validate_rupees(value: float) -> float:
    if round(value, 2) != value:
        raise ValueError("Amounts must be in whole paise")
    return value


Money = Annotated[float, Field(strict=True, gt=0, le=1e12, allow_inf_nan=False), AfterValidator(validate_rupees)]
Quantity = Annotated[float, Field(strict=True, gt=0, le=1e9, allow_inf_nan=False)]
Name = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=256)]
UtcTime = Annotated[datetime, AfterValidator(as_utc)]


class LineItem(BaseModel):
    model_config = ConfigDict(extra="forbid")
    name: Name
    qty: Quantity
    # A spoken total may imply a repeating unit rate (e.g. three for 100).
    unitPrice: float = Field(strict=True, gt=0, le=1e12, allow_inf_nan=False)


class TransactionCreate(BaseModel):
    transaction_id: Optional[Name] = None
    merchant_id: Optional[Name] = None
    customer_name: Optional[str] = None
    item: Optional[Name] = None
    quantity: Quantity = 1
    items: Optional[list[LineItem]] = Field(default=None, min_length=1)
    method: Literal["upi", "cash", "credit"] = "upi"
    amount: Money
    created_at: Optional[UtcTime] = None

    @model_validator(mode="after")
    def check_total(self):
        if self.items:
            total = sum(
                (Decimal(str(i.qty)) * Decimal(str(i.unitPrice))).quantize(
                    Decimal("0.01"), rounding=ROUND_HALF_UP
                )
                for i in self.items
            )
            if total != Decimal(str(self.amount)):
                raise ValueError("Bill amount must match the item total")
            self.item = ", ".join(i.name for i in self.items)
            self.quantity = sum(i.qty for i in self.items)
        elif self.item is None:
            raise ValueError("Provide items or a legacy item")
        return self


class TransactionOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    transaction_id: str
    merchant_id: str
    customer_name: Optional[str] = None
    item: str
    quantity: float
    items: list[LineItem]
    method: str
    amount: float
    created_at: UtcTime
    status: str
    paid_at: Optional[UtcTime] = None
    payment_id: Optional[str] = None
    payment_kind: Optional[str] = None


class TodaySummary(BaseModel):
    date: str
    merchant_id: str
    total_transactions: int
    paid_count: int
    pending_count: int
    total_paid_amount: float
    total_pending_amount: float


class DailyRevenue(BaseModel):
    date: str
    revenue: float
    transaction_count: int


class InsightsSummary(BaseModel):
    merchant_id: str
    period_days: int
    total_revenue: float
    revenue_change_percent: float  # vs previous equivalent period
    collection_rate: float          # paid / total
    pending_amount: float
    transaction_count: int
    top_product: Optional[str] = None
    daily_revenue: List[DailyRevenue]  # last N days, ascending


# ------------------------------ Payments ------------------------------------

class Settlement(BaseModel):
    model_config = ConfigDict(extra="forbid")
    merchant_id: Optional[Name] = None
    transaction_id: Name
    amount: Money
    timestamp: UtcTime
    evidence_id: Annotated[str, StringConstraints(pattern=r"^[0-9a-fA-F]{64}$", to_lower=True)]
    kind: Literal["alert", "manual", "cash"]


class PaymentOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    payment_id: str
    merchant_id: str
    type: str
    amount: float
    timestamp: UtcTime
    kind: Optional[str] = None
    evidence_id: Optional[str] = None
    processed: bool
    matched: bool
    received_at: UtcTime


class PaymentResult(BaseModel):
    payment: PaymentOut
    matched_transaction: TransactionOut
    message: str


# ------------------------------ Intelligence --------------------------------

class IntelligenceForecast(BaseModel):
    next_7_days_revenue: Optional[float] = None
    confidence: Optional[float] = None
    range: Optional[float] = None

class IntelligenceHealth(BaseModel):
    revenue_growth_pct: Optional[float] = None
    payment_collection_rate: Optional[float] = None
    outstanding_ratio: Optional[float] = None
    revenue_volatility_7d: Optional[float] = None
    payment_reliability: Optional[float] = None

class IntelligenceInsights(BaseModel):
    product_demand: dict = Field(default_factory=dict)

class IntelligenceResponse(BaseModel):
    status: str
    forecast: IntelligenceForecast
    health: IntelligenceHealth
    insights: IntelligenceInsights
