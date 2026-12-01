from alembic import context
from app.db import engine
from app.models import Base


def run_migrations() -> None:
    options = {"target_metadata": Base.metadata, "compare_type": True}
    if context.is_offline_mode():
        context.configure(
            url=engine.url.render_as_string(hide_password=False), literal_binds=True, **options
        )
        with context.begin_transaction():
            context.run_migrations()
        return
    with engine.connect() as connection:
        context.configure(connection=connection, **options)
        with context.begin_transaction():
            context.run_migrations()


run_migrations()
