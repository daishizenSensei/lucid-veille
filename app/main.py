from __future__ import annotations

from datetime import datetime, timezone
from typing import Any

from fastapi import FastAPI, Header, HTTPException
from pydantic import BaseModel, Field

app = FastAPI(title="Lucid Veille API", version="0.5.0")

TENANT_ID = "personal"
ADMIN_API_KEY = "change-me"

SOURCES: list[dict[str, Any]] = []
ITEMS: list[dict[str, Any]] = []
LAST_DIGEST: dict[str, Any] = {
    "tenant_id": TENANT_ID,
    "date": "",
    "markdown": "No digest generated yet.",
    "html": "No digest generated yet.",
}


class RunDailyRequest(BaseModel):
    force: bool = False


class SearchRequest(BaseModel):
    query: str = Field(min_length=1)
    limit: int = Field(default=20, ge=1, le=100)


class SourceCreateRequest(BaseModel):
    url: str
    trust_score: int = Field(default=50, ge=0, le=100)
    enabled: bool = True


def require_admin(x_api_key: str | None) -> None:
    if x_api_key != ADMIN_API_KEY:
        raise HTTPException(status_code=401, detail="Invalid admin API key")


@app.get("/health")
def health() -> dict[str, Any]:
    return {"ok": True, "service": "veille-api", "tenant_id": TENANT_ID}


@app.post("/v1/veille/sources")
def create_source(
    payload: SourceCreateRequest,
    x_api_key: str | None = Header(default=None),
) -> dict[str, Any]:
    require_admin(x_api_key)
    row = {
        "id": len(SOURCES) + 1,
        "url": payload.url,
        "trust_score": payload.trust_score,
        "enabled": payload.enabled,
    }
    SOURCES.append(row)
    return row


@app.get("/v1/veille/sources")
def list_sources(x_api_key: str | None = Header(default=None)) -> dict[str, Any]:
    require_admin(x_api_key)
    return {"tenant_id": TENANT_ID, "sources": SOURCES}


@app.post("/v1/veille/run_daily")
def run_daily(payload: RunDailyRequest | None = None) -> dict[str, Any]:
    global LAST_DIGEST

    created = 0
    for s in SOURCES:
        if not s.get("enabled", True):
            continue

        canonical = s["url"]
        exists = any(i["canonical_url"] == canonical for i in ITEMS)
        if not exists:
            ITEMS.append(
                {
                    "id": len(ITEMS) + 1,
                    "canonical_url": canonical,
                    "title": f"Update from {canonical}",
                    "body": f"Stub content from {canonical}",
                    "source": canonical,
                    "published_at": datetime.now(timezone.utc).isoformat(),
                }
            )
            created += 1

    lines = [f"- {i['title']}" for i in ITEMS[:10]]
    digest_date = datetime.now(timezone.utc).date().isoformat()

    if lines:
        markdown = "# Veille Digest\n\n" + "\n".join(lines)
        html = "<h1>Veille Digest</h1>" + "".join(f"<p>{line}</p>" for line in lines)
    else:
        markdown = "# Veille Digest\n\nNo enabled sources yet."
        html = "<h1>Veille Digest</h1><p>No enabled sources yet.</p>"

    LAST_DIGEST = {
        "tenant_id": TENANT_ID,
        "date": digest_date,
        "markdown": markdown,
        "html": html,
    }

    return {
        "queued": True,
        "tenant_id": TENANT_ID,
        "force": bool(payload.force) if payload else False,
        "items_created": created,
        "sources_considered": len(SOURCES),
        "digest_date": digest_date,
    }


@app.get("/v1/veille/digest/latest")
def digest_latest() -> dict[str, Any]:
    return LAST_DIGEST


@app.post("/v1/veille/search")
def search(payload: SearchRequest) -> dict[str, Any]:
    q = payload.query.lower()
    out = [
        i
        for i in ITEMS
        if q in i.get("title", "").lower() or q in i.get("body", "").lower()
    ]
    out = out[: payload.limit]

    return {
        "tenant_id": TENANT_ID,
        "query": payload.query,
        "items": out,
        "total": len(out),
    }
