"""OpenAlex scholarly works search wrapper.

Native async httpx implementation (same pattern as the other tools/ modules).
"""

import logging

import httpx

import telemetry

logger = logging.getLogger("novu.openalex")

_BASE = "https://api.openalex.org"
_TIMEOUT = 15.0
_MAILTO = "novu-research@example.com"  # polite pool per OpenAlex guidelines


async def search_works(query: str, per_page: int = 8) -> dict:
    """Search OpenAlex works. Returns {count, results: [{id, title, year, cited_by, doi}]} or {error}."""
    q = query.strip()
    if not q:
        return {"error": "Query required"}

    try:
        async with telemetry.track_data_api_call():
            async with httpx.AsyncClient(timeout=_TIMEOUT) as client:
                r = await client.get(
                    f"{_BASE}/works",
                    params={"search": q, "per_page": max(1, min(per_page, 25)), "mailto": _MAILTO},
                )
                r.raise_for_status()
                data = r.json()
    except Exception as e:
        logger.warning("openalex_failed q=%s err=%s", q, e)
        return {"error": str(e)}

    results = [
        {
            "id": (w.get("id") or "").rsplit("/", 1)[-1],
            "title": w.get("title"),
            "year": w.get("publication_year"),
            "cited_by": w.get("cited_by_count"),
            "doi": w.get("doi"),
        }
        for w in (data.get("results") or [])
    ]
    logger.info("openalex_hit q=%s returned=%d", q[:40], len(results))
    return {"count": (data.get("meta") or {}).get("count"), "results": results}
