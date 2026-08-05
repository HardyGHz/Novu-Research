import type { Article, SearchResponse, Variant, GenomicsResponse, ProteinResponse, SystemStatsResponse, ClinicalSearchResponse, ClinicalSearchParams, ClinicalTrialDetail, EnsemblGene, StringNetwork, ChemblMolecule, EuropePmcResponse, UniprotEntry, AlphaFoldInfo, PdbEntry, GnomadFreq, ReactomePathways, OpenAlexResponse, OpenFdaLabel } from '@/types'
import { logError } from '@/lib/supabase'

const API_BASE = import.meta.env.VITE_API_URL ?? 'http://localhost:8000'

export async function enrichVariants(gene: string | null, variantIds: string[]): Promise<Variant[]> {
  const res = await fetch(`${API_BASE}/api/enrichment`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ gene, variants: variantIds }),
  })
  if (!res.ok) throw new Error(`Enrichment error: ${res.status}`)
  return res.json()
}

export async function lookupGenomics(gene: string, variants: string[]): Promise<GenomicsResponse> {
  const res = await fetch(`${API_BASE}/api/genomics`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ gene, variants }),
  })
  if (!res.ok) {
    const msg = `Genomics API error: ${res.status}`
    logError('genomics_error', msg, { gene, variants })
    throw new Error(msg)
  }
  return res.json()
}

export async function lookupProtein(gene: string, variant: string | null = null): Promise<ProteinResponse> {
  const res = await fetch(`${API_BASE}/api/protein`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ gene, variant }),
  })
  if (!res.ok) {
    const msg = `Protein API error: ${res.status}`
    logError('protein_error', msg, { gene, variant })
    throw new Error(msg)
  }
  return res.json()
}

export async function searchLiterature(query: string, maxResults = 10): Promise<SearchResponse> {
  try {
    const res = await fetch(`${API_BASE}/api/search`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query, max_results: maxResults }),
    })
    if (!res.ok) {
      const msg = `API error: ${res.status} ${res.statusText}`
      logError('api_error', msg, { query, status: res.status })
      throw new Error(msg)
    }
    const data = await res.json()
    const rc = data.research_context
    return {
      results: data.results,
      query: data.query,
      count: data.count,
      researchContext: {
        gene: rc?.gene ?? null,
        variants: (rc?.variants ?? []) as Variant[],
        proteinName: rc?.protein_name ?? null,
      },
    }
  } catch (err) {
    if (err instanceof Error && !err.message.startsWith('API error:')) {
      logError('fetch_error', err.message, { query })
    }
    throw err
  }
}

export async function searchDirect(query: string, maxResults = 10): Promise<{ results: Article[] }> {
  const res = await fetch(`${API_BASE}/api/search/direct`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ query, max_results: maxResults }),
  })
  if (!res.ok) throw new Error(`Direct search error: ${res.status}`)
  return res.json()
}

export async function searchClinicalTrials(params: ClinicalSearchParams): Promise<ClinicalSearchResponse> {
  const res = await fetch(`${API_BASE}/api/clinical/search`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  })
  if (!res.ok) {
    const msg = `Clinical search error: ${res.status}`
    logError('clinical_search_error', msg, params as Record<string, unknown>)
    throw new Error(msg)
  }
  return res.json()
}

export async function getClinicalTrial(nctId: string): Promise<ClinicalTrialDetail> {
  const res = await fetch(`${API_BASE}/api/clinical/trial/${encodeURIComponent(nctId)}`)
  if (!res.ok) {
    const msg = `Trial detail error: ${res.status}`
    logError('clinical_trial_error', msg, { nctId })
    throw new Error(msg)
  }
  return res.json()
}

export async function getSystemStats(): Promise<SystemStatsResponse> {
  const res = await fetch(`${API_BASE}/api/system/stats`)
  if (!res.ok) throw new Error(`System stats error: ${res.status}`)
  return res.json()
}

// ─── Toolbox instruments ──

export async function runEnsembl(geneId: string, species = 'homo_sapiens'): Promise<EnsemblGene> {
  const res = await fetch(`${API_BASE}/api/tools/ensembl`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ gene_id: geneId, species }),
  })
  if (!res.ok) throw new Error(`Ensembl error: ${res.status}`)
  return res.json()
}

export async function runString(proteins: string[], confidence = 0.7): Promise<StringNetwork> {
  const res = await fetch(`${API_BASE}/api/tools/string`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ proteins, confidence }),
  })
  if (!res.ok) throw new Error(`STRING error: ${res.status}`)
  return res.json()
}

export async function runChembl(query: string): Promise<ChemblMolecule> {
  const res = await fetch(`${API_BASE}/api/tools/chembl`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ query }),
  })
  if (!res.ok) throw new Error(`ChEMBL error: ${res.status}`)
  return res.json()
}

export async function runEuropePmc(query: string): Promise<EuropePmcResponse> {
  const res = await fetch(`${API_BASE}/api/tools/europepmc`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ query }),
  })
  if (!res.ok) throw new Error(`Europe PMC error: ${res.status}`)
  return res.json()
}

export async function runUniprot(proteinId: string): Promise<UniprotEntry> {
  const res = await fetch(`${API_BASE}/api/tools/uniprot`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ protein_id: proteinId }),
  })
  if (!res.ok) throw new Error(`UniProt error: ${res.status}`)
  return res.json()
}

export async function runAlphafold(uniprotId: string): Promise<AlphaFoldInfo> {
  const res = await fetch(`${API_BASE}/api/tools/alphafold`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ uniprot_id: uniprotId }),
  })
  if (!res.ok) throw new Error(`AlphaFold error: ${res.status}`)
  return res.json()
}

export async function runPdb(pdbId: string): Promise<PdbEntry & { error?: string }> {
  const res = await fetch(`${API_BASE}/api/tools/pdb`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ pdb_id: pdbId }),
  })
  if (!res.ok) throw new Error(`PDB error: ${res.status}`)
  return res.json()
}

export async function runGnomad(variant: string): Promise<GnomadFreq> {
  const res = await fetch(`${API_BASE}/api/tools/gnomad`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ variant }),
  })
  if (!res.ok) throw new Error(`gnomAD error: ${res.status}`)
  return res.json()
}

export async function runClinicalTrialsTool(query: string, phase = 'All'): Promise<ClinicalSearchResponse> {
  const res = await fetch(`${API_BASE}/api/tools/clinicaltrials`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ query, phase }),
  })
  if (!res.ok) throw new Error(`Clinical trials error: ${res.status}`)
  return res.json()
}

export async function runReactome(genes: string[], species = 'Homo sapiens'): Promise<ReactomePathways> {
  const res = await fetch(`${API_BASE}/api/tools/reactome`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ genes, species }),
  })
  if (!res.ok) throw new Error(`Reactome error: ${res.status}`)
  return res.json()
}

export async function runOpenAlex(query: string): Promise<OpenAlexResponse> {
  const res = await fetch(`${API_BASE}/api/tools/openalex`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ query }),
  })
  if (!res.ok) throw new Error(`OpenAlex error: ${res.status}`)
  return res.json()
}

export async function runOpenFda(drug: string): Promise<OpenFdaLabel> {
  const res = await fetch(`${API_BASE}/api/tools/openfda`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ drug }),
  })
  if (!res.ok) throw new Error(`OpenFDA error: ${res.status}`)
  return res.json()
}

