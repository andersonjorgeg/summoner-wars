import { comTotal, normalizar } from '../comparar'
import { CAMPOS_NUMERICOS, type Dados, type Meta, type Monstro, type Obter, type Time, type Vaga } from '../tipos'

/** The slice of sqlite-wasm's oo1.DB used here. */
export type Banco = {
  exec(opts: string | { sql: string; bind?: unknown[]; rowMode?: 'object'; returnValue?: 'resultRows' }): any
  transaction(fn: () => void): unknown
}

const TABELAS = ['monstros', 'conteudos', 'times', 'time_monstros', 'metas', 'config']

export function criarEsquema(db: Banco) {
  // The first releases kept the guide goals in "metas"; that name now holds the user's goals.
  if (linhas(db, 'PRAGMA table_info(metas)').some((c) => c.name === 'time_id')) db.exec('DROP TABLE metas')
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
    CREATE TABLE IF NOT EXISTS metas_guias (
      id INTEGER PRIMARY KEY, time_id TEXT, posicao INTEGER, campo TEXT, op TEXT, valor INTEGER,
      ref TEXT, tipo TEXT, aplica_a TEXT, fonte TEXT, data TEXT, url TEXT);
    CREATE TABLE IF NOT EXISTS config (chave TEXT PRIMARY KEY, valor TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS metas (
      conteudo_id TEXT NOT NULL, monstro TEXT NOT NULL, campo TEXT NOT NULL, valor REAL NOT NULL,
      tipo TEXT NOT NULL, fonte TEXT NOT NULL, PRIMARY KEY (conteudo_id, monstro, campo));
    CREATE TABLE IF NOT EXISTS obter (nome TEXT PRIMARY KEY, grupo TEXT NOT NULL, como TEXT NOT NULL, ordem INTEGER);
  `)
  const colunas = new Set(linhas(db, 'PRAGMA table_info(monstros)').map((r) => r.name))
  for (const c of CAMPOS_NUMERICOS) if (!colunas.has(c)) db.exec(`ALTER TABLE monstros ADD COLUMN ${c} INTEGER`)
  // When each monster last changed, for syncing with the server.
  if (!colunas.has('alterado_em')) db.exec('ALTER TABLE monstros ADD COLUMN alterado_em INTEGER')
  db.exec('CREATE TABLE IF NOT EXISTS excluidos (chave TEXT PRIMARY KEY, nome TEXT NOT NULL, ts INTEGER NOT NULL)')
  if (!linhas(db, 'PRAGMA table_info(conteudos)').some((c) => c.name === 'chefe')) db.exec('ALTER TABLE conteudos ADD COLUMN chefe TEXT')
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

/** The two copies registered as "Kro" become "Kro A" and "Kro B", in the order they were added. */
export function nomearCopias(db: Banco) {
  const kros = linhas(db, `SELECT id FROM monstros WHERE nome = 'Kro' ORDER BY id`)
  if (kros.length !== 2 || linhas(db, `SELECT 1 FROM monstros WHERE nome IN ('Kro A', 'Kro B')`).length) return
  kros.forEach((k, i) => db.exec({ sql: 'UPDATE monstros SET nome = ? WHERE id = ?', bind: [`Kro ${'AB'[i]}`, k.id] }))
}

/** Replaces only the goal tables; monsters and user settings are never touched. */
export function semear(db: Banco, json: any, regras?: any) {
  db.transaction(() => {
    db.exec('DELETE FROM metas; DELETE FROM metas_guias; DELETE FROM time_monstros; DELETE FROM times; DELETE FROM conteudos;')

    const inserirMeta = (meta: any, timeId: string, posicao: number | null, fonteDoTime: string) => {
      const f = json.fontes[meta.fonte ?? fonteDoTime]
      inserir(db, 'metas_guias', {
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

    // The user's own teams come first in each content; their goals live in "metas", by monster.
    regras?.conteudos.forEach((c: any, i: number) => {
      if (!json.conteudos.some((x: any) => x.id === c.id)) inserir(db, 'conteudos', { id: c.id, nome: c.nome, ordem: i })
      const { elemento_chefe, pontos_fortes, pontos_fracos, evitar } = c
      db.exec({
        sql: 'UPDATE conteudos SET nome = ?, ordem = ?, chefe = ? WHERE id = ?',
        bind: [c.nome, i, JSON.stringify({ elemento_chefe, pontos_fortes, pontos_fracos, evitar }), c.id],
      })
      // A reserve's note starts with the content it helps in, e.g. "Torre: apoio".
      const reservas = regras.reservas.filter((r: any) => c.nome.startsWith(r.ajuda.split(':')[0]))
      for (const item of [...c.itens, ...reservas])
        for (const m of item.metas)
          inserir(db, 'metas', {
            conteudo_id: c.id, monstro: item.monstro, campo: m.campo === 'vel' ? 'vel_total' : m.campo,
            valor: m.valor, tipo: m.tipo, fonte: m.fonte,
          })
      const membro = (item: any) => ({
        opcoes: [item.monstro], papel: item.ajuda, lider: item.ajuda.startsWith('Líder'), metas: [],
      })
      const observacao = `${c.nota} A velocidade é a total da tela de status.`
      const time = c.time.map((n: string) => membro(c.itens.find((x: any) => x.monstro === n)))
      inserirTime(c.id, -2, { id: `${c.id}_meu`, nome: 'Meu time', observacao, membros: time }, [])
      if (c.comunidade) {
        const { nome, observacao, membros } = c.comunidade
        inserirTime(c.id, -1.5, { id: `${c.id}_comunidade`, nome, observacao, membros: membros.map((x: any) => ({ ...membro(x), metas: x.metas })) }, [])
      }
      if (reservas.length)
        inserirTime(c.id, -1, { id: `${c.id}_reservas`, nome: 'Minhas reservas', avulsos: true, membros: reservas.map(membro) }, [])
    })
    if (regras) db.exec({ sql: `INSERT OR REPLACE INTO config VALUES ('fontes', ?)`, bind: [JSON.stringify(regras.fontes)] })

    db.exec({ sql: `INSERT OR REPLACE INTO config VALUES ('metas_atualizado_em', ?)`, bind: [json.atualizado_em] })
  })
}

export function carregar(db: Banco): Dados {
  const metas = linhas(db, 'SELECT * FROM metas_guias ORDER BY id') as (Meta & { time_id: string; posicao: number | null })[]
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
  const fontes = JSON.parse(config.fontes ?? '{}')
  const minhas = linhas(db, 'SELECT * FROM metas ORDER BY rowid')
  return {
    obter: linhas(db, 'SELECT nome, grupo, como FROM obter ORDER BY ordem'),
    monstros: linhas(db, 'SELECT * FROM monstros ORDER BY nome COLLATE NOCASE, id') as Monstro[],
    conteudos: linhas(db, 'SELECT * FROM conteudos ORDER BY ordem').map((c) => {
      const regras: Record<string, Meta[]> = {}
      for (const m of minhas.filter((x) => x.conteudo_id === c.id))
        (regras[normalizar(m.monstro)] ??= []).push({
          campo: m.campo, op: 'gte', valor: m.valor, ref: null, tipo: m.tipo, aplica_a: null, minha: true,
          fonte: fontes[m.fonte]?.nome ?? m.fonte, url: fontes[m.fonte]?.url ?? '', data: '',
        })
      return { id: c.id, nome: c.nome, chefe: c.chefe ? JSON.parse(c.chefe) : null, times: times.filter((t) => t.conteudo_id === c.id), regras }
    }),
    papeis: Object.fromEntries(
      Object.entries(config).filter(([k]) => k.startsWith('papel:')).map(([k, v]) => [k.slice(6), v]),
    ),
    guia: Object.fromEntries(Object.entries(config).filter(([k]) => k.startsWith('andar:') || k.startsWith('feito:'))),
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

/** Monsters keyed as the server keys them: normalized name plus position among namesakes. */
function porChave(db: Banco) {
  const vezes = new Map<string, number>()
  return new Map<string, any>(linhas(db, 'SELECT * FROM monstros ORDER BY id').map((m) => {
    const nome = normalizar(m.nome)
    vezes.set(nome, (vezes.get(nome) ?? 0) + 1)
    return [`${nome}#${vezes.get(nome)}`, m]
  }))
}

