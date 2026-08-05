"""OpenFDA drug label lookup wrapper.

Native async httpx implementation (same pattern as the other tools/ modules).
"""

import logging

import httpx

import telemetry

logger = logging.getLogger("novu.openfda")

_BASE = "https://api.fda.gov"
_TIMEOUT = 15.0


async def drug_label(drug: str) -> dict:
    """Look up an FDA drug label by generic name.

    Returns {brand, generic, route, purpose, indications, warnings} or {error}.
    """
    q = drug.strip()
    if not q:
        return {"error": "Drug name required"}

    try:
        async with telemetry.track_data_api_call():
            async with httpx.AsyncClient(timeout=_TIMEOUT) as client:
                r = await client.get(
                    f"{_BASE}/drug/label.json",
                    params={"search": f"openfda.generic_name:{q}", "limit": 1},
                )
                if r.status_code == 404:
                    return {"error": f"No FDA label for '{q}'"}
                r.raise_for_status()
                data = r.json()
    except httpx.HTTPStatusError as e:
        if e.response.status_code == 404:
            return {"error": f"No FDA label for '{q}'"}
        logger.warning("openfda_http_error q=%s status=%s", q, e.response.status_code)
        return {"error": f"OpenFDA HTTP {e.response.status_code}"}
    except Exception as e:
        logger.warning("openfda_failed q=%s err=%s", q, e)
        return {"error": str(e)}

    results = data.get("results") or []
    if not results:
        return {"error": f"No FDA label for '{q}'"}
    rec = results[0]
    of = rec.get("openfda") or {}

    def _first(field: str) -> str | None:
        v = rec.get(field) or []
        return v[0] if v else None

    return {
        "brand": (of.get("brand_name") or [None])[0],
        "generic": (of.get("generic_name") or [None])[0],
        "route": (of.get("route") or [None])[0],
        "purpose": (_first("purpose") or "")[:300] or None,
        "indications": (_first("indications_and_usage") or "")[:400] or None,
        "warnings": (_first("warnings") or "")[:300] or None,
    }
