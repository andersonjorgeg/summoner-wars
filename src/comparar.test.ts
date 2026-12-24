import sqlite3InitModule from '@sqlite.org/sqlite-wasm'
import { beforeAll, describe, expect, it } from 'vitest'
import { aFaltar, aplica, avaliar, escalar, metasDaVaga, monstroRef, normalizar, posicaoDoLider } from './comparar'
import { carregar, conferirBanco, criarEsquema, nomearCopias, salvarMonstro, semear, substituirMonstros, validarMonstro, importarRunas } from './db/repo'
import investirJson from './investir.json'
import metasJson from './metas.json'
import regrasJson from './regras.json'
import { sugerirTrocas, type Runa } from './runas'
import { CAMPOS_NUMERICOS, type Dados, type Monstro } from './tipos'

let sqlite3: any
let dados: Dados

const novoBanco = () => {
  const db = new sqlite3.oo1.DB(':memory:')
  criarEsquema(db)
  semear(db, metasJson, regrasJson)
  return db
}

beforeAll(async () => {
  sqlite3 = await sqlite3InitModule()
  dados = carregar(novoBanco())
})

const monstro = (nome: string, campos: Partial<Monstro> = {}): Monstro =>
  ({ nome, runas: '', ...Object.fromEntries(CAMPOS_NUMERICOS.map((c) => [c, null])), ...campos }) as Monstro

const time = (id: string) => dados.conteudos.flatMap((c) => c.times).find((t) => t.id === id)!
const vaga = (timeId: string, nome: string) => time(timeId).membros.find((v) => v.opcoes.includes(nome))!
const meta = (timeId: string, nome: string, campo: string, tipo = 'minimo') =>
  metasDaVaga(time(timeId), vaga(timeId, nome)).find((m) => m.campo === campo && m.tipo === tipo)!

describe('casos pedidos', () => {
  it('Julie com bônus 74: faltam 12', () => {
    const r = avaliar(meta('drag_speed', 'Julie', 'vel_bonus'), monstro('Julie', { vel_bonus: 74 }))
    expect(r).toMatchObject({ status: 'falta', falta: 12 })
  })
  it('Julie com bônus 86: OK', () => {
    expect(avaliar(meta('drag_speed', 'Julie', 'vel_bonus'), monstro('Julie', { vel_bonus: 86 })).status).toBe('ok')
  })
  it('Silver Tail sem velocidade na masmorra: informe o valor', () => {
    expect(avaliar(meta('gig_rapido', 'Silver Tail', 'vel_masmorra'), monstro('Silver Tail')).status).toBe('informe')
  })
  it('exemplo nunca reprova', () => {
    const r = avaliar(meta('gig_rapido', 'Luna', 'dano_crit', 'exemplo'), monstro('Luna', { dano_crit: 200 }))
    expect(r).toMatchObject({ status: 'referencia', atual: 200, alvo: 245 })
  })
  it('Teon 203 e Kyle 204: precisa ser igual', () => {
    const r = avaliar(meta('drag_facil', 'Teon', 'vel_masmorra'), monstro('Teon', { vel_masmorra: 203 }), monstro('Kyle', { vel_masmorra: 204 }))
    expect(r.status).toBe('diferente')
  })
  it('Spectra 200 e Tyron 200: precisa ser maior', () => {
    const maior = metasDaVaga(time('toa_f2p'), vaga('toa_f2p', 'Spectra')).find((m) => m.op === 'maior_que')!
    const r = avaliar(maior, monstro('Spectra', { vel_total: 200 }), monstro('Tyron', { vel_total: 200 }))
    expect(r).toMatchObject({ status: 'falta', falta: 1 })
  })
  it('Fran na Torre: sem meta', () => {
    expect(metasDaVaga(time('toa_f2p'), vaga('toa_f2p', 'Fran'))).toEqual([])
  })
  it('Tyron com precisão 45: faltam 15', () => {
    expect(avaliar(meta('toa_f2p', 'Tyron', 'precisao'), monstro('Tyron', { precisao: 45 }))).toMatchObject({ falta: 15 })
  })
})

