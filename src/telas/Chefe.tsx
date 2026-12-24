import type { Chefe as Tipo } from '../tipos'

export function Chefe({ chefe, prontos, total }: { chefe: Tipo; prontos: number; total: number }) {
  const lista = (titulo: string, itens: string[]) =>
    itens.length > 0 && (
      <>
        <h3>{titulo}</h3>
        <ul className="pontos">{itens.map((i) => <li key={i}>{i}</li>)}</ul>
      </>
    )
  return (
    <article className="chefe">
      <h2 className={prontos === total ? 'ok' : ''}>{prontos === total ? 'Time pronto' : `${prontos} de ${total} prontos`}</h2>
      <details>
        <summary>Chefe: {chefe.elemento_chefe}</summary>
        {lista('Pontos fortes', chefe.pontos_fortes)}
        {lista('Pontos fracos (o que levar)', chefe.pontos_fracos)}
        {lista('Evitar', chefe.evitar)}
      </details>
    </article>
  )
}
