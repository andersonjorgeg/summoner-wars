import dados from '../fichas.json'

type Dados = {
  classe?: string; motivo?: string; estrelas: number; parado: boolean; despertado: string | null
  habilidades: string[]; passiva: string | null; lider: string | null; desperta: string | null
  '2a': string | null; fonte: string | null; aviso?: string
}
// Classification and skills come from the user's spreadsheets of 26/12/2026, keyed by monster name.
export const fichas = dados as Record<string, Dados>
export const CLASSES = ['USAR', 'INVESTIR', 'GUARDAR', 'FOOD']

export function Etiqueta({ nome }: { nome: string }) {
  const f = fichas[nome]
  if (!f?.classe) return null
  return (
    <span>
      <b className={`classe ${f.classe.toLowerCase()}`}>{f.classe}</b> {f.motivo}
      {f.estrelas === 4 && f.parado && <b className="alerta"> · 4★: não usar como food</b>}
    </span>
  )
}

export function Ficha({ nome }: { nome: string }) {
  const f = fichas[nome]
  if (!f) return null
  return (
    <article>
      <Etiqueta nome={nome} />
      <details>
        <summary>Habilidades{f.despertado && ` · desperta: ${f.despertado}`}</summary>
        {f.aviso && <p className="alerta">{f.aviso}</p>}
        <ol>
          {f.habilidades.map((h) => (
            <li key={h}>{h}</li>
          ))}
        </ol>
        {f.passiva && <p>Passiva: {f.passiva}</p>}
        {f.lider && <p>Líder: {f.lider}</p>}
        {f.desperta && <p>Ao despertar: {f.desperta}</p>}
        {f['2a'] && <p>Segundo despertar: {f['2a']}</p>}
        {f.fonte && (
          <p className="nota">
            <a href={f.fonte} target="_blank" rel="noreferrer">Fonte</a> informada na sua planilha.
          </p>
        )}
      </details>
    </article>
  )
}
