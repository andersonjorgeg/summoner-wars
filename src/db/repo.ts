import { comTotal, normalizar } from '../comparar'
import { validarRuna, type Runa } from '../runas'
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
    CREATE TABLE IF NOT EXISTS runas (id INTEGER PRIMARY KEY, monstro TEXT NOT NULL, dados TEXT NOT NULL);
  `)
  // Databases created by earlier versions lack the newer monster columns.
  const colunas = new Set(linhas(db, 'PRAGMA table_info(monstros)').map((r) => r.name))
  for (const c of CAMPOS_NUMERICOS) if (!colunas.has(c)) db.exec(`ALTER TABLE monstros ADD COLUMN ${c} INTEGER`)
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

const MINHAS = ['_meu', '_reservas']

/** The two copies registered as "Kro" become "Kro A" and "Kro B", in the order they were added. */
export function nomearCopias(db: Banco) {
  const kros = linhas(db, `SELECT id FROM monstros WHERE nome = 'Kro' ORDER BY id`)
  if (kros.length !== 2 || linhas(db, `SELECT 1 FROM monstros WHERE nome IN ('Kro A', 'Kro B')`).length) return
  kros.forEach((k, i) => db.exec({ sql: 'UPDATE monstros SET nome = ? WHERE id = ?', bind: [`Kro ${'AB'[i]}`, k.id] }))
}

/** Replaces only the goal tables; monsters and user settings are never touched. */
export function semear(db: Banco, json: any, regras?: any) {
  db.transaction(() => {
    db.exec('DELETE FROM metas; DELETE FROM time_monstros; DELETE FROM times; DELETE FROM conteudos;')

    const inserirMeta = (meta: any, timeId: string, posicao: number | null, fonteDoTime: string) => {
      const f = json.fontes[meta.fonte ?? fonteDoTime] ?? regras.fontes[meta.fonte]
      inserir(db, 'metas', {
        time_id: timeId, posicao, campo: meta.campo, op: meta.op, valor: meta.valor ?? null,
        ref: meta.ref ?? null, tipo: meta.tipo, aplica_a: meta.aplica_a ?? null,
        fonte: f.nome, data: f.data, url: f.url,
      })
    }

    const inserirTime = (conteudoId: string, ordem: number, t: any, gerais: any[]) => {
      const f = t.fonte ? json.fontes[t.fonte] : { nome: '', data: '', url: '' }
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

    // The user's own teams come first in each content. They have no single source: each goal carries its own.
    regras?.conteudos.forEach((c: any, i: number) => {
      if (!json.conteudos.some((x: any) => x.id === c.id))
        inserir(db, 'conteudos', { id: c.id, nome: c.nome, ordem: json.conteudos.length + i })
      const membro = (nome: string) => {
        const item = c.itens.find((x: any) => x.monstro === nome)
        return {
          opcoes: [nome], runas: [item.runas], nota: item.obs, papel: item.funcao, lider: item.lider,
          metas: item.metas.map((m: any) => ({
            campo: m.campo === 'vel' ? 'vel_total' : m.campo, valor: m.valor, fonte: m.fonte, op: 'gte', tipo: 'recomendado',
          })),
        }
      }
      const observacao = `${c.nota} A velocidade é a da tela de status; as fontes não dizem se consideram torres e líder.`
      inserirTime(c.id, -2, { id: `${c.id}_meu`, nome: 'Meu time', observacao, membros: c.time.map(membro) }, [])
      const fora = c.itens.map((x: any) => x.monstro).filter((n: string) => !c.time.includes(n))
      if (fora.length)
        inserirTime(c.id, -1, { id: `${c.id}_reservas`, nome: 'Minhas reservas', avulsos: true, membros: fora.map(membro) }, [])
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
    runas: linhas(db, 'SELECT * FROM runas ORDER BY monstro, id').map((r): Runa => ({ ...JSON.parse(r.dados), id: r.id, monstro: r.monstro })),
    monstros: linhas(db, 'SELECT * FROM monstros ORDER BY nome COLLATE NOCASE, id') as Monstro[],
    conteudos: linhas(db, 'SELECT * FROM conteudos ORDER BY ordem').map((c) => {
      const doConteudo = times.filter((t) => t.conteudo_id === c.id)
      const minhas = doConteudo.filter((t) => MINHAS.some((s) => t.id === c.id + s)).flatMap((t) => t.membros)
      return {
        id: c.id, nome: c.nome, times: doConteudo,
        regras: Object.fromEntries(minhas.map((v) => [normalizar(v.opcoes[0]), v.metas])),
      }
    }),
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
  // Runes point to their monster by name, so a rename takes them along.
  db.exec({ sql: 'UPDATE runas SET monstro = ? WHERE monstro = (SELECT nome FROM monstros WHERE id = ?)', bind: [limpo.nome, monstro.id] })
  db.exec({
    sql: `UPDATE monstros SET ${colunas.map((c) => `${c} = ?`).join(', ')} WHERE id = ?`,
    bind: [...Object.values(limpo), monstro.id],
  })
}

export function excluirMonstro(db: Banco, id: number) {
  db.exec({ sql: 'DELETE FROM monstros WHERE id = ?', bind: [id] })
}

function gravarRuna(db: Banco, runa: Runa, id?: number) {
  const { monstro, id: _, ...dados } = runa
  if (monstro) {
    if (!linhas(db, 'SELECT 1 FROM monstros WHERE nome = ?', [monstro]).length)
      throw new Error(`Não há monstro chamado "${monstro}" no cadastro.`)
    const ocupado = linhas(db, 'SELECT id, dados FROM runas WHERE monstro = ?', [monstro])
      .some((r) => r.id !== id && JSON.parse(r.dados).espaco === runa.espaco)
    if (ocupado) throw new Error(`${monstro} já tem uma runa no espaço ${runa.espaco}.`)
  }
  const linha = { monstro, dados: JSON.stringify(dados) }
  if (id == null) return inserir(db, 'runas', linha)
  db.exec({ sql: 'UPDATE runas SET monstro = ?, dados = ? WHERE id = ?', bind: [linha.monstro, linha.dados, id] })
}

export function salvarRuna(db: Banco, runa: Runa) {
  gravarRuna(db, validarRuna(runa), runa.id)
}

export function excluirRuna(db: Banco, id: number) {
  db.exec({ sql: 'DELETE FROM runas WHERE id = ?', bind: [id] })
}

/** All or nothing: one bad rune leaves the database as it was. */
export function importarRunas(db: Banco, lista: unknown, substituir: boolean) {
  if (!Array.isArray(lista) || !lista.length) throw new Error('Não há uma lista "runas" com itens.')
  const limpas = lista.map(validarRuna)
  db.transaction(() => {
    if (substituir) db.exec('DELETE FROM runas')
    for (const r of limpas) gravarRuna(db, r)
  })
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
  if (!TABELAS.every((t) => tabelas.has(t)) || !['id', 'nome', 'runas', ...CAMPOS_NUMERICOS.filter((c) => !c.endsWith('_base') || c === 'vel_base')].every((c) => colunas.has(c)))
    throw new Error('Este arquivo não é um backup do SW Runas.')
}
