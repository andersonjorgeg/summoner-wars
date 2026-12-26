import sqlite3InitModule from '@sqlite.org/sqlite-wasm'
import metasJson from '../metas.json'
import mobsJson from '../mobs.json'
import textosJson from '../textos.json'
import regrasJson from '../regras.json'
import * as repo from './repo'

const ARQUIVO = '/sw-runas.db'
const COPIA = '/sw-runas.anterior.db'

let pool: any
let db: any

function abrir() {
  db = new pool.OpfsSAHPoolDb(ARQUIVO)
}

function preparar() {
  repo.criarEsquema(db)
  repo.semear(db, metasJson, regrasJson)
  repo.nomearCopias(db)
  repo.semearObter(db, mobsJson, textosJson)
}

async function iniciar() {
  // Held for the worker's lifetime: a second tab gets a clear message instead of a storage error.
  const livre = await new Promise<boolean>((resolve) => {
    navigator.locks.request('sw-runas', { ifAvailable: true }, (lock) => {
      resolve(!!lock)
      return lock ? new Promise(() => {}) : undefined
    })
  })
  if (!livre) throw new Error('O app já está aberto em outra aba.')
  const sqlite3 = await sqlite3InitModule()
  pool = await sqlite3.installOpfsSAHPoolVfs({})
  abrir()
  preparar()
}

const pronto = iniciar()

async function importarBanco(bytes: Uint8Array) {
  if (new TextDecoder().decode(bytes.slice(0, 15)) !== 'SQLite format 3')
    throw new Error('Este arquivo não é um banco SQLite.')
  const anterior: Uint8Array = await pool.exportFile(ARQUIVO)
  await pool.importDb(COPIA, anterior)
  db.close()
  try {
    await pool.importDb(ARQUIVO, bytes)
    abrir()
    repo.conferirBanco(db)
    preparar()
    repo.marcarTudoAlterado(db)
  } catch (e) {
    db?.close()
    await pool.importDb(ARQUIVO, anterior)
    abrir()
    throw e
  }
}

const metodos: Record<string, (arg: any) => unknown> = {
  carregar: () => repo.carregar(db),
  salvarMonstro: (m) => repo.salvarMonstro(db, m),
  excluirMonstro: (id) => repo.excluirMonstro(db, id),
  substituirMonstros: (lista) => {
    repo.substituirMonstros(db, lista)
    repo.nomearCopias(db)
  },
  consegui: (nome) => repo.consegui(db, nome),
  adicionarMonstros: (lista) => repo.adicionarMonstros(db, lista),
  paraSincronizar: () => repo.paraSincronizar(db),
  aplicarSync: (registros) => repo.aplicarSync(db, registros),
  salvarGuia: ({ chave, valor }) => repo.salvarGuia(db, chave, valor),
  salvarPapel: ({ chave, papel }) => repo.salvarPapel(db, chave, papel),
  exportar: () => pool.exportFile(ARQUIVO),
  importar: importarBanco,
}

// One request at a time, so nothing touches the database while an import is swapping it.
let fila: Promise<unknown> = pronto.catch(() => {})

self.onmessage = ({ data: { id, metodo, arg } }) => {
  fila = fila.then(async () => {
    try {
      await pronto
      self.postMessage({ id, ok: await metodos[metodo](arg) })
    } catch (e) {
      self.postMessage({ id, erro: e instanceof Error ? e.message : String(e) })
    }
  })
}
