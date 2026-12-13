from typing import Annotated

from fastapi import Depends, FastAPI

from app.core.config import Settings, get_settings
from app.core.security import require_service_token

app = FastAPI(title="SkillBridge NLP", version=get_settings().version)


@app.get("/health")
def health(settings: Annotated[Settings, Depends(get_settings)]) -> dict[str, str]:
    return {"status": "ok", "service": settings.service_name, "version": settings.version}


@app.get("/internal/ping", dependencies=[Depends(require_service_token)])
def internal_ping() -> dict[str, str]:
    return {"status": "ok"}
