import { useState, type ChangeEvent, type FormEvent } from 'react'
import type { Acao } from '../App'
import { ATRIBUTOS, CONJUNTOS, descreverRuna, PRINCIPAIS, type Atributo, type Runa, type Valor } from '../runas'
import type { Monstro } from '../tipos'

const EXEMPLO = `{"runas":[{"espaco":2,"conjunto":"Swift","estrelas":6,"nivel":12,
"principal":{"tipo":"vel","valor":34},"inato":null,
"subs":[{"tipo":"hp_pct","valor":8},{"tipo":"precisao","valor":6}],
"monstro":"Kro A"}]}`

const vazia = (): Runa => ({
  espaco: 1, conjunto: 'Energy', estrelas: 6, nivel: 12,
  principal: { tipo: 'atk', valor: 0 }, inato: null, subs: [], monstro: '',
})

export function Runas({ runas, monstros, acao }: { runas: Runa[]; monstros: Monstro[]; acao: Acao }) {
  const [editando, setEditando] = useState<Runa>()
  const [dono, setDono] = useState('todas')
  const [texto, setTexto] = useState('')
  const [aviso, setAviso] = useState('')

  if (editando) return <Formulario inicial={editando} monstros={monstros} acao={acao} fechar={() => setEditando(undefined)} />

  async function importar(json: string, substituir: boolean) {
    setAviso('')
    let lista: unknown
    try {
      lista = JSON.parse(json).runas
    } catch {
      return setAviso('O texto não é um JSON válido.')
    }
    if (substituir && !confirm('Importar o arquivo substitui todas as runas cadastradas. Continuar?')) return
    if (await acao('importarRunas', { lista, substituir })) {
      setTexto('')
      setAviso('Runas importadas.')
    }
  }

  async function aoEscolher(e: ChangeEvent<HTMLInputElement>) {
    const input = e.target
    const arquivo = input.files?.[0]
    if (arquivo) await importar(await arquivo.text(), true)
    input.value = ''
  }

  function exportar() {
    const url = URL.createObjectURL(new Blob([JSON.stringify({ runas: runas.map(({ id, ...r }) => r) })], { type: 'application/json' }))
    const a = document.createElement('a')
    a.href = url
    a.download = 'sw-runas-runas.json'
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 10_000)
  }

  const lista = runas.filter((r) => dono === 'todas' || r.monstro === dono)
  return (
    <>
      <button className="principal" onClick={() => setEditando(vazia())}>Cadastrar runa</button>
      {runas.length > 0 && (
        <label>
          Mostrar ({runas.length} cadastradas)
          <select value={dono} onChange={(e) => setDono(e.target.value)}>
            <option value="todas">Todas</option>
            <option value="">Livres (inventário)</option>
            {[...new Set(runas.map((r) => r.monstro).filter(Boolean))].sort().map((n) => <option key={n}>{n}</option>)}
          </select>
        </label>
      )}
      {lista.map((r) => (
        <button key={r.id} className="item" onClick={() => setEditando(r)}>
          <strong>Espaço {r.espaco} · {r.monstro || 'livre'}</strong>
          <span>{descreverRuna(r)}</span>
        </button>
      ))}

      <h2>Preencher várias de uma vez</h2>
      <label>
        Colar runas em JSON (são adicionadas às que já existem)
        <textarea rows={5} value={texto} onChange={(e) => setTexto(e.target.value)} />
      </label>
      <button onClick={() => importar(texto, false)} disabled={!texto.trim()}>Adicionar runas coladas</button>
      <label>
        Importar arquivo de runas (.json, substitui todas)
        <input type="file" accept=".json,application/json" onChange={aoEscolher} />
      </label>
      <button onClick={exportar} disabled={!runas.length}>Exportar runas (.json)</button>
      {aviso && <p role="status">{aviso}</p>}
      <details>
        <summary>Instruções para a IA que vai preencher</summary>
        <p className="nota">
          Um objeto com a lista “runas”. espaco: 1 a 6. estrelas: 1 a 6. nivel: 0 a 15. monstro: nome exato do cadastro, ou ""
          se a runa está no inventário. inato: null se não houver. Valores são os atuais da runa (some pedra e gema).
        </p>
        <p className="nota">conjunto: {Object.keys(CONJUNTOS).join(', ')}.</p>
        <p className="nota">tipo: {Object.entries(ATRIBUTOS).map(([k, v]) => `${k} (${v})`).join(', ')}.</p>
        <p className="nota">Principal: espaço 1 só atk, 3 só def, 5 só hp; 4 aceita taxa_crit e dano_crit; 6 aceita precisao e resistencia; vel só no 2.</p>
        <pre>{EXEMPLO}</pre>
        <p className="nota">
          Monstros: {monstros.map((m) => m.nome).join(', ') || 'nenhum cadastrado'}. No cadastro de cada um, preencha também
          HP base, ATK base, DEF base e Velocidade base (o número branco do jogo).
        </p>
      </details>
    </>
  )
}

