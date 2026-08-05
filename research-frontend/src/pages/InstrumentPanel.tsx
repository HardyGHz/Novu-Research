import { useState } from 'react'
import { getInstrument, CATEGORY_META, INSTRUMENTS_BY_CATEGORY, type InstrumentCategory } from '@/lib/instruments'
import { searchDirect, enrichVariants, runEnsembl, runString, runChembl, runEuropePmc, runUniprot, runAlphafold, runPdb, runGnomad, runClinicalTrialsTool, runReactome, runOpenAlex, runOpenFda } from '@/lib/api'

interface Props {
  toolId: string
  onToolSelect?: (id: string) => void
}

const STATUS_DOT: Record<string, string> = {
  active:        'bg-[#4edea3]',
  beta:          'bg-[#adc6ff]',
  'coming-soon': 'bg-[#424754]',
}

function BackButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className="flex items-center gap-1.5 font-label-caps text-[10px] text-[#8c909f] hover:text-[#e1e2ec] transition-colors group"
    >
      <span className="material-symbols-outlined text-[16px] group-hover:-translate-x-0.5 transition-transform">arrow_back</span>
      BACK
    </button>
  )
}

function CategoryBrowser({ category, onToolSelect, onBack }: { category: InstrumentCategory; onToolSelect?: (id: string) => void; onBack?: () => void }) {
  const instruments = INSTRUMENTS_BY_CATEGORY[category] ?? []
  const meta = CATEGORY_META[category]

  return (
    <div className="h-full flex flex-col overflow-hidden bg-[#09090b]">
      {/* Header */}
      <div className="p-6 border-b border-[#424754] shrink-0">
        <div className="mb-4"><BackButton onClick={() => onBack?.()} /></div>
        <div className="flex items-center gap-2 mb-1">
          <span className="font-label-caps text-[9px] px-1.5 py-0.5 border tracking-widest"
            style={{ color: meta.color, borderColor: `${meta.color}40` }}>
            {meta.label}
          </span>
          <span className="font-data-md text-[10px] text-[#424754]">{instruments.length} instruments</span>
        </div>
        <h1 className="font-headline-md text-[20px] font-semibold text-[#e1e2ec]">{meta.label} TOOLBOX</h1>
        <p className="font-data-md text-[11px] text-[#8c909f] mt-1 leading-relaxed">{meta.desc}</p>
      </div>

      {/* Instrument list */}
      <div className="flex-1 overflow-y-auto custom-scrollbar p-4">
        <div className="flex flex-col gap-2">
          {instruments.map(inst => (
            <button
              key={inst.id}
              onClick={() => onToolSelect?.(inst.id)}
              className="w-full text-left bg-[#18181b] border border-[#27272a] p-4 hover:border-[#424754] transition-all group flex items-center gap-4"
            >
              <span className="material-symbols-outlined text-[20px] shrink-0" style={{ color: meta.color }}>{inst.icon}</span>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 mb-0.5">
                  <span className="font-data-md text-[13px] text-[#e1e2ec] group-hover:text-white">{inst.name}</span>
                  <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${STATUS_DOT[inst.status]}`} />
                </div>
                <p className="font-data-md text-[10px] text-[#8c909f] truncate">{inst.tagline}</p>
              </div>
              <span className="material-symbols-outlined text-[16px] text-[#424754] group-hover:text-[#8c909f] shrink-0">chevron_right</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}

const STATUS_BADGE: Record<string, { label: string; cls: string }> = {
  active:       { label: 'ACTIVE',       cls: 'text-[#4edea3] border-[#4edea3]/30 bg-[#4edea3]/10' },
  beta:         { label: 'BETA',         cls: 'text-[#adc6ff] border-[#adc6ff]/30 bg-[#adc6ff]/10' },
  'coming-soon':{ label: 'COMING SOON',  cls: 'text-[#8c909f] border-[#424754] bg-[#1d2027]' },
}

export default function InstrumentPanel({ toolId, onToolSelect }: Props) {
  const [inputs, setInputs] = useState<Record<string, string>>({})
  const [output, setOutput] = useState<string | null>(null)
  const [running, setRunning] = useState(false)

  // Category browser mode
  if (toolId.startsWith('cat:')) {
    const cat = toolId.slice(4) as InstrumentCategory
    return <CategoryBrowser category={cat} onToolSelect={onToolSelect} onBack={() => onToolSelect?.('back')} />
  }

  const inst = getInstrument(toolId)

  if (!inst) {
    return (
      <div className="h-full flex items-center justify-center text-[#424754] font-label-caps text-[11px]">
        INSTRUMENT NOT FOUND: {toolId}
      </div>
    )
  }

  const cat = CATEGORY_META[inst.category]
  const statusBadge = STATUS_BADGE[inst.status]
  const isRunnable = inst.status !== 'coming-soon'
  const allFilled = inst.inputs.filter(i => i.required).every(i => inputs[i.id]?.trim())

  async function handleRun() {
    if (!inst || !isRunnable || !allFilled) return
    setRunning(true)
    setOutput(null)

    if (inst.id === 'pubmed-database') {
      try {
        const data = await searchDirect(inputs['query'], parseInt(inputs['max_results'] ?? '10'))
        const articles = data.results ?? []
        setOutput(
          articles.length === 0
            ? 'No results found.'
            : articles.map(a =>
                `[${a.pmid}] ${a.title ?? 'Untitled'}\n   ${a.journal ?? ''} · ${a.pubdate ?? ''}`
              ).join('\n\n')
        )
      } catch {
        setOutput('ERROR: Could not reach backend. Make sure the server is running.')
      }
    } else if (inst.id === 'clinvar-database') {
      try {
        const enriched = await enrichVariants(inputs['gene'] || null, [inputs['variant']])
        const v = enriched[0]
        setOutput(`VARIANT: ${v.id}\nSTATUS:  ${v.status}\nFREQ:    ${v.freq}`)
      } catch {
        setOutput('ERROR: Could not reach backend.')
      }
    } else if (inst.id === 'ensembl-database') {
      try {
        const d = await runEnsembl(inputs['gene_id'], inputs['species'] || 'homo_sapiens')
        if (d.error) {
          setOutput(`ERROR: ${d.error}`)
        } else {
          const loc = d.chromosome
            ? `chr${d.chromosome}:${Number(d.start).toLocaleString()}-${Number(d.end).toLocaleString()} (strand ${d.strand})`
            : '—'
          setOutput(
            `GENE:      ${d.symbol ?? '—'} (${d.id ?? '—'})\n` +
            `TYPE:      ${d.biotype ?? '—'}\n` +
            `LOCATION:  ${loc}\n` +
            `SPECIES:   ${d.species ?? '—'}\n\n` +
            `${d.description ?? ''}`
          )
        }
      } catch {
        setOutput('ERROR: Could not reach backend.')
      }
    } else if (inst.id === 'string-database') {
      try {
        const proteins = (inputs['proteins'] || '').split(/[,\s]+/).map(s => s.trim()).filter(Boolean)
        const d = await runString(proteins, parseFloat(inputs['confidence'] || '0.7'))
        if (d.error) {
          setOutput(`ERROR: ${d.error}`)
        } else if (!d.pairs || d.pairs.length === 0) {
          setOutput('No interactions found at this confidence.')
        } else {
          setOutput(
            `INTERACTIONS (${d.count}):\n\n` +
            d.pairs.map(p => `  ${p.a} ↔ ${p.b}   score ${p.score}`).join('\n')
          )
        }
      } catch {
        setOutput('ERROR: Could not reach backend.')
      }
    } else if (inst.id === 'chembl-database') {
      try {
        const d = await runChembl(inputs['query'])
        if (d.error) {
          setOutput(`ERROR: ${d.error}`)
        } else {
          setOutput(
            `COMPOUND:  ${d.name ?? '—'} (${d.chembl_id ?? '—'})\n` +
            `TYPE:      ${d.molecule_type ?? '—'}\n` +
            `MAX PHASE: ${d.max_phase ?? '—'}\n` +
            `MW:        ${d.mw ?? '—'}\n` +
            `FORMULA:   ${d.formula ?? '—'}`
          )
        }
      } catch {
        setOutput('ERROR: Could not reach backend.')
      }
    } else if (inst.id === 'literature-search-europepmc') {
      try {
        const d = await runEuropePmc(inputs['query'])
        if (d.error) {
          setOutput(`ERROR: ${d.error}`)
        } else if (!d.results || d.results.length === 0) {
          setOutput('No results found.')
        } else {
          setOutput(
            `${d.hit_count?.toLocaleString() ?? '?'} hits (showing ${d.results.length}):\n\n` +
            d.results.map(r => `[${r.source}:${r.id}] ${r.title ?? 'Untitled'}\n   ${r.journal ?? ''} ${r.year ?? ''}`).join('\n\n')
          )
        }
      } catch {
        setOutput('ERROR: Could not reach backend.')
      }
    } else if (inst.id === 'uniprot-database') {
      try {
        const d = await runUniprot(inputs['protein_id'])
        if (d.error) {
          setOutput(`ERROR: ${d.error}`)
        } else {
          setOutput(
            `PROTEIN:   ${d.protein_name ?? '—'}\n` +
            `ACCESSION: ${d.accession ?? '—'} (${d.entry_name ?? '—'})\n` +
            `GENE:      ${d.genes?.join(', ') || '—'}\n` +
            `ORGANISM:  ${d.organism ?? '—'}\n` +
            `LENGTH:    ${d.length ?? '—'} aa\n\n` +
            `${d.function ?? ''}`
          )
        }
      } catch {
        setOutput('ERROR: Could not reach backend.')
      }
    } else if (inst.id === 'alphafold-database-fetch-and-analyze') {
      try {
        const d = await runAlphafold(inputs['uniprot_id'])
        if (d.error) {
          setOutput(`ERROR: ${d.error}`)
        } else {
          setOutput(
            `UNIPROT:    ${d.uniprot_id ?? '—'}\n` +
            `LENGTH:     ${d.sequence_length ?? '—'} aa\n` +
            `MEAN pLDDT: ${d.mean_plddt ?? '—'} (${d.confidence_band ?? '—'})\n` +
            `CIF:        ${d.cif_url ?? '—'}\n` +
            `PDB:        ${d.pdb_url ?? '—'}`
          )
        }
      } catch {
        setOutput('ERROR: Could not reach backend.')
      }
    } else if (inst.id === 'pdb-database') {
      try {
        const d = await runPdb(inputs['pdb_id'])
        if (d.error) {
          setOutput(`ERROR: ${d.error}`)
        } else {
          setOutput(
            `PDB ${d.pdb_id ?? '—'}: ${d.title ?? '—'}\n` +
            `METHOD:     ${d.method ?? '—'}\n` +
            `RESOLUTION: ${d.resolution_a != null ? `${d.resolution_a} Å` : '—'}\n` +
            `CHAINS:     ${d.chain_count ?? '—'}\n` +
            `RESIDUES:   ${d.residue_count ?? '—'}\n` +
            `CIF:        ${d.cif_url ?? '—'}`
          )
        }
      } catch {
        setOutput('ERROR: Could not reach backend.')
      }
    } else if (inst.id === 'gnomad-database') {
      try {
        const d = await runGnomad(inputs['variant'])
        if (d.error) {
          setOutput(`ERROR: ${d.error}`)
        } else if (!d.variant_id) {
          setOutput('Variant not found in gnomAD.')
        } else {
          const pops = (d.populations || []).filter(p => p.af != null)
            .map(p => `  ${(p.id || '').toUpperCase()}: ${p.af}`).join('\n')
          setOutput(
            `VARIANT: ${d.variant_id}\n` +
            `AF:      ${d.freq ?? '—'}` +
            (pops ? `\n\nPOPULATIONS:\n${pops}` : '')
          )
        }
      } catch {
        setOutput('ERROR: Could not reach backend.')
      }
    } else if (inst.id === 'clinical-trials-database') {
      try {
        const d = await runClinicalTrialsTool(inputs['query'], inputs['phase'] || 'All')
        if (!d.studies || d.studies.length === 0) {
          setOutput('No trials found.')
        } else {
          setOutput(
            `${d.total_count ?? '?'} trials (showing ${d.studies.length}):\n\n` +
            d.studies.map(s => `[${s.nct_id}] ${s.brief_title ?? ''}\n   ${s.overall_status ?? ''} · ${(s.phases || []).join(', ') || 'N/A'}`).join('\n\n')
          )
        }
      } catch {
        setOutput('ERROR: Could not reach backend.')
      }
    } else if (inst.id === 'reactome-database') {
      try {
        const genes = (inputs['genes'] || '').split(/[,\s]+/).map(s => s.trim()).filter(Boolean)
        const d = await runReactome(genes, inputs['species'] || 'Homo sapiens')
        if (d.error) {
          setOutput(`ERROR: ${d.error}`)
        } else if (!d.pathways || d.pathways.length === 0) {
          setOutput('No pathways found.')
        } else {
          setOutput(
            `PATHWAYS (${d.count}):\n\n` +
            d.pathways.map(p => `  [${p.gene}] ${p.id}  ${p.name}`).join('\n')
          )
        }
      } catch {
        setOutput('ERROR: Could not reach backend.')
      }
    } else if (inst.id === 'literature-search-openalex') {
      try {
        const d = await runOpenAlex(inputs['query'])
        if (d.error) {
          setOutput(`ERROR: ${d.error}`)
        } else if (!d.results || d.results.length === 0) {
          setOutput('No results found.')
        } else {
          setOutput(
            `${d.count?.toLocaleString() ?? '?'} works (showing ${d.results.length}):\n\n` +
            d.results.map(w => `${w.title ?? 'Untitled'}\n   ${w.year ?? ''} · ${w.cited_by ?? 0} citations`).join('\n\n')
          )
        }
      } catch {
        setOutput('ERROR: Could not reach backend.')
      }
    } else if (inst.id === 'openfda-database') {
      try {
        const d = await runOpenFda(inputs['drug'])
        if (d.error) {
          setOutput(`ERROR: ${d.error}`)
        } else {
          setOutput(
            `DRUG:    ${d.brand ?? '—'} (${d.generic ?? '—'})\n` +
            `ROUTE:   ${d.route ?? '—'}` +
            (d.purpose ? `\n\nPURPOSE:\n${d.purpose}` : '') +
            (d.indications ? `\n\nINDICATIONS:\n${d.indications}` : '')
          )
        }
      } catch {
        setOutput('ERROR: Could not reach backend.')
      }
    }

    setRunning(false)
  }

  return (
    <div className="h-full flex flex-col overflow-hidden bg-[#09090b]">

      {/* Instrument header */}
      <div className="p-6 border-b border-[#424754] shrink-0">
        <div className="mb-4">
          <BackButton onClick={() => onToolSelect?.(`cat:${inst.category}`)} />
        </div>
        <div className="flex items-center gap-3 mb-3">
          <span className="material-symbols-outlined text-[20px]" style={{ color: cat.color }}>{inst.icon}</span>
          <div>
            <div className="flex items-center gap-2 mb-0.5">
              <span className="font-label-caps text-[9px] tracking-widest px-1.5 py-0.5 border"
                style={{ color: cat.color, borderColor: `${cat.color}40` }}>
                {cat.label}
              </span>
              <span className={`font-label-caps text-[9px] px-1.5 py-0.5 border ${statusBadge.cls}`}>
                {statusBadge.label}
              </span>
            </div>
            <h1 className="font-headline-md text-[18px] font-semibold text-[#e1e2ec]">{inst.name.toUpperCase()}</h1>
          </div>
        </div>
        <p className="font-data-md text-[12px] text-[#8c909f] leading-relaxed">{inst.tagline}</p>
        <div className="flex gap-4 mt-3">
          <div className="flex items-center gap-1.5">
            <span className="font-label-caps text-[9px] text-[#424754]">IN:</span>
            <span className="font-data-md text-[10px] text-[#c2c6d6]">{inst.inputLabel}</span>
          </div>
          <div className="w-px h-3 bg-[#424754]" />
          <div className="flex items-center gap-1.5">
            <span className="font-label-caps text-[9px] text-[#424754]">OUT:</span>
            <span className="font-data-md text-[10px] text-[#c2c6d6]">{inst.outputLabel}</span>
          </div>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto custom-scrollbar flex flex-col gap-6 p-6">

        {/* Input parameters */}
        <div>
          <div className="font-label-caps text-[10px] text-[#8c909f] tracking-widest mb-4 flex items-center gap-2">
            INPUT PARAMETERS
            <div className="flex-1 h-px bg-[#424754]" />
          </div>

          {inst.status === 'coming-soon' ? (
            <div className="border border-dashed border-[#424754] p-6 text-center">
              <span className="material-symbols-outlined text-[#424754] text-[32px] block mb-2">construction</span>
              <div className="font-label-caps text-[11px] text-[#424754]">INSTRUMENT IN DEVELOPMENT</div>
              <div className="font-data-md text-[11px] text-[#424754]/60 mt-1">Backend skill not yet connected</div>
            </div>
          ) : (
            <div className="space-y-4">
              {inst.inputs.map(input => (
                <div key={input.id}>
                  <label className="font-label-caps text-[10px] text-[#8c909f] block mb-1.5">
                    {input.label}{input.required && <span style={{ color: cat.color }}> *</span>}
                  </label>
                  {input.type === 'select' ? (
                    <select
                      className="w-full bg-[#1d2027] border border-[#424754] px-3 py-2 font-data-md text-[12px] text-[#e1e2ec] focus:outline-none focus:border-[#4edea3] appearance-none"
                      value={inputs[input.id] ?? ''}
                      onChange={e => setInputs(prev => ({ ...prev, [input.id]: e.target.value }))}
                    >
                      {input.options?.map(o => <option key={o} value={o}>{o}</option>)}
                    </select>
                  ) : (
                    <input
                      type="text"
                      className="w-full bg-[#1d2027] border border-[#424754] px-3 py-2 font-data-md text-[12px] text-[#e1e2ec] placeholder:text-[#424754] focus:outline-none focus:border-[#4edea3]"
                      placeholder={input.placeholder}
                      value={inputs[input.id] ?? ''}
                      onChange={e => setInputs(prev => ({ ...prev, [input.id]: e.target.value }))}
                    />
                  )}
                </div>
              ))}

              <div className="flex gap-3 pt-2">
                <button
                  disabled={!allFilled || running}
                  onClick={handleRun}
                  className="flex items-center gap-2 px-4 py-2 font-label-caps text-[11px] tracking-widest transition-all disabled:opacity-40 disabled:cursor-not-allowed"
                  style={{ backgroundColor: allFilled ? cat.color : '#272a31', color: allFilled ? '#003824' : '#8c909f' }}
                >
                  <span className="material-symbols-outlined text-[16px]">{running ? 'hourglass_empty' : 'play_arrow'}</span>
                  {running ? 'RUNNING...' : 'RUN ANALYSIS'}
                </button>
                <button
                  onClick={() => { setInputs({}); setOutput(null) }}
                  className="flex items-center gap-2 px-4 py-2 font-label-caps text-[11px] tracking-widest border border-[#424754] text-[#8c909f] hover:text-[#e1e2ec] hover:bg-[#1d2027] transition-all"
                >
                  <span className="material-symbols-outlined text-[16px]">clear</span>
                  CLEAR
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Output */}
        <div>
          <div className="font-label-caps text-[10px] text-[#8c909f] tracking-widest mb-4 flex items-center gap-2">
            OUTPUT
            <div className="flex-1 h-px bg-[#424754]" />
            {running && <span className="font-label-caps text-[9px] text-[#4edea3] animate-pulse">PROCESSING</span>}
            {output && !running && <span className="font-label-caps text-[9px] text-[#4edea3]">COMPLETE</span>}
          </div>

          <div className="bg-[#0b0e15] border border-[#424754] p-4 min-h-32 font-data-md text-[12px] leading-relaxed">
            {running ? (
              <div className="text-[#4edea3] animate-pulse">{'>> Executing query...'}</div>
            ) : output ? (
              <pre className="text-[#e1e2ec] whitespace-pre-wrap text-[11px]">{output}</pre>
            ) : (
              <div className="text-[#424754]">{'>> Awaiting input. Fill in the required fields and press RUN ANALYSIS.'}</div>
            )}
          </div>
        </div>

        {/* Chain to */}
        {inst.chainTo.length > 0 && (
          <div>
            <div className="font-label-caps text-[10px] text-[#8c909f] tracking-widest mb-3 flex items-center gap-2">
              CHAIN TO
              <div className="flex-1 h-px bg-[#424754]" />
            </div>
            <div className="flex flex-wrap gap-2">
              {inst.chainTo.map(id => {
                const target = getInstrument(id)
                if (!target) return null
                const tcat = CATEGORY_META[target.category]
                return (
                  <div key={id} className="flex items-center gap-1.5 px-2 py-1 border border-[#424754] hover:border-[#4edea3]/30 transition-colors cursor-pointer">
                    <span className="material-symbols-outlined text-[12px]" style={{ color: tcat.color }}>{target.icon}</span>
                    <span className="font-label-caps text-[9px] text-[#c2c6d6]">{target.name}</span>
                    <span className="material-symbols-outlined text-[10px] text-[#424754]">arrow_forward</span>
                  </div>
                )
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
