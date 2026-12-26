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
} as const

export type Campo = keyof typeof CAMPOS
export const CAMPOS_NUMERICOS = Object.keys(CAMPOS) as Campo[]

export type Monstro = { id?: number; nome: string; runas: string } & Record<Campo, number | null>

export type Meta = {
  campo: Campo
  op: 'gte' | 'igual_a' | 'maior_que'
  valor: number | null
  ref: string | null
  tipo: 'minimo' | 'recomendado' | 'exemplo' | 'guia' | 'sugestao'
  /** Set on the user's own goals: they always count, even the "exemplo" ones. */
  minha?: boolean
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
export type Chefe = { elemento_chefe: string; pontos_fortes: string[]; pontos_fracos: string[]; evitar: string[] }
export type Conteudo = { id: string; nome: string; chefe: Chefe | null; times: Time[]; regras: Record<string, Meta[]> }
export type Obter = { nome: string; grupo: string; como: string }

export type Dados = {
  monstros: Monstro[]
  conteudos: Conteudo[]
  obter: Obter[]
  papeis: Record<string, string>
  /** Cleared floors (andar:x) and ticked steps (feito:x). */
  guia: Record<string, string>
  atualizadoEm: string
}
