import { comTotal } from './comparar'
import type { Campo, Meta, Monstro } from './tipos'

export const ATRIBUTOS = {
  hp: 'HP', hp_pct: 'HP%', atk: 'ATK', atk_pct: 'ATK%', def: 'DEF', def_pct: 'DEF%', vel: 'VEL',
  taxa_crit: 'Taxa crítica%', dano_crit: 'Dano crítico%', precisao: 'Precisão%', resistencia: 'Resistência%',
} as const
export type Atributo = keyof typeof ATRIBUTOS

/** Set bonus as shown on the status screen; sets without one only need their size. */
export const CONJUNTOS: Record<string, { pecas: number; bonus?: [Atributo, number] }> = {
  Energy: { pecas: 2, bonus: ['hp_pct', 15] },
  Guard: { pecas: 2, bonus: ['def_pct', 15] },
  Swift: { pecas: 4, bonus: ['vel', 25] }, // percent of base speed, unlike the flat "vel" of a rune
  Blade: { pecas: 2, bonus: ['taxa_crit', 12] },
  Rage: { pecas: 4, bonus: ['dano_crit', 40] },
  Focus: { pecas: 2, bonus: ['precisao', 20] },
  Endure: { pecas: 2, bonus: ['resistencia', 20] },
  Fatal: { pecas: 4, bonus: ['atk_pct', 35] },
  Violent: { pecas: 4 }, Despair: { pecas: 4 }, Vampire: { pecas: 4 },
  Will: { pecas: 2 }, Shield: { pecas: 2 }, Revenge: { pecas: 2 }, Nemesis: { pecas: 2 }, Destroy: { pecas: 2 },
  Fight: { pecas: 2 }, Determination: { pecas: 2 }, Enhance: { pecas: 2 }, Accuracy: { pecas: 2 }, Tolerance: { pecas: 2 },
  Seal: { pecas: 2 }, Intangible: { pecas: 2 },
}

const PERCENTUAIS: Atributo[] = ['hp', 'hp_pct', 'atk', 'atk_pct', 'def', 'def_pct']
export const PRINCIPAIS: Record<number, Atributo[]> = {
  1: ['atk'],
  2: [...PERCENTUAIS, 'vel'],
  3: ['def'],
  4: [...PERCENTUAIS, 'taxa_crit', 'dano_crit'],
  5: ['hp'],
  6: [...PERCENTUAIS, 'precisao', 'resistencia'],
}

export type Valor = { tipo: Atributo; valor: number }
export type Runa = {
  id?: number
  espaco: number
  conjunto: string
  estrelas: number
  nivel: number
  principal: Valor
  inato: Valor | null
  subs: Valor[]
  /** Name of the monster wearing it; '' when it is free in the inventory. */
  monstro: string
}

export function validarRuna(r: any): Runa {
  const erro = (motivo: string) => new Error(`Runa inválida: ${motivo}.`)
  const inteiro = (v: unknown, min: number, max: number, nome: string) => {
    if (!(Number.isInteger(v) && (v as number) >= min && (v as number) <= max)) throw erro(`${nome} deve ser de ${min} a ${max}`)
    return v as number
  }
  const valor = (v: any, nome: string): Valor => {
    if (!v || !(v.tipo in ATRIBUTOS)) throw erro(`${nome} com atributo desconhecido (${v?.tipo})`)
    return { tipo: v.tipo, valor: inteiro(v.valor, 1, 100000, nome) }
  }
  const espaco = inteiro(r?.espaco, 1, 6, 'espaço')
  if (!Object.hasOwn(CONJUNTOS, r.conjunto)) throw erro(`conjunto desconhecido (${r.conjunto})`)
  const principal = valor(r.principal, 'principal')
  if (!PRINCIPAIS[espaco].includes(principal.tipo)) throw erro(`o espaço ${espaco} não aceita ${ATRIBUTOS[principal.tipo]} como principal`)
  const subs = r.subs ?? []
  if (!Array.isArray(subs) || subs.length > 4) throw erro('são no máximo 4 subatributos')
  return {
    espaco, conjunto: r.conjunto, principal,
    estrelas: inteiro(r.estrelas, 1, 6, 'estrelas'),
    nivel: inteiro(r.nivel, 0, 15, 'nível'),
    inato: r.inato ? valor(r.inato, 'inato') : null,
    subs: subs.map((s: any) => valor(s, 'subatributo')),
    monstro: typeof r.monstro === 'string' ? r.monstro.trim() : '',
  }
}

export const descreverRuna = (r: Runa) => {
  const um = (v: Valor) => `${ATRIBUTOS[v.tipo].replace('%', '')} +${v.valor}${ATRIBUTOS[v.tipo].endsWith('%') ? '%' : ''}`
  return `#${r.id} ${r.conjunto} ${r.estrelas}★ +${r.nivel}: ${um(r.principal)}${[r.inato, ...r.subs].flatMap((v) => (v ? [`, ${um(v)}`] : [])).join('')}`
}

const STATS = ['hp', 'atk', 'def', 'vel_total', 'taxa_crit', 'dano_crit', 'precisao', 'resistencia'] as const
type Stat = (typeof STATS)[number]
const BASE: Partial<Record<Stat, Campo>> = { hp: 'hp_base', atk: 'atk_base', def: 'def_base', vel_total: 'vel_base' }

