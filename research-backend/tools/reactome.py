"""Reactome pathway lookup wrapper.

Native async httpx implementation (same pattern as the other tools/ modules).
"""

import logging
import re

import httpx

import telemetry

logger = logging.getLogger("novu.reactome")

_BASE = "https://reactome.org/ContentService"
_TIMEOUT = 15.0
_TAG_RE = re.compile(r"<[^>]+>")  # strip the <span class="highlighting"> markup


async def find_pathways(genes: list[str], species: str = "Homo sapiens") -> dict:
    """Search Reactome pathways for a list of genes.

    Returns {pathways: [{gene, id, name}], count} or {error}.
    """
    ids = [g.strip() for g in genes if g.strip()]
    if not ids:
        return {"error": "At least one gene required"}

    pathways: list[dict] = []
    try:
        async with telemetry.track_data_api_call():
            async with httpx.AsyncClient(timeout=_TIMEOUT) as client:
                for g in ids[:5]:  # cap the number of genes queried
                    r = await client.get(
                        f"{_BASE}/search/query",
                        params={"query": g, "species": species, "types": "Pathway", "cluster": "true"},
                    )
                    if r.status_code == 404:
                        continue  # no pathways for this gene
                    r.raise_for_status()
                    for grp in r.json().get("results") or []:
                        for e in (grp.get("entries") or [])[:3]:
                            pathways.append({
                                "gene": g,
                                "id": e.get("stId"),
                                "name": _TAG_RE.sub("", e.get("name") or ""),
                            })
    except Exception as e:
        logger.warning("reactome_failed genes=%s err=%s", ids, e)
        return {"error": str(e)}

    logger.info("reactome_hit genes=%s pathways=%d", ids, len(pathways))
    return {"pathways": pathways, "count": len(pathways)}
