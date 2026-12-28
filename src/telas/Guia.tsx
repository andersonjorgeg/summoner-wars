import type { Acao } from '../App'
import { andar, ANDARES, passos, type Passo } from '../guia'
import type { Dados } from '../tipos'

export function Guia({ dados, acao }: { dados: Dados; acao: Acao }) {
  const todos = passos(dados)
  const abertos = todos.filter((p) => !p.feito)
  const feitos = todos.filter((p) => p.feito)
  const salvar = (chave: string, valor: string) => acao('salvarGuia', { chave, valor })

  const item = (p: Passo) => (
    <li key={p.id}>
      <strong>{p.texto}</strong>
      <small>
        {p.porque}
        {p.sugestao && ' (sugestão do app)'}
      </small>
      {!p.feito && p.faltas?.map((f) => <span key={f}>{f}</span>)}
      {p.andar && !p.feito && <button onClick={() => salvar(`andar:${p.andar!.id}`, String(p.andar!.n))}>Consegui</button>}
      {p.manual && (
        <button onClick={() => salvar(`feito:${p.id}`, p.feito ? '' : '1')}>{p.feito ? 'Desmarcar' : 'Marcar como feito'}</button>
      )}
    </li>
  )

  return (
    <>
      <article className="investir">
        <h2>Próximos passos</h2>
        {dados.monstros.length === 0 ? (
          <p>Cadastre seus monstros primeiro, na aba Monstros.</p>
        ) : abertos.length ? (
          <ol>{abertos.slice(0, 3).map(item)}</ol>
        ) : (
          <p>Tudo feito por aqui.</p>
        )}
      </article>
      {abertos.length > 3 && (
        <article>
          <h2>Depois disso</h2>
          <ol start={4}>{abertos.slice(3).map(item)}</ol>
        </article>
      )}
      <article>
        <h2>Meus andares</h2>
        <p className="nota">O maior andar que você já vence. Deixe vazio se não souber. Fica salvo só neste celular.</p>
        <div className="grade">
          {ANDARES.map((a) => (
            <label key={a.id}>
              {a.nome}
              <select value={andar(dados.guia, a.id)} onChange={(e) => salvar(`andar:${a.id}`, e.target.value)}>
                <option value="">—</option>
                {Array.from({ length: a.max }, (_, i) => String(i + 1)).map((n) => (
                  <option key={n}>{n}</option>
                ))}
              </select>
            </label>
          ))}
        </div>
      </article>
      {feitos.length > 0 && (
        <details>
          <summary>Feitos ({feitos.length})</summary>
          <ul>{feitos.map(item)}</ul>
        </details>
      )}
    </>
  )
}
