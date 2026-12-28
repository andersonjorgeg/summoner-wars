import { aFaltar, escalar, normalizar } from './comparar'
import { CAMPOS, type Dados } from './tipos'

// `inicial` is what the user reported on 27/12/2026; everything else starts empty.
export const ANDARES = [
  { id: 'gigantes', nome: 'Gigantes', max: 12, inicial: 12 },
  { id: 'dragoes', nome: 'Dragões', max: 12, inicial: 12 },
  { id: 'necropole', nome: 'Necrópole', max: 12, inicial: 9 },
  { id: 'fortaleza', nome: 'Fortaleza de Aço', max: 12 },
  { id: 'cripta', nome: 'Cripta da Justiceira', max: 12 },
  { id: 'reino', nome: 'Reino Espiritual', max: 12 },
  { id: 'toa', nome: 'Torre (Normal)', max: 100 },
  { id: 'toah', nome: 'Torre (Hard)', max: 100 },
]

export type Passo = { id: string; texto: string; porque: string; faltas?: string[]; manual?: boolean; sugestao?: boolean; feito: boolean
  /** Set on floor steps: what "Consegui" records. */
  andar?: { id: string; n: number } }

export const andar = (guia: Dados['guia'], id: string) => guia[`andar:${id}`] ?? String(ANDARES.find((a) => a.id === id)?.inicial ?? '')

/** The user's order, with what the data can check by itself and what only the user can tick. */
export function passos({ monstros, conteudos, guia }: Dados): Passo[] {
  /** What the user's team in a content still lacks; done only with the five slots filled. */
  const time = (conteudoId: string) => {
    const c = conteudos.find((x) => x.id === conteudoId)
    const t = c?.times.find((x) => x.id === `${conteudoId}_meu`)
    if (!c || !t) return { feito: false, faltas: [] }
    const faltas = aFaltar(t, monstros, c.regras).map(({ monstro, faltas }) => {
      const partes = faltas.map((f) => {
        const unidade = ['taxa_crit', 'dano_crit', 'precisao', 'resistencia'].includes(f.campo) ? '%' : ''
        return `${f.falta}${unidade} de ${CAMPOS[f.campo].toLowerCase()}`
      })
      return `${monstro.nome}: falta ${partes.join(', ')}`
    })
    return { feito: !faltas.length && escalar(t, monstros).size === t.membros.length, faltas }
  }
  const manual = (id: string, texto: string, porque: string): Passo => ({ id, texto, porque, manual: true, feito: guia[`feito:${id}`] === '1' })
  const necropole = (n: number): Passo => ({
    id: `necropole_${n}`, texto: `Vencer a Necrópole B${n}`, porque: 'Um andar por vez até o B12.',
    sugestao: true, feito: Number(andar(guia, 'necropole')) >= n, andar: { id: 'necropole', n },
  })
  const lushen = monstros.find((m) => normalizar(m.nome) === 'lushen')

  return [
    manual('colleen40', 'Colleen ao nível 40', 'Ela entra no time da Necrópole.'),
    { id: 'necropole_metas', texto: 'Bater as metas do time da Necrópole', porque: 'Sem precisão, os efeitos não pegam no chefe.', ...time('necropole_b12') },
    necropole(10),
    {
      id: 'lushen', texto: 'Taxa crítica do Lushen até 75%', porque: 'Meta do guia da Torre.',
      faltas: lushen && (lushen.taxa_crit ?? 0) < 75 ? [`Lushen: ${lushen.taxa_crit ?? '?'}% hoje`] : [],
      feito: (lushen?.taxa_crit ?? 0) >= 75,
    },
    manual('rica', 'Subir a Rica (Menina Oculta)', 'Primeiro dos seus 5★ novos.'),
    manual('zaiross', 'Subir o Zaiross (Dragão)', 'Segundo dos 5★ novos.'),
    manual('anjos', 'Subir os Anjos Gêmeos', 'Terceiro dos 5★ novos.'),
    necropole(11),
    necropole(12),
    { id: 'cripta', texto: 'Bater as metas do time da Cripta', porque: 'É o time mais longe das metas.', sugestao: true, ...time('cripta_b12') },
    { id: 'fortaleza', texto: 'Bater as metas do time da Fortaleza', porque: 'Libera tentar os andares altos.', sugestao: true, ...time('fortaleza_b12') },
    { id: 'reino', texto: 'Bater as metas do time do Reino Espiritual', porque: 'Libera tentar os andares altos.', sugestao: true, ...time('reino_espiritual_b12') },
  ]
}