/** Records what disappeared since `antes`, so the server drops it too. */
function marcarExcluidos(db: Banco, antes: Map<string, any>) {
  const agora = Date.now()
  const atuais = porChave(db)
  for (const [chave, m] of antes)
    if (!atuais.has(chave)) db.exec({ sql: 'INSERT OR REPLACE INTO excluidos VALUES (?, ?, ?)', bind: [chave, m.nome, agora] })
  for (const chave of atuais.keys()) db.exec({ sql: 'DELETE FROM excluidos WHERE chave = ?', bind: [chave] })
}

function atualizar(db: Banco, id: number, dados: Record<string, unknown>) {
  db.exec({
    sql: `UPDATE monstros SET ${Object.keys(dados).map((c) => `${c} = ?`).join(', ')} WHERE id = ?`,
    bind: [...Object.values(dados), id],
  })
}

export function salvarMonstro(db: Banco, monstro: Monstro) {
  const limpo = { ...validarMonstro(monstro), alterado_em: Date.now() }
  const antes = porChave(db)
  if (monstro.id == null) inserir(db, 'monstros', limpo)
  else atualizar(db, monstro.id, limpo)
  marcarExcluidos(db, antes)
}

export function excluirMonstro(db: Banco, id: number) {
  const antes = porChave(db)
  db.exec({ sql: 'DELETE FROM monstros WHERE id = ?', bind: [id] })
  // Namesakes change position, so they are sent again.
  db.exec({ sql: 'UPDATE monstros SET alterado_em = ? WHERE nome = ?', bind: [Date.now(), [...antes.values()].find((m) => m.id === id)?.nome ?? ''] })
  marcarExcluidos(db, antes)
}

