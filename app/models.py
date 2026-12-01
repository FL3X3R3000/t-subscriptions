from datetime import date, datetime
from typing import Any
from uuid import UUID, uuid4

from sqlalchemy import (
    JSON,
    BigInteger,
    Boolean,
    CheckConstraint,
    Date,
    DateTime,
    ForeignKey,
    ForeignKeyConstraint,
    Index,
    Integer,
    String,
    Text,
    UniqueConstraint,
    Uuid,
    func,
)
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column


class Base(DeclarativeBase):
    pass


class User(Base):
    __tablename__ = "users"

    id: Mapped[UUID] = mapped_column(Uuid, primary_key=True, default=uuid4)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class DemoSession(Base):
    __tablename__ = "demo_sessions"

    token_hash: Mapped[str] = mapped_column(String(64), primary_key=True)
    user_id: Mapped[UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))


class Transaction(Base):
    __tablename__ = "transactions"
    __table_args__ = (
        UniqueConstraint(
            "user_id", "source", "external_id", name="uq_transactions_user_source_external_id"
        ),
        UniqueConstraint("user_id", "id", name="uq_transactions_owner_id"),
        ForeignKeyConstraint(
            ["user_id", "refund_of_id"],
            ["transactions.user_id", "transactions.id"],
            name="fk_transactions_refund_owner",
        ),
    )

    id: Mapped[UUID] = mapped_column(Uuid, primary_key=True, default=uuid4)
    user_id: Mapped[UUID] = mapped_column(ForeignKey("users.id"))
    source: Mapped[str] = mapped_column(String)
    external_id: Mapped[str] = mapped_column(String)
    transaction_date: Mapped[date] = mapped_column(Date)
    amount_minor: Mapped[int] = mapped_column(BigInteger)
    merchant_name: Mapped[str | None] = mapped_column(String)
    mcc_code: Mapped[str | None] = mapped_column(String)
    description: Mapped[str | None] = mapped_column(String)
    service_key: Mapped[str | None] = mapped_column(String)
    refund_of_id: Mapped[UUID | None] = mapped_column(Uuid)
    auto_renewal: Mapped[bool] = mapped_column(Boolean, server_default="false")


class ScanSettings(Base):
    __tablename__ = "scan_settings"

    user_id: Mapped[UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), primary_key=True
    )
    mode: Mapped[str] = mapped_column(String(16), default="on_open")
    active_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    next_run_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), index=True)


