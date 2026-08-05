"""ChEMBL compound / target lookup wrapper.

Native async httpx implementation (same pattern as the other tools/ modules).
"""

import logging

import httpx

import telemetry

logger = logging.getLogger("novu.chembl")

_BASE = "https://www.ebi.ac.uk/chembl/api/data"
_TIMEOUT = 15.0


async def lookup_molecule(query: str) -> dict:
    """Look up a molecule by ChEMBL ID (e.g. 'CHEMBL25') or by name search.

    Returns {chembl_id, name, max_phase, molecule_type, mw, formula} or {error}.
    """
    q = query.strip()
    if not q:
        return {"error": "Compound or ChEMBL ID required"}
    is_id = q.upper().startswith("CHEMBL")

    try:
        async with telemetry.track_data_api_call():
            async with httpx.AsyncClient(timeout=_TIMEOUT) as client:
                if is_id:
                    r = await client.get(f"{_BASE}/molecule/{q.upper()}", params={"format": "json"})
                    r.raise_for_status()
                    m = r.json()
                else:
                    r = await client.get(
                        f"{_BASE}/molecule/search",
                        params={"q": q, "format": "json", "limit": 1},
                    )
                    r.raise_for_status()
                    molecules = r.json().get("molecules") or []
                    if not molecules:
                        return {"error": f"No ChEMBL molecule for '{q}'"}
                    m = molecules[0]
    except httpx.HTTPStatusError as e:
        if e.response.status_code == 404:
            return {"error": f"No ChEMBL molecule for '{q}'"}
        logger.warning("chembl_http_error q=%s status=%s", q, e.response.status_code)
        return {"error": f"ChEMBL HTTP {e.response.status_code}"}
    except Exception as e:
        logger.warning("chembl_failed q=%s err=%s", q, e)
        return {"error": str(e)}

    props = m.get("molecule_properties") or {}
    logger.info("chembl_hit q=%s -> %s", q, m.get("molecule_chembl_id"))
    return {
        "chembl_id": m.get("molecule_chembl_id"),
        "name": m.get("pref_name"),
        "max_phase": m.get("max_phase"),
        "molecule_type": m.get("molecule_type"),
        "mw": props.get("full_mwt"),
        "formula": props.get("full_molformula"),
    }