function Formulario({ inicial, monstros, acao, fechar }: { inicial: Runa; monstros: Monstro[]; acao: Acao; fechar: () => void }) {
  const [r, setR] = useState(inicial)
  const linhas = [r.inato, ...[0, 1, 2, 3].map((i) => r.subs[i])]

  const numero = (nome: string, valor: number, mudar: (n: number) => void) => (
    <label>
      {nome}
      <input type="number" inputMode="numeric" value={valor || ''} onChange={(e) => mudar(Number(e.target.value))} />
    </label>
  )
  const atributo = (nome: string, v: Valor | null | undefined, opcoes: string[], mudar: (v: Valor | null) => void, obrigatorio = false) => (
    <div className="grade">
      <label>
        {nome}
        <select value={v?.tipo ?? ''} onChange={(e) => mudar(e.target.value ? { tipo: e.target.value as Atributo, valor: v?.valor ?? 0 } : null)}>
          {!obrigatorio && <option value="">nenhum</option>}
          {opcoes.map((o) => <option key={o} value={o}>{ATRIBUTOS[o as Atributo]}</option>)}
        </select>
      </label>
      {v && numero(`Valor (${nome})`, v.valor, (valor) => mudar({ ...v, valor }))}
    </div>
  )

  async function salvar(e: FormEvent) {
    e.preventDefault()
    if (await acao('salvarRuna', { ...r, subs: r.subs.filter(Boolean) })) fechar()
  }

  return (
    <form onSubmit={salvar}>
      <h2>{inicial.id == null ? 'Nova runa' : `Editar runa #${inicial.id}`}</h2>
      <div className="grade">
        <label>
          Espaço
          <select
            value={r.espaco}
            onChange={(e) => {
              const espaco = Number(e.target.value)
              const tipo = PRINCIPAIS[espaco].includes(r.principal.tipo) ? r.principal.tipo : PRINCIPAIS[espaco][0]
              setR({ ...r, espaco, principal: { ...r.principal, tipo } })
            }}
          >
            {[1, 2, 3, 4, 5, 6].map((n) => <option key={n}>{n}</option>)}
          </select>
        </label>
        <label>
          Conjunto
          <select value={r.conjunto} onChange={(e) => setR({ ...r, conjunto: e.target.value })}>
            {Object.keys(CONJUNTOS).map((c) => <option key={c}>{c}</option>)}
          </select>
        </label>
        {numero('Estrelas', r.estrelas, (estrelas) => setR({ ...r, estrelas }))}
        <label>
          Nível
          <input type="number" inputMode="numeric" value={r.nivel} onChange={(e) => setR({ ...r, nivel: Number(e.target.value) })} />
        </label>
      </div>
      {atributo('Principal', r.principal, PRINCIPAIS[r.espaco], (v) => setR({ ...r, principal: v! }), true)}
      {atributo('Inato', linhas[0], Object.keys(ATRIBUTOS), (v) => setR({ ...r, inato: v }))}
      {[0, 1, 2, 3].map((i) => (
        <div key={i}>
          {atributo(`Sub ${i + 1}`, r.subs[i], Object.keys(ATRIBUTOS), (v) => {
            const subs = [0, 1, 2, 3].map((j) => (j === i ? v : r.subs[j]))
            setR({ ...r, subs: subs as Valor[] })
          })}
        </div>
      ))}
      <label>
        Equipada em
        <select value={r.monstro} onChange={(e) => setR({ ...r, monstro: e.target.value })}>
          <option value="">Livre (inventário)</option>
          {monstros.map((m) => <option key={m.id}>{m.nome}</option>)}
        </select>
      </label>
      <button className="principal">Salvar</button>
      <button type="button" onClick={fechar}>Cancelar</button>
      {inicial.id != null && (
        <button
          type="button"
          className="perigo"
          onClick={async () => {
            if (confirm(`Excluir a runa #${inicial.id}?`) && (await acao('excluirRuna', inicial.id))) fechar()
          }}
        >
          Excluir
        </button>
      )}
    </form>
  )
}
