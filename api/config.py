import os
from typing import Optional
from pydantic_settings import BaseSettings, SettingsConfigDict

class Settings(BaseSettings):
    MONGODB_URL: str
    DATABASE_NAME: str = "pavilion_db"
    PORT: int = 8000
    HOST: str = "0.0.0.0"
    MONGODB_ALLOW_INVALID_CERTS: bool = False
    ELEVENLABS_API_KEY: Optional[str] = None
    WEBHOOK_SECRET: Optional[str] = None


    model_config = SettingsConfigDict(
        env_file=os.path.join(os.path.dirname(__file__), ".env"),
        env_file_encoding="utf-8",
        extra="ignore"
    )

settings = Settings()
