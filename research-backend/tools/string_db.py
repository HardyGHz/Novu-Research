"""STRING protein-protein interaction network wrapper.

Native async httpx implementation (same pattern as the other tools/ modules).
"""

import logging

import httpx

import telemetry

logger = logging.getLogger("novu.string")

_BASE = "https://string-db.org/api"
_TIMEOUT = 15.0
_HUMAN = "9606"


async def interaction_network(
    proteins: list[str],
    min_confidence: float = 0.7,
    species: str = _HUMAN,
) -> dict:
    """Fetch the STRING interaction network for a list of proteins.

    `min_confidence` is 0-1 (STRING's required_score is 0-1000).
    Returns {pairs: [{a, b, score}], count} or {error}.
    """
    ids = [p.strip() for p in proteins if p.strip()]
    if not ids:
        return {"error": "At least one protein required"}
    required = int(max(0.0, min(1.0, min_confidence)) * 1000)
    identifiers = "\r".join(ids)  # STRING wants CR-separated identifiers

    try:
        async with telemetry.track_data_api_call():
            async with httpx.AsyncClient(timeout=_TIMEOUT) as client:
                r = await client.get(
                    f"{_BASE}/json/network",
                    params={"identifiers": identifiers, "species": species, "required_score": required},
                )
                r.raise_for_status()
                data = r.json()
    except Exception as e:
        logger.warning("string_failed proteins=%s err=%s", ids, e)
        return {"error": str(e)}

    if isinstance(data, dict) and data.get("Error"):
        return {"error": data.get("ErrorMessage") or "STRING error"}

    pairs = []
    seen = set()
    for row in data if isinstance(data, list) else []:
        a, b, score = row.get("preferredName_A"), row.get("preferredName_B"), row.get("score")
        key = tuple(sorted([a or "", b or ""]))
        if key in seen:
            continue
        seen.add(key)
        pairs.append({"a": a, "b": b, "score": score})
    pairs.sort(key=lambda p: p.get("score") or 0, reverse=True)
    logger.info("string_hit proteins=%s pairs=%d", ids, len(pairs))
    return {"pairs": pairs, "count": len(pairs)}
