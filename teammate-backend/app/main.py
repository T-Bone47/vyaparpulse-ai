from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.exception_handlers import request_validation_exception_handler
from fastapi.responses import JSONResponse
from fastapi.middleware.cors import CORSMiddleware

from sqlalchemy import inspect

from app.database import Base, engine
from app.routers import transactions, payments, saksham

Base.metadata.create_all(bind=engine)

# create_all does not add columns when upgrading an existing prototype ledger.
with engine.begin() as conn:
    inspector = inspect(conn)
    for table, column, definition in [
        ("transactions", "items", "JSON NOT NULL DEFAULT '[]'"),
        ("transactions", "method", "VARCHAR NOT NULL DEFAULT 'upi'"),
        ("payments", "kind", "VARCHAR"),
    ]:
        if column not in {c["name"] for c in inspector.get_columns(table)}:
            conn.exec_driver_sql(f"ALTER TABLE {table} ADD COLUMN {column} {definition}")

app = FastAPI(
    title="Vigil ledger and merchant intelligence",
    description=(
        "VyaparPulse captures what happened. "
        "SAKSHAM understands what it means — and what the merchant should do next. "
        "Endpoints: /transactions (ledger + ML bridge), /payments (local payment confirmations), "
        "/saksham (economic intelligence: products, inventory, invoices, memory)."
    ),
    version="2.0.0",
)

# Wide-open CORS for local dev — tighten (specific origins) before production.
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.exception_handler(RequestValidationError)
async def validation_error(request: Request, exc: RequestValidationError):
    # Pydantic includes the rejected input in errors, even raw bank messages
    # accidentally sent by an obsolete client.
    if request.url.path == "/payments/settle":
        return JSONResponse(status_code=422, content={"detail": "Invalid payment confirmation"})
    return await request_validation_exception_handler(request, exc)


app.include_router(transactions.router)
app.include_router(payments.router)
app.include_router(saksham.router)


@app.get("/health", tags=["health"])
def health_check():
    return {"status": "ok", "version": "vigil-2.0"}
