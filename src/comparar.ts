import type { Campo, Meta, Monstro, Time, Vaga } from './tipos'

export const normalizar = (s: string) =>
  s.normalize('NFD').replace(/\p{Diacritic}/gu, '').trim().toLowerCase()

/** Total is derived when base and bonus are known; otherwise the typed total stands. */
export const comTotal = (m: Monstro): Monstro =>
  m.vel_base != null && m.vel_bonus != null ? { ...m, vel_total: m.vel_base + m.vel_bonus } : m

export function aplica(regra: string | null, vaga: Pick<Vaga, 'elemento' | 'papel'>): boolean {
  if (!regra) return true
  const m = regra.match(/^(elemento|papel) (==|!=|in) \[?([^\]]+)\]?$/)
  if (!m) throw new Error(`Regra aplica_a desconhecida: ${regra}`)
  const atual = vaga[m[1] as 'elemento' | 'papel']
  if (!atual) return false
  const lista = m[3].split(',').map((s) => s.trim())
  return m[2] === '!=' ? !lista.includes(atual) : lista.includes(atual)
}

/** "Kro A" and "Kro B" are copies of Kro: the game never allows both in one team. */
export const especie = (nome: string) => normalizar(nome).replace(/ [a-z]$/, '')

const aceita = (vaga: Vaga, nome: string) =>
  vaga.opcoes.some((o) => normalizar(o) === normalizar(nome) || normalizar(o) === especie(nome))

/**
 * A monster-specific goal wins over a general one on the same field. The user's own goals for
 * the monster come first and replace whatever the source says about those fields.
 */
export function metasDaVaga(time: Pick<Time, 'metasGerais'>, vaga: Vaga, regras: Record<string, Meta[]> = {}, nome?: string): Meta[] {
  const especificos = new Set(vaga.metas.map((m) => m.campo))
  const daFonte = [...vaga.metas, ...time.metasGerais.filter((m) => !especificos.has(m.campo) && aplica(m.aplica_a, vaga))]
  const minhas = (nome && regras[normalizar(nome)]) || []
  return [...minhas, ...daFonte.filter((m) => !minhas.some((r) => r.campo === m.campo))]
}

export type Resultado =
  | { status: 'ok'; atual: number; alvo: number }
  | { status: 'falta'; atual: number; alvo: number; falta: number }
  | { status: 'diferente'; atual: number; alvo: number }
  | { status: 'informe'; quem: string }
  | { status: 'referencia'; atual: number | null; alvo: number }

export function avaliar(meta: Meta, monstro: Monstro, outro?: Monstro | null): Resultado {
  const atual = comTotal(monstro)[meta.campo]
  if (meta.tipo === 'exemplo' && meta.op === 'gte' && !meta.minha) return { status: 'referencia', atual, alvo: meta.valor! }
  if (atual == null) return { status: 'informe', quem: monstro.nome }

  let alvo = meta.valor!
  if (meta.op !== 'gte') {
    const ref = outro ? comTotal(outro)[meta.campo] : null
    if (ref == null) return { status: 'informe', quem: meta.ref! }
    if (meta.op === 'igual_a') return { status: atual === ref ? 'ok' : 'diferente', atual, alvo: ref }
    alvo = ref + 1
  }
  return atual >= alvo ? { status: 'ok', atual, alvo } : { status: 'falta', atual, alvo, falta: alvo - atual }
}

/**
 * One owned monster per slot, never the same name twice (the game forbids it).
 * `escolhas` holds monster ids picked by the user, by slot position.
 */
