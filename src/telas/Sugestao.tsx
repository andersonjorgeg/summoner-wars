import { descreverRuna, type Sugestao as Tipo } from '../runas'
import { CAMPOS } from '../tipos'

export function Sugestao({ sugestao }: { sugestao: Tipo }) {
  return (
    <section className="sugestao">
      <h3>Runas para chegar na meta</h3>
      {sugestao.status === 'incompleto' && <p>Para sugerir: {sugestao.motivo}.</p>}
      {sugestao.status === 'sem_troca' && <p>Nenhuma runa disponível melhora sem quebrar outra meta.</p>}
      {sugestao.status === 'troca' && (
        <>
          <p>{sugestao.atende ? 'Com estas trocas todas as metas são atingidas.' : 'É o mais perto que as suas runas chegam; ainda falta.'}</p>
          <ul>
            {sugestao.trocas.map(({ entra, sai }) => (
              <li key={entra.id}>
                <strong>Espaço {entra.espaco}: colocar {descreverRuna(entra)}</strong>
                <small>{entra.monstro ? `Tirar de ${entra.monstro}` : 'Está no inventário'}{sai && ` · sai ${descreverRuna(sai)}`}</small>
              </li>
            ))}
          </ul>
          <p>
            {sugestao.efeito.map((e) => `${CAMPOS[e.campo]}: ${e.antes} → ${e.depois} (meta ${e.alvo})`).join(' · ')}
          </p>
          <p className="nota">Calculado pelas runas cadastradas; pode variar 1 ponto. Não considera a velocidade na masmorra.</p>
        </>
      )}
    </section>
  )
}