describe('regras', () => {
  it('velocidade total é base mais bônus', () => {
    const r = avaliar(meta('toa_f2p', 'Tyron', 'vel_total'), monstro('Tyron', { vel_base: 100, vel_bonus: 60 }))
    expect(r).toMatchObject({ atual: 160, falta: 10 })
  })
  it('metas gerais respeitam elemento e papel', () => {
    const campos = (nome: string) => metasDaVaga(time('drag_inicial'), vaga('drag_inicial', nome)).map((m) => [m.campo, m.valor])
    expect(campos('Verdehile')).toEqual([['hp', 19000]])
    expect(campos('Kiel')).toEqual([['hp', 17000]])
    expect(campos('Loren')).toEqual([['hp', 19000], ['precisao', 65], ['vel_total', 170]])
    expect(() => aplica('cor == azul', { elemento: null, papel: null })).toThrow()
  })
  it('não repete monstro e usa só um Kro', () => {
    const kros = [monstro('Kro', { id: 1 }), monstro('Kro', { id: 2 }), monstro('Veromos', { id: 3 })]
    const e = escalar(time('gig_inicial'), kros, { 0: 2 })
    expect([...e.values()].map((m) => m.id).sort()).toEqual([2, 3])
  })
  it('Kyle na vaga do Dhalsim serve de referência', () => {
    const t = time('drag_speed')
    const e = escalar(t, [monstro('Kyle', { id: 1 })])
    expect(monstroRef(t, e, 'Dhalsim')?.nome).toBe('Kyle')
  })
})

describe('banco', () => {
  it('atualizar metas não apaga monstros', () => {
    const db = novoBanco()
    salvarMonstro(db, monstro('Loren', { vel_base: 103, vel_bonus: 116 }))
    semear(db, metasJson, regrasJson)
    const d = carregar(db)
    expect(d.monstros).toMatchObject([{ nome: 'Loren', vel_total: 219 }])
    expect(d.conteudos).toHaveLength(4)
    expect(() => conferirBanco(db)).not.toThrow()
  })
  it('importação inválida não apaga a lista atual', () => {
    const db = novoBanco()
    salvarMonstro(db, monstro('Fran'))
    expect(() => substituirMonstros(db, [monstro('Loren'), { nome: '' }])).toThrow()
    expect(carregar(db).monstros.map((m) => m.nome)).toEqual(['Fran'])
    expect(() => validarMonstro({ nome: 'X', hp: -1 })).toThrow()
  })
  it('recusa banco de outro app', () => {
    expect(() => conferirBanco(new sqlite3.oo1.DB(':memory:'))).toThrow()
  })
})

