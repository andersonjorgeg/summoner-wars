import { aFaltar, especie, normalizar } from '../comparar'
import investir from '../investir.json'
import { CAMPOS, type Campo, type Conteudo, type Monstro, type Obter } from '../tipos'

type Info = { tipo?: string; como: string; url?: string }

function descrever({ campo, falta }: { campo: Campo; falta: number }) {
  const unidade = ['taxa_crit', 'dano_crit', 'precisao', 'resistencia'].includes(campo) ? '%' : ''
  const nome = ['hp', 'atk', 'def'].includes(campo) ? CAMPOS[campo] : CAMPOS[campo].toLowerCase()
  return `${falta}${unidade} de ${nome}`
}

export function Investir({ conteudo, monstros, obter }: { conteudo: Conteudo; monstros: Monstro[]; obter: Obter[] }) {
  const meu = conteudo.times.find((t) => t.id === `${conteudo.id}_meu`)
  const runar = meu ? aFaltar(meu, monstros, conteudo.regras) : []
  const tenho = new Set(monstros.map((m) => especie(m.nome)))
  const lista = (investir.conteudos as Record<string, { monstro: string; porque: string; alternativas?: string[] }[]>)[conteudo.id] ?? []
  const [proximo, ...depois] = lista.filter((i) => ![i.monstro, ...(i.alternativas ?? [])].some((n) => tenho.has(normalizar(n))))
  // The user's own acquisition data wins over what the app's research found.
  const info: Info | undefined =
    proximo && (obter.find((o) => o.nome === proximo.monstro) ?? (investir.monstros as Record<string, Info>)[proximo.monstro])

  return (
    <article className="investir">
      <h2>Onde investir</h2>
      <h3>Sua ordem</h3>
      <ol>
        {investir.ordem.map((o) => (
          <li key={o}>{o}</li>
        ))}
      </ol>
      <p className="nota">{investir.depois}</p>
      {runar.length > 0 && (
        <>
          <h3>Runar (você já tem)</h3>
          <ul>
            {runar.map(({ monstro, faltas }) => (
              <li key={monstro.nome}>
                <strong>{monstro.nome}</strong>: falta {faltas.map(descrever).join(', ')}
              </li>
            ))}
          </ul>
        </>
      )}
      {meu && runar.length === 0 && monstros.length > 0 && <p>Nenhuma meta em falta no seu time.</p>}
      <h3>Conseguir</h3>
      {proximo ? (
        <>
          <p>
            <strong>{proximo.monstro}</strong>{info!.tipo && ` (${info!.tipo})`}. {proximo.porque}
          </p>
          <p>{info!.como}</p>
          {depois.length > 0 && <p>Depois: {depois.map((i) => i.monstro).join(', ')}.</p>}
          {info!.url && (
            <p className="nota">
              <a href={info!.url} target="_blank" rel="noreferrer">Fonte</a> · busca de dez/2026, página não aberta. Confira no jogo.
            </p>
          )}
        </>
      ) : (
        <p>Você já tem os monstros que indiquei para este conteúdo.</p>
      )}
    </article>
  )
}
