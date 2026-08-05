"""Ensembl REST API wrapper: gene / transcript lookup + summary.

Native async httpx implementation (same pattern as the other tools/ modules).
The knowledge-base `ensembl_database` skill is the API reference; here we expose
only the single-shot lookup the Instrument toolbox needs.
"""

import logging

import httpx

import telemetry

logger = logging.getLogger("novu.ensembl")

_BASE = "https://rest.ensembl.org"
_TIMEOUT = 12.0
_HEADERS = {"Accept": "application/json"}


async def lookup_gene(gene_id: str, species: str = "homo_sapiens") -> dict:
    """Resolve a gene symbol OR an Ensembl stable ID to its summary.

    Symbols (e.g. 'TP53') go through /lookup/symbol/{species}/{symbol}; Ensembl
    stable IDs (ENSG…, ENST…, ENSP…) through /lookup/id/{id}.

    Returns {id, symbol, biotype, description, chromosome, start, end, strand,
    species, object_type} or {error}.
    """
    q = gene_id.strip()
    sp = (species or "homo_sapiens").strip() or "homo_sapiens"
    if not q:
        return {"error": "Gene symbol or Ensembl ID required"}

    is_ens_id = q.upper().startswith("ENS")
    path = f"/lookup/id/{q}" if is_ens_id else f"/lookup/symbol/{sp}/{q}"

    try:
        async with telemetry.track_data_api_call():
            async with httpx.AsyncClient(timeout=_TIMEOUT) as client:
                r = await client.get(f"{_BASE}{path}", params={"expand": "0"}, headers=_HEADERS)
                r.raise_for_status()
                d = r.json()
    except httpx.HTTPStatusError as e:
        if e.response.status_code in (400, 404):
            return {"error": f"No Ensembl entry for '{q}'"}
        logger.warning("ensembl_http_error q=%s status=%s", q, e.response.status_code)
        return {"error": f"Ensembl HTTP {e.response.status_code}"}
    except Exception as e:
        logger.warning("ensembl_lookup_failed q=%s err=%s", q, e)
        return {"error": str(e)}

    logger.info("ensembl_hit q=%s -> %s", q, d.get("id"))
    return {
        "id": d.get("id"),
        "symbol": d.get("display_name"),
        "biotype": d.get("biotype"),
        "description": d.get("description"),
        "chromosome": d.get("seq_region_name"),
        "start": d.get("start"),
        "end": d.get("end"),
        "strand": d.get("strand"),
        "species": d.get("species") or sp,
        "object_type": d.get("object_type"),
    }