describe('minhas regras', () => {
  // [nome, hp, atk, def, vel, taxa crítica, dano crítico, precisão]
  const meus = ([
    ['Veromos', 35327, 951, 1095, 171, 32, 54, 76], ['Loren', 31154, 1282, 772, 219, 25, 50, 76],
    ['Fran', 25691, 1032, 960, 177, 56, 69, 16], ['Shannon', 33314, 939, 1122, 208, 15, 59, 57],
    ['Kro A', 13683, 2516, 964, 144, 80, 166, 7], ['Kro B', 15217, 2499, 967, 159, 61, 130, 11],
    ['Verdehile', 20420, 2381, 817, 142, 100, 135, 0], ['Tyron', 34052, 1030, 834, 178, 28, 50, 91],
    ['Lushen', 17964, 2935, 666, 117, 69, 161, 13], ['Eirgar', 17825, 2220, 968, 168, 77, 149, 51],
  ] as const).map(([nome, hp, atk, def, vel_total, taxa_crit, dano_crit, precisao], id) =>
    monstro(nome, { id, hp, atk, def, vel_total, taxa_crit, dano_crit, precisao }))

  const faltas = (conteudoId: string, timeId: string) => {
    const c = dados.conteudos.find((x) => x.id === conteudoId)!
    const t = c.times.find((x) => x.id === timeId)!
    const e = escalar(t, meus)
    return t.membros.flatMap((v) => {
      const m = e.get(v.posicao)
      if (!m) return []
      return metasDaVaga(t, v, c.regras, m.nome).flatMap((meta) => {
        const r = avaliar(meta, m)
        return r.status === 'falta' ? [`${m.nome} ${meta.campo} ${r.falta}`] : []
      })
    })
  }

  it('reproduz as tabelas do arquivo', () => {
    expect(faltas('gigantes_b12', 'gigantes_b12_meu')).toEqual(['Kro A hp 5317', 'Kro A precisao 28'])
    expect(faltas('dragoes_b12', 'dragoes_b12_meu')).toEqual(['Shannon precisao 8'])
    expect(faltas('toa', 'toa_meu')).toEqual(['Verdehile vel_total 18', 'Verdehile hp 1580'])
    expect(faltas('toa', 'toa_reservas')).toEqual(['Lushen vel_total 53', 'Lushen taxa_crit 6'])
    expect(faltas('punisher_b12', 'punisher_b12_meu')).toEqual([])
  })
  it('valem nos times dos guias onde o monstro não tinha meta', () => {
    expect(faltas('gigantes_b12', 'gig_inicial')).toEqual(['Kro A hp 5317', 'Kro A precisao 28'])
  })
  it('não apagam meta de outro campo do guia', () => {
    const c = dados.conteudos.find((x) => x.id === 'dragoes_b12')!
    const t = time('drag_facil')
    const metas = metasDaVaga(t, vaga('drag_facil', 'Loren'), c.regras, 'Loren')
    expect(metas.map((m) => [m.campo, m.valor])).toEqual([['vel_bonus', 126], ['precisao', 75]])
    expect(c.regras[normalizar('Fran')].map((m) => m.campo)).toEqual(['hp', 'vel_total'])
  })
  it('marca o líder de cada time', () => {
    const lider = (conteudoId: string, timeId: string) => {
      const t = dados.conteudos.find((c) => c.id === conteudoId)!.times.find((x) => x.id === timeId)!
      const p = posicaoDoLider(t, escalar(t, meus))
      return p === undefined ? null : t.membros[p].opcoes[0]
    }
    expect(lider('gigantes_b12', 'gigantes_b12_meu')).toBe('Veromos')
    expect(lider('gigantes_b12', 'gig_inicial')).toBe('Veromos')
    expect(lider('dragoes_b12', 'dragoes_b12_meu')).toBe('Verdehile')
    expect(lider('toa', 'toa_meu')).toBe('Tyron')
    expect(lider('punisher_b12', 'punisher_b12_meu')).toBeNull()
  })
  it('indica quem runar', () => {
    const c = dados.conteudos.find((x) => x.id === 'toa')!
    const runar = aFaltar(c.times.find((t) => t.id === 'toa_meu')!, meus, c.regras)
    expect(runar.map((r) => [r.monstro.nome, r.faltas.map((f) => f.campo)])).toEqual([['Verdehile', ['vel_total', 'hp']]])
  })
  it('todo monstro indicado diz como conseguir', () => {
    const indicados = Object.values(investirJson.conteudos).flat().map((i) => i.monstro)
    expect(indicados.filter((n) => !(n in investirJson.monstros))).toEqual([])
    expect(Object.keys(investirJson.conteudos)).toEqual(dados.conteudos.map((c) => c.id))
  })
  it('nomeia os dois Kro como A e B', () => {
    const db = novoBanco()
    salvarMonstro(db, monstro('Kro', { hp: 13683 }))
    salvarMonstro(db, monstro('Kro', { hp: 15217 }))
    nomearCopias(db)
    nomearCopias(db)
    expect(carregar(db).monstros.map((m) => [m.nome, m.hp])).toEqual([['Kro A', 13683], ['Kro B', 15217]])
  })
})

