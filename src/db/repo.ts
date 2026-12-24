import { comTotal } from '../comparar'
import { CAMPOS_NUMERICOS, type Dados, type Meta, type Monstro, type Time, type Vaga } from '../tipos'

/** The slice of sqlite-wasm's oo1.DB used here. */
export type Banco = {
  exec(opts: string | { sql: string; bind?: unknown[]; rowMode?: 'object'; returnValue?: 'resultRows' }): any
  transaction(fn: () => void): unknown
}

const TABELAS = ['monstros', 'conteudos', 'times', 'time_monstros', 'metas', 'config']

export function criarEsquema(db: Banco) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS monstros (
      id INTEGER PRIMARY KEY, nome TEXT NOT NULL, runas TEXT NOT NULL DEFAULT '',
      ${CAMPOS_NUMERICOS.map((c) => `${c} INTEGER`).join(', ')});
    CREATE TABLE IF NOT EXISTS conteudos (id TEXT PRIMARY KEY, nome TEXT NOT NULL, ordem INTEGER);
    CREATE TABLE IF NOT EXISTS times (
      id TEXT PRIMARY KEY, conteudo_id TEXT, nome TEXT, avulsos INTEGER, tempo_medio_s INTEGER,
      ordem_de_turno INTEGER, observacao TEXT, fonte TEXT, data TEXT, url TEXT, ordem INTEGER);
    CREATE TABLE IF NOT EXISTS time_monstros (
      time_id TEXT, posicao INTEGER, opcoes TEXT, lider INTEGER, elemento TEXT, papel TEXT,
      runas TEXT, principais TEXT, nota TEXT, PRIMARY KEY (time_id, posicao));
    CREATE TABLE IF NOT EXISTS metas (
      id INTEGER PRIMARY KEY, time_id TEXT, posicao INTEGER, campo TEXT, op TEXT, valor INTEGER,
      ref TEXT, tipo TEXT, aplica_a TEXT, fonte TEXT, data TEXT, url TEXT);
    CREATE TABLE IF NOT EXISTS config (chave TEXT PRIMARY KEY, valor TEXT NOT NULL);
  `)
}

const linhas = (db: Banco, sql: string, bind?: unknown[]): any[] =>
  db.exec({ sql, bind, rowMode: 'object', returnValue: 'resultRows' })

function inserir(db: Banco, tabela: string, dados: Record<string, unknown>) {
  const colunas = Object.keys(dados)
  db.exec({
    sql: `INSERT INTO ${tabela} (${colunas.join(',')}) VALUES (${colunas.map(() => '?').join(',')})`,
    bind: Object.values(dados),
  })
}

/** Replaces only the goal tables; monsters and user settings are never touched. */
export function semear(db: Banco, json: any) {
  db.transaction(() => {
    db.exec('DELETE FROM metas; DELETE FROM time_monstros; DELETE FROM times; DELETE FROM conteudos;')

    const inserirMeta = (meta: any, timeId: string, posicao: number | null, fonteDoTime: string) => {
      const f = json.fontes[meta.fonte ?? fonteDoTime]
      inserir(db, 'metas', {
        time_id: timeId, posicao, campo: meta.campo, op: meta.op, valor: meta.valor ?? null,
        ref: meta.ref ?? null, tipo: meta.tipo, aplica_a: meta.aplica_a ?? null,
        fonte: f.nome, data: f.data, url: f.url,
      })
    }

    const inserirTime = (conteudoId: string, ordem: number, t: any, gerais: any[]) => {
      const f = json.fontes[t.fonte]
      inserir(db, 'times', {
        id: t.id, conteudo_id: conteudoId, nome: t.nome, avulsos: t.avulsos ? 1 : 0,
        tempo_medio_s: t.tempo_medio_s ?? null, ordem_de_turno: t.ordem_de_turno ? 1 : 0,
        observacao: t.observacao ?? '', fonte: f.nome, data: f.data, url: f.url, ordem,
      })
      for (const g of [...gerais, ...(t.metas_gerais ?? [])]) inserirMeta(g, t.id, null, t.fonte)
      t.membros.forEach((v: any, posicao: number) => {
        inserir(db, 'time_monstros', {
          time_id: t.id, posicao, opcoes: JSON.stringify(v.opcoes), lider: v.lider ? 1 : 0,
          elemento: v.elemento ?? null, papel: v.papel ?? null, runas: JSON.stringify(v.runas ?? []),
          principais: JSON.stringify(v.principais ?? []), nota: v.nota ?? '',
        })
        for (const meta of v.metas) inserirMeta(meta, t.id, posicao, t.fonte)
      })
    }

    json.conteudos.forEach((c: any, i: number) => {
      inserir(db, 'conteudos', { id: c.id, nome: c.nome, ordem: i })
      const times = [...c.times]
      const avulsos = c.monstros_avulsos
      if (avulsos) {
        times.push({
          id: `${c.id}_avulsos`, nome: 'Outros monstros', avulsos: true, fonte: avulsos.fonte,
          observacao: avulsos.observacao,
          membros: avulsos.lista.map(({ nome, runas, ...metas }: any) => ({
            opcoes: [nome], runas: [runas],
            metas: Object.entries(metas).map(([campo, valor]) => ({ campo, valor, op: avulsos.op, tipo: avulsos.tipo })),
          })),
        })
      }
      times.forEach((t, ordem) => inserirTime(c.id, ordem, t, c.metas_gerais ?? []))
    })

    db.exec({ sql: `INSERT OR REPLACE INTO config VALUES ('metas_atualizado_em', ?)`, bind: [json.atualizado_em] })
  })
}

export function carregar(db: Banco): Dados {
  const metas = linhas(db, 'SELECT * FROM metas ORDER BY id') as (Meta & { time_id: string; posicao: number | null })[]
  const vagas = linhas(db, 'SELECT * FROM time_monstros ORDER BY posicao')
  const times = linhas(db, 'SELECT * FROM times ORDER BY ordem').map((t): Time => ({
    ...t,
    avulsos: !!t.avulsos,
    ordem_de_turno: !!t.ordem_de_turno,
    metasGerais: metas.filter((m) => m.time_id === t.id && m.posicao === null),
    membros: vagas.filter((v) => v.time_id === t.id).map((v): Vaga => ({
      ...v,
      lider: !!v.lider,
      opcoes: JSON.parse(v.opcoes),
      runas: JSON.parse(v.runas),
      principais: JSON.parse(v.principais),
      metas: metas.filter((m) => m.time_id === t.id && m.posicao === v.posicao),
    })),
  }))
  const config: Record<string, string> = Object.fromEntries(
    linhas(db, 'SELECT * FROM config').map((r) => [r.chave, r.valor]),
  )
  return {
    monstros: linhas(db, 'SELECT * FROM monstros ORDER BY nome COLLATE NOCASE, id') as Monstro[],
    conteudos: linhas(db, 'SELECT * FROM conteudos ORDER BY ordem').map((c) => ({
      id: c.id, nome: c.nome, times: times.filter((t) => t.conteudo_id === c.id),
    })),
    papeis: Object.fromEntries(
      Object.entries(config).filter(([k]) => k.startsWith('papel:')).map(([k, v]) => [k.slice(6), v]),
    ),
    atualizadoEm: config.metas_atualizado_em ?? '',
  }
}

export function validarMonstro(m: any): Monstro {
  const nome = typeof m?.nome === 'string' ? m.nome.trim() : ''
  if (!nome) throw new Error('Todo monstro precisa de um nome.')
  const limpo = { nome, runas: typeof m.runas === 'string' ? m.runas.trim() : '' } as Monstro
  for (const campo of CAMPOS_NUMERICOS) {
    const v = m[campo] ?? null
    if (v !== null && !(Number.isInteger(v) && v >= 0)) throw new Error(`${nome}: valor inválido em ${campo}.`)
    limpo[campo] = v
  }
  return comTotal(limpo)
}

export function salvarMonstro(db: Banco, monstro: Monstro) {
  const limpo = validarMonstro(monstro)
  if (monstro.id == null) return inserir(db, 'monstros', limpo)
  const colunas = Object.keys(limpo)
  db.exec({
    sql: `UPDATE monstros SET ${colunas.map((c) => `${c} = ?`).join(', ')} WHERE id = ?`,
    bind: [...Object.values(limpo), monstro.id],
  })
}

export function excluirMonstro(db: Banco, id: number) {
  db.exec({ sql: 'DELETE FROM monstros WHERE id = ?', bind: [id] })
}

/** Replaces the whole monster list; validates everything before deleting anything. */
export function substituirMonstros(db: Banco, lista: unknown) {
  if (!Array.isArray(lista) || !lista.length) throw new Error('O arquivo não tem uma lista de monstros.')
  const limpos = lista.map(validarMonstro)
  db.transaction(() => {
    db.exec('DELETE FROM monstros')
    for (const m of limpos) inserir(db, 'monstros', m)
  })
}

export function salvarPapel(db: Banco, chave: string, papel: string) {
  db.exec({ sql: 'INSERT OR REPLACE INTO config VALUES (?, ?)', bind: [`papel:${chave}`, papel] })
}

/** Throws unless the database is intact and has every table and monster column this app reads. */
export function conferirBanco(db: Banco) {
  if (linhas(db, 'PRAGMA integrity_check')[0].integrity_check !== 'ok') throw new Error('O arquivo está corrompido.')
  const tabelas = new Set(linhas(db, `SELECT name FROM sqlite_master WHERE type = 'table'`).map((r) => r.name))
  const colunas = new Set(linhas(db, 'PRAGMA table_info(monstros)').map((r) => r.name))
  if (!TABELAS.every((t) => tabelas.has(t)) || !['id', 'nome', 'runas', ...CAMPOS_NUMERICOS].every((c) => colunas.has(c)))
    throw new Error('Este arquivo não é um backup do SW Runas.')
}
