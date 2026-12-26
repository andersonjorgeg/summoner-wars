import { useState, type FormEvent } from 'react'
import type { Acao } from '../App'
import { CLASSES, Etiqueta, Ficha, fichas } from './Ficha'
import { CAMPOS, CAMPOS_NUMERICOS, type Campo, type Monstro } from '../tipos'

const vazio = () => ({ nome: '', runas: '', ...Object.fromEntries(CAMPOS_NUMERICOS.map((c) => [c, null])) }) as Monstro

export function Monstros({ monstros, acao }: { monstros: Monstro[]; acao: Acao }) {
  const [editando, setEditando] = useState<Monstro>()
  const [busca, setBusca] = useState('')
  const [classe, setClasse] = useState('')

  if (editando)
    return <Formulario inicial={editando} acao={acao} fechar={() => setEditando(undefined)} />

  const lista = monstros.filter(
    (m) => m.nome.toLowerCase().includes(busca.toLowerCase()) && (!classe || fichas[m.nome]?.classe === classe),
  )
  return (
    <>
      <button className="principal" onClick={() => setEditando(vazio())}>Cadastrar monstro</button>
      {monstros.length > 0 && (
        <label>
          Buscar ({monstros.length} cadastrados)
          <input type="search" value={busca} onChange={(e) => setBusca(e.target.value)} />
        </label>
      )}
      {monstros.length > 0 && (
        <label>
          Classificação
          <select value={classe} onChange={(e) => setClasse(e.target.value)}>
            <option value="">Todas</option>
            {CLASSES.map((c) => (
              <option key={c} value={c}>
                {c} ({monstros.filter((m) => fichas[m.nome]?.classe === c).length})
              </option>
            ))}
          </select>
        </label>
      )}
      {monstros.length === 0 && <p>Nenhum monstro ainda. Cadastre aqui ou importe um arquivo na aba Backup.</p>}
      {lista.map((m) => (
        <button key={m.id} className="item" onClick={() => setEditando(m)}>
          <strong>{m.nome}</strong>
          <span>
            vel {m.vel_total ?? '?'}{m.vel_base != null && m.vel_bonus != null && ` (${m.vel_base}+${m.vel_bonus})`} · HP {m.hp ?? '?'} ·
            ATK {m.atk ?? '?'} · DEF {m.def ?? '?'}
          </span>
          <Etiqueta nome={m.nome} />
        </button>
      ))}
    </>
  )
}

function Formulario({ inicial, acao, fechar }: { inicial: Monstro; acao: Acao; fechar: () => void }) {
  const [m, setM] = useState(inicial)
  const somado = m.vel_base != null && m.vel_bonus != null

  const numero = (campo: Campo) => (
    <label key={campo}>
      {CAMPOS[campo]}
      <input
        type="number"
        inputMode="numeric"
        min="0"
        step="1"
        value={campo === 'vel_total' && somado ? m.vel_base! + m.vel_bonus! : (m[campo] ?? '')}
        readOnly={campo === 'vel_total' && somado}
        onChange={(e) => setM({ ...m, [campo]: e.target.value === '' ? null : Number(e.target.value) })}
      />
    </label>
  )

  async function salvar(e: FormEvent) {
    e.preventDefault()
    if (await acao('salvarMonstro', m)) fechar()
  }

  return (
    <form onSubmit={salvar}>
      <h2>{inicial.id == null ? 'Novo monstro' : `Editar ${inicial.nome}`}</h2>
      <Ficha nome={inicial.nome} />
      <label>
        Nome
        <input required value={m.nome} onChange={(e) => setM({ ...m, nome: e.target.value })} />
      </label>
      <div className="grade">{CAMPOS_NUMERICOS.map(numero)}</div>
      <p className="nota">
        Informe base e bônus para o app somar. Se a tela do jogo mostra um número só (mesmo em verde), ele é o total: digite
        em Velocidade total e deixe base e bônus vazios. Nesse caso, metas de velocidade bônus ficam
        sem resposta. “Na masmorra” é o valor da tela de time.
      </p>
      <label>
        Conjuntos de runas
        <input value={m.runas} placeholder="ex.: Violento + Foco" onChange={(e) => setM({ ...m, runas: e.target.value })} />
      </label>
      <button className="principal">Salvar</button>
      <button type="button" onClick={fechar}>Cancelar</button>
      {inicial.id != null && (
        <button
          type="button"
          className="perigo"
          onClick={async () => {
            if (confirm(`Excluir ${inicial.nome}?`) && (await acao('excluirMonstro', inicial.id))) fechar()
          }}
        >
          Excluir
        </button>
      )}
    </form>
  )
}
