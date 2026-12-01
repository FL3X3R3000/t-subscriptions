"""Create transactions."""

import sqlalchemy as sa

from alembic import op

revision = "db9cb29d5260"
down_revision = "7c3ff5774aac"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "transactions",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("user_id", sa.Uuid(), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("source", sa.String(), nullable=False),
        sa.Column("external_id", sa.String(), nullable=False),
        sa.Column("transaction_date", sa.Date(), nullable=False),
        sa.Column("amount_minor", sa.BigInteger(), nullable=False),
        sa.Column("merchant_name", sa.String()),
        sa.Column("mcc_code", sa.String()),
        sa.Column("description", sa.String()),
        sa.UniqueConstraint(
            "user_id", "source", "external_id", name="uq_transactions_user_source_external_id"
        ),
    )


def downgrade() -> None:
    op.drop_table("transactions")
