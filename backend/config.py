"""Application configuration."""

from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Application settings loaded from environment variables."""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    database_url: str = "sqlite:///./data/auto_fractal.db"
    outputs_dir: Path = Path("./outputs")
    cors_origins: list[str] = ["http://localhost:5173", "http://127.0.0.1:5173"]

    @property
    def outputs_path(self) -> Path:
        """Return the resolved outputs directory."""
        path = Path(self.outputs_dir)
        path.mkdir(parents=True, exist_ok=True)
        return path


settings = Settings()