describe('runas', () => {
  const runa = (id: number, espaco: number, tipo: string, valor: number, extra: Partial<Runa> = {}) =>
    ({ id, espaco, conjunto: 'Will', estrelas: 6, nivel: 12, principal: { tipo, valor }, inato: null, subs: [], monstro: '', ...extra }) as Runa
  const kro = monstro('Kro A', { hp: 13000, hp_base: 10000, atk: 900, atk_base: 700, def: 600, def_base: 500, vel_total: 150, vel_base: 100, precisao: 10 })
  const equipadas = [['atk', 100], ['vel', 30], ['def', 100], ['hp_pct', 20], ['hp', 1000], ['atk_pct', 20]].map(([t, v], i) =>
    runa(i + 1, i + 1, t as string, v as number, { monstro: 'Kro A' }))
  const goal = (campo: string, valor: number) => ({ campo, valor, op: 'gte', tipo: 'recomendado', ref: null }) as any

  it('troca só o necessário e calcula % sobre a base', () => {
    const melhor = runa(7, 6, 'precisao', 40)
    const s = sugerirTrocas(kro, [goal('precisao', 45), goal('hp', 13000)], [...equipadas, melhor], [melhor])
    expect(s).toMatchObject({ status: 'troca', atende: true, trocas: [{ entra: { id: 7 }, sai: { id: 6 } }] })
  })
  it('monta um conjunto para usar o bônus', () => {
    const energia = [runa(8, 4, 'hp_pct', 20, { conjunto: 'Energy' }), runa(9, 5, 'hp', 1000, { conjunto: 'Energy' })]
    const s = sugerirTrocas(kro, [goal('hp', 14500)], [...equipadas, ...energia], energia)
    expect(s).toMatchObject({ atende: true, efeito: [{ campo: 'hp', antes: 13000, depois: 14500, alvo: 14500 }] })
  })
  it('não quebra uma meta já atingida', () => {
    const lenta = runa(10, 2, 'hp_pct', 50)
    expect(sugerirTrocas(kro, [goal('hp', 15000), goal('vel_total', 150)], [...equipadas, lenta], [lenta])).toEqual({ status: 'sem_troca' })
  })
  it('sem as 6 runas ou sem status base, pede o que falta', () => {
    expect(sugerirTrocas(kro, [goal('hp', 20000)], [], [])).toMatchObject({ status: 'incompleto' })
    expect(sugerirTrocas({ ...kro, hp_base: null }, [goal('hp', 20000)], equipadas, [])).toMatchObject({ status: 'incompleto' })
    expect(sugerirTrocas(kro, [goal('hp', 10000)], equipadas, [])).toBeNull()
  })
  it('importa tudo ou nada', () => {
    const db = novoBanco()
    salvarMonstro(db, monstro('Kro A'))
    importarRunas(db, [runa(1, 1, 'atk', 100, { monstro: 'Kro A' })], false)
    expect(() => importarRunas(db, [runa(2, 2, 'vel', 30), runa(3, 1, 'atk', 90, { monstro: 'Kro A' })], false)).toThrow('espaço 1')
    expect(() => importarRunas(db, [runa(2, 4, 'vel', 30)], true)).toThrow('não aceita')
    expect(carregar(db).runas).toHaveLength(1)
  })
  it('banco antigo ganha as colunas novas', () => {
    const db = novoBanco()
    db.exec('ALTER TABLE monstros DROP COLUMN hp_base; DROP TABLE runas')
    conferirBanco(db)
    criarEsquema(db)
    salvarMonstro(db, monstro('Fran', { hp_base: 9000 }))
    expect(carregar(db).monstros[0].hp_base).toBe(9000)
  })
})
