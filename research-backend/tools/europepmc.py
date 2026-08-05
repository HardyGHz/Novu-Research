"""Europe PMC literature search wrapper.

Native async httpx implementation (same pattern as the other tools/ modules).
"""

import logging

import httpx

import telemetry

logger = logging.getLogger("novu.europepmc")

_BASE = "https://www.ebi.ac.uk/europepmc/webservices/rest"
_TIMEOUT = 15.0


async def search(query: str, page_size: int = 10) -> dict:
    """Search Europe PMC.

    Returns {hit_count, results: [{id, source, title, authors, journal, year, doi}]}
    or {error}.
    """
    q = query.strip()
    if not q:
        return {"error": "Query required"}

    try:
        async with telemetry.track_data_api_call():
            async with httpx.AsyncClient(timeout=_TIMEOUT) as client:
                r = await client.get(
                    f"{_BASE}/search",
                    params={
                        "query": q,
                        "format": "json",
                        "pageSize": max(1, min(page_size, 25)),
                        "resultType": "lite",
                    },
                )
                r.raise_for_status()
                data = r.json()
    except Exception as e:
        logger.warning("europepmc_failed q=%s err=%s", q, e)
        return {"error": str(e)}

    raw = (data.get("resultList") or {}).get("result") or []
    results = [
        {
            "id": item.get("id"),
            "source": item.get("source"),
            "title": item.get("title"),
            "authors": item.get("authorString"),
            "journal": item.get("journalTitle"),
            "year": item.get("pubYear"),
            "doi": item.get("doi"),
        }
        for item in raw
    ]
    logger.info("europepmc_hit q=%s hits=%s returned=%d", q[:40], data.get("hitCount"), len(results))
    return {"hit_count": data.get("hitCount"), "results": results}