export function escalar(time: Time, monstros: Monstro[], escolhas: Record<number, number> = {}) {
  const usados = new Set<string>()
  const nomes = new Set<string>()
  const escalado = new Map<number, Monstro>()
  // A team that names a copy ("Kro B") may hold both copies, as the user's Crypt team does.
  const serve = (vaga: Vaga, m: Monstro) => {
    const citado = especie(m.nome) !== normalizar(m.nome) && vaga.opcoes.some((o) => normalizar(o) === normalizar(m.nome))
    return aceita(vaga, m.nome) && !(citado ? nomes.has(normalizar(m.nome)) : usados.has(especie(m.nome)))
  }
  const por = (posicao: number, m: Monstro) => {
    escalado.set(posicao, m)
    usados.add(especie(m.nome))
    nomes.add(normalizar(m.nome))
  }

  if (time.avulsos) {
    for (const vaga of time.membros) {
      const m = monstros.find((x) => x.id === escolhas[vaga.posicao] && serve(vaga, x)) ?? monstros.find((x) => serve(vaga, x))
      if (m) por(vaga.posicao, m)
    }
    return escalado
  }

  for (const vaga of time.membros) {
    const m = monstros.find((x) => x.id === escolhas[vaga.posicao])
    if (m && serve(vaga, m)) por(vaga.posicao, m)
  }
  // Slots with fewer alternatives are filled first, so a flexible slot does not take their only monster.
  for (const vaga of [...time.membros].sort((a, b) => a.opcoes.length - b.opcoes.length)) {
    if (escalado.has(vaga.posicao)) continue
    for (const opcao of vaga.opcoes) {
      const serveOpcao = (x: Monstro) => [normalizar(x.nome), especie(x.nome)].includes(normalizar(opcao))
      const m = monstros.find((x) => serveOpcao(x) && serve(vaga, x))
      if (m) {
        por(vaga.posicao, m)
        break
      }
    }
  }
  return escalado
}

/** Monster filling the slot that accepts `nome` (e.g. Kyle playing the Dhalsim slot). */
export function monstroRef(time: Time, escalado: Map<number, Monstro>, nome: string | null) {
  if (!nome) return null
  const vaga = time.membros.find((v) => v.opcoes.some((o) => normalizar(o) === normalizar(nome)))
  return vaga ? (escalado.get(vaga.posicao) ?? null) : null
}

export function posicaoDoLider(time: Time, escalado: Map<number, Monstro>): number | undefined {
  // The beginner Giants guide moves leadership to Veromos when Kro or Naomi replaces Teshar.
  const dano = escalado.get(0)
  if (time.id === 'gig_inicial' && dano && ['kro', 'naomi'].includes(especie(dano.nome)))
    return time.membros.find((v) => v.opcoes.includes('Veromos'))?.posicao
  return time.membros.find((v) => v.lider)?.posicao
}

/** Owned monsters of a team that are below some goal, and by how much. */
export function aFaltar(time: Time, monstros: Monstro[], regras: Record<string, Meta[]>) {
  const escalado = escalar(time, monstros)
  return time.membros.flatMap((vaga) => {
    const monstro = escalado.get(vaga.posicao)
    if (!monstro) return []
    const faltas = metasDaVaga(time, vaga, regras, monstro.nome).flatMap((meta) => {
      const r = avaliar(meta, monstro)
      return r.status === 'falta' ? [{ campo: meta.campo, falta: r.falta }] : []
    })
    return faltas.length ? [{ monstro, faltas }] : []
  })
}

/** Ready: owned, with goals, and every one of them reached. */
export const pronto = (monstro: Monstro | undefined, metas: Meta[]) =>
  !!monstro && metas.length > 0 && metas.every((m) => avaliar(m, monstro).status === 'ok')

export const progresso = (atual: number, meta: number) => Math.min(100, Math.floor((atual / meta) * 100))

/** Applies one status typed by the user. A typed speed total keeps the base and recomputes the bonus. */
export function editarStatus(m: Monstro, campo: Campo, valor: number | null): Monstro {
  if (campo !== 'vel_total') return { ...m, [campo]: valor }
  const temBase = valor != null && m.vel_base != null && valor >= m.vel_base
  return { ...m, vel_total: valor, vel_base: temBase ? m.vel_base : null, vel_bonus: temBase ? valor - m.vel_base! : null }
}
