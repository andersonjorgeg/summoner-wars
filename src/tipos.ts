import type { Runa } from './runas'

export const CAMPOS = {
  vel_base: 'Velocidade base',
  vel_bonus: 'Velocidade bônus',
  vel_total: 'Velocidade total',
  vel_masmorra: 'Velocidade na masmorra',
  hp: 'HP',
  atk: 'ATK',
  def: 'DEF',
  taxa_crit: 'Taxa crítica',
  dano_crit: 'Dano crítico',
  precisao: 'Precisão',
  resistencia: 'Resistência',
  hp_base: 'HP base',
  atk_base: 'ATK base',
  def_base: 'DEF base',
} as const

export type Campo = keyof typeof CAMPOS
export const CAMPOS_NUMERICOS = Object.keys(CAMPOS) as Campo[]

export type Monstro = { id?: number; nome: string; runas: string } & Record<Campo, number | null>

export type Meta = {
  campo: Campo
  op: 'gte' | 'igual_a' | 'maior_que'
  valor: number | null
  ref: string | null
  tipo: 'minimo' | 'recomendado' | 'exemplo'
  aplica_a: string | null
  fonte: string
  data: string
  url: string
}

export type Vaga = {
  posicao: number
  opcoes: string[]
  lider: boolean
  elemento: string | null
  papel: string | null
  runas: string[]
  principais: string[]
  nota: string
  metas: Meta[]
}

export type Time = {
  id: string
  conteudo_id: string
  nome: string
  avulsos: boolean
  tempo_medio_s: number | null
  ordem_de_turno: boolean
  observacao: string
  fonte: string
  data: string
  url: string
  metasGerais: Meta[]
  membros: Vaga[]
}

/** `regras`: the user's own goals for this content, by normalized monster name. */
export type Conteudo = { id: string; nome: string; times: Time[]; regras: Record<string, Meta[]> }

export type Dados = {
  monstros: Monstro[]
  runas: Runa[]
  conteudos: Conteudo[]
  papeis: Record<string, string>
  atualizadoEm: string
}
