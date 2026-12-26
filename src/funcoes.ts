import { especie, normalizar } from './comparar'
import habilidades from './habilidades.json'
import type { Monstro } from './tipos'

export const FUNCOES = {
  limpeza: 'Limpeza de efeitos', quebra_def: 'Quebra de defesa', quebra_atk: 'Quebra de ataque',
  barra: 'Redução da barra de ataque', barra_time: 'Aumento da barra do time', cura: 'Cura',
  aumento_atk: 'Aumento de ATQ', aumento_def: 'Aumento de DEF', tirar_bonus: 'Tirar efeitos benéficos',
  bloqueio_bonus: 'Bloqueio de efeitos benéficos', bloqueio_cura: 'Bloqueio de cura', golpes: 'Vários golpes',
  buffs: 'Dar efeitos benéficos ao time', controle: 'Congelar, atordoar ou reduzir velocidade',
} as const
export type Funcao = keyof typeof FUNCOES

/**
 * How each weak point in the rules file is met: by skills, by element, or by the crit stat.
 * An empty list is advice with no monster to point at.
 */
export const FRAQUEZAS: Record<string, Funcao[] | { elemento: string } | { critico: number }> = {
  'Limpeza de efeitos': ['limpeza'],
  'Quebra de defesa': ['quebra_def'],
  'Redução da barra de ataque': ['barra'],
  'Cura e aumento de DEF e ATQ': ['cura', 'aumento_def', 'aumento_atk'],
  'Quebra de ataque': ['quebra_atk'],
  'Remoção da imunidade': ['tirar_bonus'],
  'Remoção de efeitos': ['tirar_bonus'],
  'Habilidades de vários golpes': ['golpes'],
  'Bloqueio de cura': ['bloqueio_cura'],
  'Aumento de ATQ': ['aumento_atk'],
  'Bloqueio de efeitos benéficos': ['bloqueio_bonus'],
  'Aumento da barra de ataque do seu time': ['barra_time'],
  Cura: ['cura'],
  'Efeitos benéficos (cada um devolve 5% de crítico)': ['buffs'],
  'Congelar, atordoar e reduzir velocidade': ['controle'],
  'Monstros de Trevas': { elemento: 'Trevas' },
  'Monstros de Fogo': { elemento: 'Fogo' },
  'Taxa crítica de 100%': { critico: 100 },
  'Luta curta, antes do turno 20': [],
}

type Ficha = { elemento: string; antigo: boolean; funcoes: Partial<Record<Funcao, string[]>> }
const FICHAS = new Map(Object.entries(habilidades as Record<string, Ficha>).map(([nome, f]) => [normalizar(nome), f]))
export const fichaDe = (nome: string) => FICHAS.get(normalizar(nome)) ?? FICHAS.get(especie(nome))

export type Quem = { nome: string; noTime: boolean; habilidades: string; antigo: boolean }

/** Owned monsters that do something, the chosen team first. */
export function quemFaz(alvo: Funcao | { elemento: string } | { critico: number }, monstros: Monstro[], time: string[]): Quem[] {
  const noTime = new Set(time.map(normalizar))
  return monstros
    .flatMap((m) => {
      const f = fichaDe(m.nome)
      let habilidades = ''
      if (typeof alvo === 'string') {
        if (!f?.funcoes[alvo]) return []
        habilidades = f.funcoes[alvo].join(', ')
      } else if ('elemento' in alvo) {
        if (f?.elemento !== alvo.elemento) return []
      } else if ((m.taxa_crit ?? 0) < alvo.critico) return []
      return [{ nome: m.nome, noTime: noTime.has(normalizar(m.nome)), habilidades, antigo: typeof alvo === 'string' && !!f?.antigo }]
    })
    .sort((a, b) => Number(b.noTime) - Number(a.noTime))
}
