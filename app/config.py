from pathlib import Path
from zoneinfo import ZoneInfo

from pydantic_settings import BaseSettings, SettingsConfigDict
from sqlalchemy import URL


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    database_url: str | None = None
    database_host: str = "127.0.0.1"
    database_port: int = 5432
    postgres_user: str = "subscriptions"
    postgres_password: str = "subscriptions"
    postgres_db: str = "t-subscriptions"
    redis_url: str | None = None
    calendar_timezone: str = "Asia/Omsk"
    cors_origins: str = (
        "http://localhost:5173,http://127.0.0.1:5173,http://localhost:3000,http://127.0.0.1:3000"
    )
    demo_snapshot_path: Path = Path(__file__).resolve().parents[1] / "demo" / "operations.csv"
    worker_poll_seconds: float = 2
    session_days: int = 30

    @property
    def sqlalchemy_url(self) -> str | URL:
        return self.database_url or URL.create(
            "postgresql+psycopg",
            username=self.postgres_user,
            password=self.postgres_password,
            host=self.database_host,
            port=self.database_port,
            database=self.postgres_db,
        )


settings = Settings()
calendar_zone = ZoneInfo(settings.calendar_timezone)