/** Replaces the whole monster list; validates everything before deleting anything. */
export function substituirMonstros(db: Banco, lista: unknown) {
  if (!Array.isArray(lista) || !lista.length) throw new Error('O arquivo não tem uma lista de monstros.')
  const limpos = lista.map(validarMonstro)
  const antes = porChave(db)
  db.transaction(() => {
    db.exec('DELETE FROM monstros')
    for (const m of limpos) inserir(db, 'monstros', { ...m, alterado_em: Date.now() })
    marcarExcluidos(db, antes)
  })
}

export function paraSincronizar(db: Banco) {
  const monstros = [...porChave(db)].map(([chave, { id, alterado_em, ...m }]) => ({ ...m, chave, ts: alterado_em ?? 0 }))
  return [...monstros, ...linhas(db, 'SELECT * FROM excluidos').map((e) => ({ ...e, excluido: true }))]
}

/** Applies what the server has that is newer than this phone. Returns whether anything changed. */
export function aplicarSync(db: Banco, registros: any[]) {
  let mudou = false
  db.transaction(() => {
    const locais = porChave(db)
    for (const r of registros) {
      const local = locais.get(r.chave)
      if (r.excluido) {
        if (local && (local.alterado_em ?? 0) <= r.ts) {
          db.exec({ sql: 'DELETE FROM monstros WHERE id = ?', bind: [local.id] })
          db.exec({ sql: 'INSERT OR REPLACE INTO excluidos VALUES (?, ?, ?)', bind: [r.chave, r.nome, r.ts] })
          mudou = true
        }
        continue
      }
      if (local ? r.ts <= (local.alterado_em ?? 0) : linhas(db, 'SELECT 1 FROM excluidos WHERE chave = ? AND ts >= ?', [r.chave, r.ts]).length)
        continue
      const limpo = { ...validarMonstro(r), alterado_em: r.ts }
      if (local) atualizar(db, local.id, limpo)
      else inserir(db, 'monstros', limpo)
      db.exec({ sql: 'DELETE FROM excluidos WHERE chave = ?', bind: [r.chave] })
      mudou = true
    }
  })
  return mudou
}

/** A restored backup is the newest change there is. */
export function marcarTudoAlterado(db: Banco) {
  db.exec({ sql: 'UPDATE monstros SET alterado_em = ?', bind: [Date.now()] })
  db.exec('DELETE FROM excluidos')
}

/** Where to get each missing monster, with the game's names filled in from the texts file. */
export function semearObter(db: Banco, lista: Obter[], textos: Record<string, string>) {
  db.transaction(() => {
    db.exec('DELETE FROM obter')
    lista.forEach((o, ordem) =>
      inserir(db, 'obter', { ...o, como: o.como.replace(/\{([^}]+)\}/g, (_, chave) => textos[chave] ?? chave), ordem }))
  })
}

/** A monster just obtained enters the list with no status until the user fills it in. */
export function consegui(db: Banco, nome: string) {
  if (!linhas(db, 'SELECT 1 FROM monstros WHERE nome = ? COLLATE NOCASE', [nome]).length)
    salvarMonstro(db, { nome, runas: '' } as Monstro)
}

/** Adds only names not yet registered: nothing is removed or changed. */
export function adicionarMonstros(db: Banco, lista: unknown) {
  if (!Array.isArray(lista) || !lista.length) throw new Error('O arquivo não tem uma lista de monstros.')
  const limpos = lista.map(validarMonstro)
  db.transaction(() => {
    const nomes = new Set(linhas(db, 'SELECT nome FROM monstros').map((m) => normalizar(m.nome)))
    for (const m of limpos) if (!nomes.has(normalizar(m.nome))) inserir(db, 'monstros', { ...m, alterado_em: Date.now() })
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

export function salvarGuia(db: Banco, chave: string, valor: string) {
  if (!/^(andar|feito):\w+$/.test(chave)) throw new Error('Item do guia inválido.')
  db.exec({ sql: 'INSERT OR REPLACE INTO config VALUES (?, ?)', bind: [chave, valor] })
}
