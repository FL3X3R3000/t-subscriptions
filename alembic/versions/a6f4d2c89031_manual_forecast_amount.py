"""Store user-entered forecast amounts separately from detected prices."""

import sqlalchemy as sa

from alembic import op

revision = "a6f4d2c89031"
down_revision = "12dae013beef"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("subscription_series", sa.Column("manual_forecast_minor", sa.BigInteger()))
    op.add_column("series_decision_events", sa.Column("forecast_amount_minor", sa.BigInteger()))


def downgrade() -> None:
    op.drop_column("series_decision_events", "forecast_amount_minor")
    op.drop_column("subscription_series", "manual_forecast_minor")
