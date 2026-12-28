import sqlite3InitModule from '@sqlite.org/sqlite-wasm'
import { beforeAll, describe, expect, it } from 'vitest'
import { aFaltar, aplica, avaliar, editarStatus, progresso, pronto, escalar, metasDaVaga, monstroRef, normalizar, posicaoDoLider } from './comparar'
import { carregar, conferirBanco, criarEsquema, nomearCopias, salvarMonstro, semear, substituirMonstros, validarMonstro, consegui, semearObter, adicionarMonstros, paraSincronizar, aplicarSync, excluirMonstro } from './db/repo'
import investirJson from './investir.json'
import mobsJson from './mobs.json'
import fichasJson from './fichas.json'
import { INICIAIS, ler } from './diario'
import { passos } from './guia'
import { salvarGuia } from './db/repo'
import { alterar, mesclar, ver, type Armazenamento, type Banco as Nuvem } from '../api/monstros'
import { fichaDe, FRAQUEZAS, quemFaz } from './funcoes'
import metasJson from './metas.json'
import regrasJson from './regras.json'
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
    expect(d.conteudos).toHaveLength(7)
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

  it('compara os times com a versão 3', () => {
    expect(faltas('gigantes_b12', 'gigantes_b12_meu')).toEqual(['Kro A hp 5317', 'Kro A precisao 28', 'Kro A taxa_crit 20'])
    expect(faltas('dragoes_b12', 'dragoes_b12_meu')).toEqual(['Shannon precisao 8'])
    expect(faltas('cripta_b12', 'cripta_b12_meu')).toEqual([
      'Eirgar taxa_crit 23', 'Kro A vel_total 15', 'Kro A taxa_crit 20', 'Kro A precisao 28',
      'Kro B taxa_crit 39', 'Kro B precisao 24',
    ])
  })
  it('as metas do arquivo substituem as do guia no mesmo campo e mantêm as outras', () => {
    const c = dados.conteudos.find((x) => x.id === 'dragoes_b12')!
    const metas = metasDaVaga(time('drag_facil'), vaga('drag_facil', 'Loren'), c.regras, 'Loren')
    expect(metas.map((m) => [m.campo, m.valor])).toEqual([['hp', 19000], ['precisao', 65], ['vel_total', 170], ['vel_bonus', 126]])
  })
  it('todo time tem 5 e as reservas ficam no conteúdo certo', () => {
    for (const c of dados.conteudos) expect(c.times.find((t) => t.id === `${c.id}_meu`)!.membros).toHaveLength(5)
    const reservas = dados.conteudos.map((c) => c.times.find((t) => t.id === `${c.id}_reservas`)?.membros.map((v) => v.opcoes[0]))
    expect(reservas.filter(Boolean)).toEqual([['Sath'], ['Kaki'], ['Lushen', 'Shannon']])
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
    expect(lider('cripta_b12', 'cripta_b12_meu')).toBe('Verdehile')
    expect(lider('reino_espiritual_b12', 'reino_espiritual_b12_meu')).toBeNull()
  })
  it('indica quem runar', () => {
    const c = dados.conteudos.find((x) => x.id === 'toa')!
    const runar = aFaltar(c.times.find((t) => t.id === 'toa_meu')!, meus, c.regras)
    expect(runar.map((r) => [r.monstro.nome, r.faltas.map((f) => f.campo)])).toEqual([['Verdehile', ['vel_total', 'hp']]])
  })
  it('todo monstro indicado diz como conseguir', () => {
    const indicados = Object.values(investirJson.conteudos).flat().map((i) => i.monstro)
    const conhecidos = new Set([...Object.keys(investirJson.monstros), ...mobsJson.map((o) => o.nome)])
    expect(indicados.filter((n) => !conhecidos.has(n))).toEqual([])
    expect(dados.conteudos.map((c) => c.id)).toEqual(expect.arrayContaining(Object.keys(investirJson.conteudos)))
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

describe('situação da meta', () => {
  const meta35 = { campo: 'precisao', op: 'gte', valor: 35, tipo: 'sugestao', ref: null, minha: true } as any
  const com = (precisao: number | null) => monstro('X', { precisao })
  it('abaixo: falta', () => expect(avaliar(meta35, com(34))).toMatchObject({ status: 'falta', falta: 1 }))
  it('igual: chegou', () => expect(avaliar(meta35, com(35)).status).toBe('ok'))
  it('acima: chegou', () => expect(avaliar(meta35, com(36)).status).toBe('ok'))
  it('vazio não é zero', () => expect(avaliar(meta35, com(null)).status).toBe('informe'))
  it('meta exemplo das suas regras também conta', () => {
    expect(avaliar({ ...meta35, tipo: 'exemplo' }, com(34)).status).toBe('falta')
  })
  it('progresso arredonda para baixo e para em 100', () => {
    expect([progresso(34, 35), progresso(35, 35), progresso(70, 35), progresso(0, 35)]).toEqual([97, 100, 100, 0])
  })
  it('pronto só com todas as metas', () => {
    expect([pronto(com(35), [meta35]), pronto(com(34), [meta35]), pronto(com(null), [meta35]), pronto(undefined, [meta35])])
      .toEqual([true, false, false, false])
  })
  it('editar a velocidade total mantém a base e refaz o bônus', () => {
    const m = monstro('X', { vel_base: 100, vel_bonus: 20, vel_total: 120 })
    expect(editarStatus(m, 'vel_total', 150)).toMatchObject({ vel_base: 100, vel_bonus: 50, vel_total: 150 })
    expect(editarStatus(m, 'vel_total', null)).toMatchObject({ vel_base: null, vel_bonus: null, vel_total: null })
  })
  it('o banco guarda só as metas, sem chegou ou falta', () => {
    const colunas = novoBanco().exec({ sql: 'PRAGMA table_info(metas)', rowMode: 'object', returnValue: 'resultRows' })
    expect(colunas.map((c: any) => c.name)).toEqual(['conteudo_id', 'monstro', 'campo', 'valor', 'tipo', 'fonte'])
  })
})

describe('mobs', () => {
  it('preenche os nomes do jogo pelo arquivo de textos', () => {
    const db = novoBanco()
    semearObter(db, [{ nome: 'Raoq', grupo: 'Farmar', como: 'farmar em {Faimon Volcano}' }], { 'Faimon Volcano': 'Vulcão' })
    expect(carregar(db).obter).toEqual([{ nome: 'Raoq', grupo: 'Farmar', como: 'farmar em Vulcão' }])
  })
  it('consegui cadastra sem status e não duplica nem apaga', () => {
    const db = novoBanco()
    salvarMonstro(db, monstro('Fran', { hp: 100 }))
    consegui(db, 'Raoq')
    consegui(db, 'Raoq')
    consegui(db, 'fran')
    expect(carregar(db).monstros.map((m) => [m.nome, m.hp])).toEqual([['Fran', 100], ['Raoq', null]])
  })
  it('adicionar não apaga nem altera quem já existe', () => {
    const db = novoBanco()
    salvarMonstro(db, monstro('Fran', { hp: 100 }))
    adicionarMonstros(db, [monstro('fran', { hp: 1 }), monstro('Curinga', { hp: 3795 })])
    expect(carregar(db).monstros.map((m) => [m.nome, m.hp])).toEqual([['Curinga', 3795], ['Fran', 100]])
  })
  it('banco da versão anterior abre sem perder monstros', () => {
    const db = novoBanco()
    salvarMonstro(db, monstro('Fran'))
    db.exec('DROP TABLE metas; CREATE TABLE metas (id INTEGER PRIMARY KEY, time_id TEXT); DROP TABLE obter')
    conferirBanco(db)
    criarEsquema(db)
    semear(db, metasJson, regrasJson)
    expect(carregar(db).monstros.map((m) => m.nome)).toEqual(['Fran'])
  })
})

describe('funções contra o chefe', () => {
  it('todo ponto fraco das regras é tratado', () => {
    const fracos = regrasJson.conteudos.flatMap((c) => c.pontos_fracos)
    expect(fracos.filter((f) => !(f in FRAQUEZAS))).toEqual([])
  })
  it('lista quem faz a função, com o time primeiro', () => {
    const meus = [monstro('Homem Lagarto'), monstro('Eirgar'), monstro('Fran')]
    expect(quemFaz('bloqueio_bonus', meus, ['Eirgar']).map((q) => [q.nome, q.noTime, q.habilidades])).toEqual([
      ['Eirgar', true, '2'], ['Homem Lagarto', false, '2'],
    ])
  })
  it('acha a ficha das cópias do Kro e separa os de mesmo nome', () => {
    expect(fichaDe('Kro B')?.elemento).toBe('Trevas')
    expect([fichaDe('Guarda Élfico')?.elemento, fichaDe('Guarda Élfico (Trevas)')?.elemento]).toEqual(['Luz', 'Trevas'])
  })
})

describe('servidor', () => {
  const memoria = () => {
    let dados: { banco: Nuvem; etag: string } | null = null
    const historico: Nuvem[] = []
    const a: Armazenamento = {
      ler: async () => dados,
      gravar: async (banco, etag) => {
        if (etag !== dados?.etag) throw new Error('mudou')
        dados = { banco, etag: String(Math.random()) }
      },
      arquivar: async (b) => void historico.push(b),
      versoes: async () => historico.map((_, i) => `v${i}`).reverse(),
      versao: async (n) => historico[Number(n.slice(1))] ?? null,
    }
    return a
  }
  const post = async (a: Armazenamento, corpo: unknown) =>
    (await alterar(a, new Request('http://x/api/monstros', { method: 'POST', body: JSON.stringify(corpo) }))).json()
  const nomes = async (a: Armazenamento) => ((await (await ver(a)).json()).monstros as any[]).map((m) => [m.nome, m.hp])
  const sincronizar = async (db: any, a: Armazenamento) => aplicarSync(db, (await post(a, { monstros: paraSincronizar(db) })).registros)

  it('a mais nova vence e campo não enviado fica', () => {
    const um = mesclar({}, [{ nome: 'Kro A', hp: 100, atk: 5, ts: 10 }]).banco
    expect(mesclar(um, [{ nome: 'kro a', hp: 90, ts: 9 }]).mudou).toBe(false)
    expect(mesclar(um, [{ nome: 'Kro A', hp: 200 }]).banco['kro a#1']).toMatchObject({ hp: 200, atk: 5 })
  })
  it('recusa valores inválidos', () => {
    for (const ruim of [[{ nome: '' }], [{ nome: 'X', hp: -1 }], [{ nome: 'X', hp: '10' }], 'x'])
      expect(() => mesclar({}, ruim)).toThrow()
  })
  it('a IA altera e o celular recebe; excluir no celular chega ao servidor', async () => {
    const a = memoria()
    const db = novoBanco()
    salvarMonstro(db, monstro('Fran', { hp: 100 }))
    salvarMonstro(db, monstro('Loren', { hp: 50 }))
    await sincronizar(db, a)
    await new Promise((r) => setTimeout(r, 5))
    await post(a, { monstros: [{ nome: 'Fran', hp: 200 }, { nome: 'Raoq', hp: 1 }] })
    expect(await sincronizar(db, a)).toBe(true)
    expect(carregar(db).monstros.map((m) => [m.nome, m.hp])).toEqual([['Fran', 200], ['Loren', 50], ['Raoq', 1]])
    await new Promise((r) => setTimeout(r, 5))
    excluirMonstro(db, carregar(db).monstros.find((m) => m.nome === 'Loren')!.id!)
    await sincronizar(db, a)
    expect(await nomes(a)).toEqual([['Fran', 200], ['Raoq', 1]])
    const outro = novoBanco()
    await sincronizar(outro, a)
    expect(carregar(outro).monstros.map((m) => m.nome)).toEqual(['Fran', 'Raoq'])
  })
  it('desfaz para uma versão anterior', async () => {
    const a = memoria()
    await post(a, { monstros: [{ nome: 'Fran', hp: 100 }] })
    await new Promise((r) => setTimeout(r, 5))
    await post(a, { monstros: [{ nome: 'Fran', hp: 1 }, { nome: 'Lixo' }] })
    await new Promise((r) => setTimeout(r, 5))
    await post(a, { restaurar: 'v0' })
    expect(await nomes(a)).toEqual([['Fran', 100]])
  })
})

describe('fichas', () => {
  const f = fichasJson as unknown as Record<string, { classe?: string; habilidades: string[]; passiva: string | null }>
  it('classifica os 84 e corrige o Sath', () => {
    const total = (c: string) => Object.values(f).filter((x) => x.classe === c).length
    expect(['USAR', 'INVESTIR', 'GUARDAR', 'FOOD'].map(total)).toEqual([16, 3, 61, 4])
    expect(f.Sath.passiva).toBeNull()
    expect(f.Sath.habilidades).toHaveLength(3)
  })
})

describe('guia', () => {
  it('segue os andares, os status e o que foi marcado', () => {
    const db = novoBanco()
    semear(db, metasJson, regrasJson)
    salvarMonstro(db, monstro('Lushen', { taxa_crit: 69 }))
    const feito = () => Object.fromEntries(passos(carregar(db)).map((p) => [p.id, p.feito]))
    expect(feito()).toMatchObject({ colleen40: false, necropole_10: false, lushen: false, necropole_metas: false })
    salvarGuia(db, 'andar:necropole', '10')
    salvarGuia(db, 'feito:colleen40', '1')
    salvarMonstro(db, { ...carregar(db).monstros[0], taxa_crit: 75 })
    expect(feito()).toMatchObject({ colleen40: true, necropole_10: true, necropole_11: false, lushen: true })
    expect(() => salvarGuia(db, 'papel:x', '1')).toThrow()
  })
})

describe('diário', () => {
  it('desmarca em outro dia e mantém as tarefas do usuário', () => {
    const salvo = JSON.stringify({ itens: ['a', 'b'], dia: '2026-12-27', feitos: ['a'] })
    expect(ler(salvo, '2026-12-27').feitos).toEqual(['a'])
    expect(ler(salvo, '2026-12-28')).toEqual({ itens: ['a', 'b'], dia: '2026-12-28', feitos: [] })
    expect(ler(null, '2026-12-27').itens).toEqual(INICIAIS)
    expect(ler('lixo', '2026-12-27').itens).toEqual(INICIAIS)
  })
})

describe('equipe da comunidade', () => {
  it('fica na Necrópole, com os cinco do jogo com metas próprias', () => {
    const db = novoBanco()
    semear(db, metasJson, regrasJson)
    const t = carregar(db).conteudos.find((c) => c.id === 'necropole_b12')!.times[1]
    expect(t.id).toBe('necropole_b12_comunidade')
    expect(t.membros.map((v) => v.opcoes[0])).toEqual(['Lapis', 'Kro', 'Fran', 'Loren', 'Raoq'])
    expect(t.membros.map((v) => v.metas.map((m) => `${m.campo}:${m.valor}`).sort().join())).toEqual([
      'hp:19000,precisao:45', 'hp:19000,precisao:45,taxa_crit:100', 'hp:19000',
      'hp:19000,precisao:45', 'hp:19000,precisao:45,taxa_crit:100',
    ])
    const escalados = [...escalar(t, ['Lapis', 'Kro A', 'Fran', 'Loren', 'Raoq'].map((n, id) => ({ ...monstro(n), id }))).values()]
    expect(escalados).toHaveLength(5)
  })
})