class SourceState(Base):
    __tablename__ = "source_sync_state"

    user_id: Mapped[UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), primary_key=True
    )
    coverage_start: Mapped[date | None] = mapped_column(Date)
    coverage_end: Mapped[date | None] = mapped_column(Date)
    adapter: Mapped[str | None] = mapped_column(String(16))
    snapshot_version: Mapped[int] = mapped_column(Integer, default=0)
    snapshot_digest: Mapped[str | None] = mapped_column(String(64))
    input_version: Mapped[int] = mapped_column(Integer, default=0)
    decisions_version: Mapped[int] = mapped_column(Integer, default=0)
    published_input_version: Mapped[int | None] = mapped_column(Integer)
    synced_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    published_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class Series(Base):
    __tablename__ = "subscription_series"
    __table_args__ = (
        UniqueConstraint("user_id", "id", name="uq_series_owner_id"),
        Index("ix_series_owner_merchant", "user_id", "merchant_key"),
    )

    id: Mapped[UUID] = mapped_column(Uuid, primary_key=True, default=uuid4)
    user_id: Mapped[UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    merchant_key: Mapped[str] = mapped_column(String)
    merchant_name: Mapped[str] = mapped_column(String)
    service_key: Mapped[str | None] = mapped_column(String)
    period: Mapped[str] = mapped_column(String(16))
    anchor: Mapped[int] = mapped_column(Integer)
    decision: Mapped[str] = mapped_column(String(16), default="pending")
    hidden: Mapped[bool] = mapped_column(Boolean, default=False)
    active: Mapped[bool] = mapped_column(Boolean, default=True)
    eligible: Mapped[bool] = mapped_column(Boolean, default=True)
    missed_windows: Mapped[int] = mapped_column(Integer, default=0)
    nickname: Mapped[str | None] = mapped_column(String(80))
    classification: Mapped[str | None] = mapped_column(String(16))
    regularity_score: Mapped[int | None] = mapped_column(Integer)
    subscription_score: Mapped[int] = mapped_column(Integer, default=0)
    reasons: Mapped[list[dict[str, Any]]] = mapped_column(JSON, default=list)
    price_kind: Mapped[str] = mapped_column(String(16), default="unknown")
    price_minor: Mapped[int | None] = mapped_column(BigInteger)
    manual_forecast_minor: Mapped[int | None] = mapped_column(BigInteger)
    price_pending: Mapped[bool] = mapped_column(Boolean, default=False)
    possible_setup_minor: Mapped[int | None] = mapped_column(BigInteger)
    last_window: Mapped[date | None] = mapped_column(Date)
    next_window: Mapped[date | None] = mapped_column(Date)
    version: Mapped[int] = mapped_column(Integer, default=1)


class SeriesTransaction(Base):
    __tablename__ = "series_transactions"
    __table_args__ = (
        ForeignKeyConstraint(
            ["user_id", "series_id"],
            ["subscription_series.user_id", "subscription_series.id"],
            ondelete="CASCADE",
        ),
        ForeignKeyConstraint(
            ["user_id", "transaction_id"],
            ["transactions.user_id", "transactions.id"],
            ondelete="CASCADE",
        ),
        UniqueConstraint("series_id", "expected_on", name="uq_series_transaction_window"),
    )

    transaction_id: Mapped[UUID] = mapped_column(Uuid, primary_key=True)
    user_id: Mapped[UUID] = mapped_column(Uuid)
    series_id: Mapped[UUID] = mapped_column(Uuid)
    expected_on: Mapped[date] = mapped_column(Date)
    amount_minor: Mapped[int] = mapped_column(BigInteger)
    booked_on: Mapped[date] = mapped_column(Date)


class DecisionEvent(Base):
    __tablename__ = "series_decision_events"
    __table_args__ = (
        ForeignKeyConstraint(
            ["user_id", "series_id"],
            ["subscription_series.user_id", "subscription_series.id"],
            ondelete="CASCADE",
        ),
        UniqueConstraint("series_id", "version", name="uq_decision_series_version"),
    )

    id: Mapped[UUID] = mapped_column(Uuid, primary_key=True, default=uuid4)
    user_id: Mapped[UUID] = mapped_column(Uuid)
    series_id: Mapped[UUID] = mapped_column(Uuid)
    action: Mapped[str] = mapped_column(String(20))
    name: Mapped[str | None] = mapped_column(String(80))
    version: Mapped[int] = mapped_column(Integer)
    forecast_amount_minor: Mapped[int | None] = mapped_column(BigInteger)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class PriceSegment(Base):
    __tablename__ = "series_price_segments"
    __table_args__ = (
        ForeignKeyConstraint(
            ["user_id", "series_id"],
            ["subscription_series.user_id", "subscription_series.id"],
            ondelete="CASCADE",
        ),
    )

    series_id: Mapped[UUID] = mapped_column(Uuid, primary_key=True)
    starts_on: Mapped[date] = mapped_column(Date, primary_key=True)
    user_id: Mapped[UUID] = mapped_column(Uuid)
    amount_minor: Mapped[int] = mapped_column(BigInteger)


class Job(Base):
    __tablename__ = "engine_jobs"
    __table_args__ = (
        Index("ix_engine_jobs_claim", "status", "available_at"),
        CheckConstraint("attempts >= 0", name="ck_engine_attempts"),
    )

    id: Mapped[UUID] = mapped_column(Uuid, primary_key=True, default=uuid4)
    user_id: Mapped[UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    kind: Mapped[str] = mapped_column(String(16))
    trigger: Mapped[str] = mapped_column(String(20))
    status: Mapped[str] = mapped_column(String(16), default="queued")
    parent_id: Mapped[UUID | None] = mapped_column(ForeignKey("engine_jobs.id"))
    input_version: Mapped[int | None] = mapped_column(Integer)
    payload: Mapped[dict[str, Any] | None] = mapped_column(JSON)
    attempts: Mapped[int] = mapped_column(Integer, default=0)
    available_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    lease_until: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    lease_token: Mapped[UUID | None] = mapped_column(Uuid)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    finished_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    error_code: Mapped[str | None] = mapped_column(String(48))
    error_message: Mapped[str | None] = mapped_column(Text)
    error_details: Mapped[dict[str, Any] | None] = mapped_column(JSON)


class RequestReceipt(Base):
    __tablename__ = "request_receipts"

    user_id: Mapped[UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), primary_key=True
    )
    key: Mapped[str] = mapped_column(String(128), primary_key=True)
    request_hash: Mapped[str] = mapped_column(String(64))
    result: Mapped[dict[str, Any]] = mapped_column(JSON)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class SeriesRefund(Base):
    __tablename__ = "series_refunds"
    __table_args__ = (
        ForeignKeyConstraint(
            ["user_id", "series_id"],
            ["subscription_series.user_id", "subscription_series.id"],
            ondelete="CASCADE",
        ),
        ForeignKeyConstraint(
            ["user_id", "transaction_id"],
            ["transactions.user_id", "transactions.id"],
            ondelete="CASCADE",
        ),
        ForeignKeyConstraint(
            ["user_id", "charge_id"],
            ["transactions.user_id", "transactions.id"],
            ondelete="CASCADE",
        ),
    )

    transaction_id: Mapped[UUID] = mapped_column(Uuid, primary_key=True)
    user_id: Mapped[UUID] = mapped_column(Uuid)
    series_id: Mapped[UUID] = mapped_column(Uuid)
    charge_id: Mapped[UUID] = mapped_column(Uuid)
    amount_minor: Mapped[int] = mapped_column(BigInteger)
    booked_on: Mapped[date] = mapped_column(Date)
