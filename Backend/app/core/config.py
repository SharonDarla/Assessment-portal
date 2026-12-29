"""Application settings loaded from environment and .env."""
from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Runtime configuration."""

    database_url: str = "postgresql+psycopg2://postgres:postgres@localhost:5432/college_portal"
    registration_open: bool = True
    exam_title: str = "Campus Recruitment Examination"
    exam_id: int = 1

    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")


@lru_cache
def get_settings() -> Settings:
    """Return cached application settings."""
    return Settings()