/** What a full loadout adds on top of the monster's base stats. */
export function somaDasRunas(runas: Runa[], m: Monstro): Record<Stat, number> {
  const soma = Object.fromEntries(Object.keys(ATRIBUTOS).map((a) => [a, 0])) as Record<Atributo, number>
  const pecas: Record<string, number> = {}
  for (const r of runas) {
    for (const v of [r.principal, r.inato, ...r.subs]) if (v) soma[v.tipo] += v.valor
    pecas[r.conjunto] = (pecas[r.conjunto] ?? 0) + 1
  }
  let swift = 0
  for (const [nome, n] of Object.entries(pecas)) {
    const c = CONJUNTOS[nome]
    if (!c.bonus) continue
    const [atributo, valor] = c.bonus
    const vezes = Math.floor(n / c.pecas)
    if (nome === 'Swift') swift = vezes * valor
    else soma[atributo] += vezes * valor
  }
  const porcento = (base: Campo, pct: number) => Math.ceil(((m[base] ?? 0) * pct) / 100)
  return {
    hp: soma.hp + porcento('hp_base', soma.hp_pct),
    atk: soma.atk + porcento('atk_base', soma.atk_pct),
    def: soma.def + porcento('def_base', soma.def_pct),
    vel_total: soma.vel + porcento('vel_base', swift),
    taxa_crit: soma.taxa_crit, dano_crit: soma.dano_crit, precisao: soma.precisao, resistencia: soma.resistencia,
  }
}

export type Sugestao =
  | { status: 'incompleto'; motivo: string }
  | { status: 'sem_troca' }
  | {
      status: 'troca'
      atende: boolean
      trocas: { entra: Runa; sai?: Runa }[]
      efeito: { campo: Stat; antes: number; depois: number; alvo: number }[]
    }

const LARGURA = 300

/**
 * Best swaps for one monster: meet every goal with as few swaps as possible, otherwise get closest.
 * A beam search over the six slots, so it is good but not guaranteed optimal.
 * `livres` are the runes it may take. Returns null when no goal is missing.
 */
export function sugerirTrocas(monstro: Monstro, metas: Meta[], todas: Runa[], livres: Runa[]): Sugestao | null {
  const m = comTotal(monstro)
  const alvos = new Map<Stat, number>()
  const semBase = new Set<string>()
  for (const meta of metas) {
    if (meta.op !== 'gte' || meta.tipo === 'exemplo' || meta.valor == null) continue
    const campo = (meta.campo === 'vel_bonus' ? 'vel_total' : meta.campo) as Stat
    if (!STATS.includes(campo)) continue
    const base = BASE[campo]
    if (base && m[base] == null) semBase.add(campo === 'vel_total' ? 'velocidade base' : `${campo.toUpperCase()} base`)
    const alvo = meta.valor + (meta.campo === 'vel_bonus' ? (m.vel_base ?? 0) : 0)
    if (m[campo] != null) alvos.set(campo, Math.max(alvo, alvos.get(campo) ?? 0))
  }
  if (![...alvos].some(([campo, alvo]) => m[campo]! < alvo)) return null
  if (semBase.size) return { status: 'incompleto', motivo: `informe ${[...semBase].join(', ')} no cadastro do monstro` }

  const atuais = todas.filter((r) => r.monstro === m.nome)
  const semRunas = !atuais.length && m.hp === m.hp_base && m.atk === m.atk_base && m.def === m.def_base
  if (atuais.length < 6 && !semRunas)
    return { status: 'incompleto', motivo: `cadastre as 6 runas equipadas neste monstro (há ${atuais.length})` }

  const somaAtual = somaDasRunas(atuais, m)
  type Estado = { runas: (Runa | undefined)[]; falta: number; trocas: number; quebra: boolean; valores: Partial<Record<Stat, number>> }
  const avaliar = (runas: (Runa | undefined)[]): Estado => {
    const soma = somaDasRunas(runas.filter((r): r is Runa => !!r), m)
    const e: Estado = { runas, falta: 0, trocas: 0, quebra: false, valores: {} }
    for (const [campo, alvo] of alvos) {
      const v = m[campo]! + soma[campo] - somaAtual[campo]
      e.valores[campo] = v
      e.falta += Math.max(0, alvo - v) / alvo
      if (m[campo]! >= alvo && v < alvo) e.quebra = true
    }
    e.trocas = runas.filter((r, i) => r !== atuais.find((a) => a.espaco === i + 1)).length
    return e
  }
  const melhor = (a: Estado, b: Estado) => a.falta - b.falta || a.trocas - b.trocas

  const inicial = avaliar([1, 2, 3, 4, 5, 6].map((espaco) => atuais.find((r) => r.espaco === espaco)))
  let feixe = [inicial]
  let achado = inicial
  for (let i = 0; i < 6; i++) {
    const candidatas = livres.filter((r) => r.espaco === i + 1 && r.monstro !== m.nome)
    const novos = feixe.flatMap((e) => candidatas.map((c) => avaliar(e.runas.with(i, c))))
    for (const e of novos) if (!e.quebra && melhor(e, achado) < 0) achado = e
    feixe = [...feixe, ...novos].sort(melhor).slice(0, LARGURA)
  }
  if (achado === inicial) return { status: 'sem_troca' }

  return {
    status: 'troca',
    atende: achado.falta === 0,
    trocas: achado.runas.flatMap((entra, i) => (entra && entra !== inicial.runas[i] ? [{ entra, sai: inicial.runas[i] }] : [])),
    efeito: [...alvos].map(([campo, alvo]) => ({ campo, alvo, antes: m[campo]!, depois: achado.valores[campo]! })),
  }
}
