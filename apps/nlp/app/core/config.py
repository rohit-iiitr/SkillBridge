from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file="../../.env", extra="ignore")

    service_name: str = "nlp"
    version: str = "0.1.0"
    nlp_service_token: str = "change-me-shared-service-token"


@lru_cache
def get_settings() -> Settings:
    return Settings()
