import { fichaDe, FRAQUEZAS, FUNCOES, quemFaz, type Quem } from '../funcoes'
import type { Chefe as Tipo, Monstro } from '../tipos'

const VISIVEIS = 5

export function Chefe({ conteudoId, chefe, prontos, monstros, time }: {
  conteudoId: string
  chefe: Tipo
  prontos: number
  monstros: Monstro[]
  time: string[]
}) {
  const total = time.length
  // The Crypt boss gains a turn when her attack bar is lowered.
  const arriscado = (nome: string) => conteudoId === 'cripta_b12' && !!fichaDe(nome)?.funcoes.barra
  const nome = (q: Quem) => (
    <span key={q.nome}>
      {q.noTime ? <strong>{q.nome}</strong> : q.nome}
      {q.habilidades && ` (hab. ${q.habilidades})`}
      {q.antigo && ' †'}
      {arriscado(q.nome) && ' ⚠ reduz a barra'}
    </span>
  )
  const juntar = (lista: Quem[]) => lista.flatMap((q, i) => (i ? [' · ', nome(q)] : [nome(q)]))

  const quem = (titulo: string, lista: Quem[]) => {
    const primeiros = Math.max(VISIVEIS, lista.filter((q) => q.noTime).length)
    return (
      <div className="quem" key={titulo}>
        {titulo && <b>{titulo}: </b>}
        {lista.length ? juntar(lista.slice(0, primeiros)) : 'ninguém no seu cadastro'}
        {lista.length > primeiros && (
          <details>
            <summary>mais {lista.length - primeiros}</summary>
            {juntar(lista.slice(primeiros))}
          </details>
        )}
      </div>
    )
  }

  const resposta = (fraqueza: string) => {
    const alvo = FRAQUEZAS[fraqueza]
    if (!alvo) return null
    if (!Array.isArray(alvo)) return quem('elemento' in alvo ? '' : 'Já têm no cadastro', quemFaz(alvo, monstros, time))
    return alvo.map((f) => quem(alvo.length > 1 ? FUNCOES[f] : '', quemFaz(f, monstros, time)))
  }

  return (
    <article className="chefe">
      <h2 className={prontos === total ? 'ok' : ''}>{prontos === total ? 'Time pronto' : `${prontos} de ${total} prontos`}</h2>
      <p>Chefe: {chefe.elemento_chefe}</p>
      <h3>Pontos fortes</h3>
      <ul className="pontos">{chefe.pontos_fortes.map((i) => <li key={i}>{i}</li>)}</ul>
      <h3>Pontos fracos e quem faz</h3>
      <ul className="pontos">
        {chefe.pontos_fracos.map((i) => (
          <li key={i}>
            {i}
            {resposta(i)}
          </li>
        ))}
      </ul>
      {chefe.evitar.length > 0 && (
        <>
          <h3>Evitar</h3>
          <ul className="pontos">{chefe.evitar.map((i) => <li key={i}>{i}</li>)}</ul>
        </>
      )}
      <p className="nota">Em negrito, quem está no Meu time. † = habilidade de base antiga, confira no jogo.</p>
    </article>
  )
}
