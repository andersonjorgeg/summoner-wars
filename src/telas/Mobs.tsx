import type { Acao } from '../App'
import { especie, normalizar } from '../comparar'
import type { Monstro, Obter } from '../tipos'

export const GRUPOS = ['Farmar', 'Juntar moedas', 'Sorte', 'Sem informação']

export function Mobs({ obter, monstros, acao }: { obter: Obter[]; monstros: Monstro[]; acao: Acao }) {
  const tenho = new Set(monstros.map((m) => especie(m.nome)))
  return (
    <>
      <h2>Mobs que posso conseguir</h2>
      {GRUPOS.map((grupo) => (
        <section key={grupo}>
          <h2>{grupo}</h2>
          {obter.filter((o) => o.grupo === grupo).map((o) => (
            <article key={o.nome}>
              <h3>{o.nome}</h3>
              <p>{o.como}</p>
              {tenho.has(normalizar(o.nome)) ? (
                <p className="ok">Tenho</p>
              ) : (
                <button
                  onClick={() => {
                    if (confirm(`Colocar ${o.nome} no seu cadastro, ainda sem status?`)) acao('consegui', o.nome)
                  }}
                >
                  Consegui
                </button>
              )}
            </article>
          ))}
        </section>
      ))}
    </>
  )
}
