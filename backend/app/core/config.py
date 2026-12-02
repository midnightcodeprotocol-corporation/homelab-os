"""Application configuration via environment variables with safe defaults."""
from pathlib import Path
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Core Homelab OS backend settings."""

    model_config = SettingsConfigDict(
        env_prefix="HOMELAB_",
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_name: str = "Homelab OS"
    app_version: str = "2.0.0-alpha.1"
    environment: str = "development"
    timezone: str = "Asia/Jakarta"
    data_dir: Path = Path("./data")
    static_dir: Path | None = None
    database_url: str | None = None
    secret_key: str | None = None
    bootstrap_token: str | None = None
    session_ttl_hours: int = 24 * 14
    setup_token_ttl_minutes: int = 30
    cookie_secure: bool = False
    oidc_enabled: bool = False
    oidc_provider_name: str = "Pocket ID"
    oidc_issuer_url: str = ""
    oidc_client_id: str = ""
    oidc_client_secret: str = ""
    oidc_redirect_uri: str = ""
    oidc_auto_create_role: str = "viewer"
    cors_origins: list[str] = ["http://localhost:5173", "http://127.0.0.1:5173"]

    @property
    def resolved_database_url(self) -> str:
        """Return configured database URL or default to local SQLite in data_dir."""
        if self.database_url:
            return self.database_url
        db_path = self.data_dir.resolve() / "homelab_os.db"
        return f"sqlite:///{db_path.as_posix()}"


settings = Settings()
