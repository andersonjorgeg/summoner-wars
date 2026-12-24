import sqlite3InitModule from '@sqlite.org/sqlite-wasm'
import { beforeAll, describe, expect, it } from 'vitest'
import { aplica, avaliar, escalar, metasDaVaga, monstroRef } from './comparar'
import { carregar, conferirBanco, criarEsquema, salvarMonstro, semear, substituirMonstros, validarMonstro } from './db/repo'
import metasJson from './metas.json'
import { CAMPOS_NUMERICOS, type Dados, type Monstro } from './tipos'

let sqlite3: any
let dados: Dados

const novoBanco = () => {
  const db = new sqlite3.oo1.DB(':memory:')
  criarEsquema(db)
  semear(db, metasJson)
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
    semear(db, metasJson)
    const d = carregar(db)
    expect(d.monstros).toMatchObject([{ nome: 'Loren', vel_total: 219 }])
    expect(d.conteudos).toHaveLength(3)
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
