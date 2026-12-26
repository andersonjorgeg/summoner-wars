import { BlobNotFoundError, del, get, head, list, put } from '@vercel/blob'

// Public on purpose (the user's choice): anyone with the address may read and write.
// Every change keeps the previous version so it can be undone.

const CAMPOS = [
  'vel_base', 'vel_bonus', 'vel_total', 'vel_masmorra', 'hp', 'atk', 'def', 'taxa_crit', 'dano_crit',
  'precisao', 'resistencia', 'hp_base', 'atk_base', 'def_base',
]
const VERSOES = 100

export type Registro = { chave: string; nome: string; ts: number; excluido?: boolean; [campo: string]: unknown }
export type Banco = Record<string, Registro>
export type Armazenamento = {
  ler(): Promise<{ banco: Banco; etag: string } | null>
  /** Must fail when the data changed since `etag` was read (or already exists, without one). */
  gravar(banco: Banco, etag?: string): Promise<void>
  arquivar(banco: Banco): Promise<void>
  versoes(): Promise<string[]>
  versao(nome: string): Promise<Banco | null>
}

const normalizar = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').trim().toLowerCase()

class Invalido extends Error {}

function ler(item: any, repetidos: Map<string, number>, agora: number): Partial<Registro> & Registro {
  const nome = typeof item?.nome === 'string' ? item.nome.trim() : ''
  if (!nome || nome.length > 60) throw new Invalido('Todo monstro precisa de um nome com até 60 letras.')
  const n = (repetidos.get(normalizar(nome)) ?? 0) + 1
  repetidos.set(normalizar(nome), n)
  const chave = typeof item.chave === 'string' && item.chave.length <= 80 ? item.chave : `${normalizar(nome)}#${n}`
  const ts = Number.isFinite(item.ts) ? Math.min(item.ts, agora) : agora
  if (item.excluido) return { chave, nome, ts, excluido: true }
  const limpo: Registro = { chave, nome, ts }
  if (typeof item.runas === 'string') limpo.runas = item.runas.slice(0, 200)
  for (const campo of CAMPOS) {
    if (!(campo in item)) continue
    const v = item[campo]
    if (v !== null && !(Number.isInteger(v) && v >= 0 && v <= 1_000_000)) throw new Invalido(`${nome}: valor inválido em ${campo}.`)
    limpo[campo] = v
  }
  return limpo
}

/** Newest change wins, monster by monster. Fields not sent are kept. */
export function mesclar(banco: Banco, lista: unknown, agora = Date.now()): { banco: Banco; mudou: boolean } {
  if (!Array.isArray(lista) || lista.length > 500) throw new Invalido('Envie "monstros" como uma lista de até 500 itens.')
  const novo = { ...banco }
  const repetidos = new Map<string, number>()
  let mudou = false
  for (const item of lista) {
    const r = ler(item, repetidos, agora)
    const antigo = novo[r.chave]
    if (antigo && r.ts <= antigo.ts) continue
    const junto: Registro = r.excluido || !antigo || antigo.excluido ? r : { ...antigo, ...r }
    // A speed total sent alone keeps the base and recomputes the bonus.
    if (!junto.excluido && typeof r.vel_total === 'number' && !('vel_bonus' in r) && typeof junto.vel_base === 'number') {
      if (r.vel_total >= junto.vel_base) junto.vel_bonus = r.vel_total - junto.vel_base
      else junto.vel_base = junto.vel_bonus = null
    }
    novo[r.chave] = junto
    mudou = true
  }
  if (Object.keys(novo).length > 1000) throw new Invalido('Limite de 1000 monstros.')
  return { banco: novo, mudou }
}

/** Brings an old version back as a new change, so every device accepts it. */
function voltar(atual: Banco, versao: Banco, agora: number): Banco {
  const chaves = new Set([...Object.keys(atual), ...Object.keys(versao)])
  return Object.fromEntries([...chaves].map((chave) => {
    const r = versao[chave]
    return [chave, r && !r.excluido ? { ...r, ts: agora } : { chave, nome: (r ?? atual[chave]).nome, ts: agora, excluido: true }]
  }))
}

const INSTRUCOES = {
  o_que_e: 'Monstros do Summoners War cadastrados no SW Runas. Leia com GET e altere com POST neste mesmo endereço.',
  como_alterar: 'POST com Content-Type application/json. Envie só os monstros e campos que mudaram, com o nome exato daqui.',
  exemplo: { monstros: [{ nome: 'Kro A', hp: 19000, vel_total: 159, precisao: 35 }] },
  campos: 'hp, atk, def, vel_total, taxa_crit, dano_crit, precisao, resistencia, vel_base, vel_bonus, vel_masmorra (inteiros; null se não souber), runas (texto).',
  regras: 'Não invente números: se estiver ilegível, pergunte. Um nome que não existe cria um monstro novo. Não apague monstros.',
}

const json = (dados: unknown, status = 200) => Response.json(dados, { status, headers: { 'Cache-Control': 'no-store' } })

export async function ver(armazenamento: Armazenamento) {
  const banco = (await armazenamento.ler())?.banco ?? {}
  const monstros = Object.values(banco).filter((r) => !r.excluido).map(({ chave, ts, ...m }) => m)
  return json({ instrucoes: INSTRUCOES, monstros, versoes: await armazenamento.versoes() })
}

export async function alterar(armazenamento: Armazenamento, pedido: Request) {
  try {
    const texto = await pedido.text()
    if (texto.length > 300_000) throw new Invalido('Envio grande demais.')
    let corpo: any
    try {
      corpo = JSON.parse(texto)
    } catch {
      throw new Invalido('O corpo não é um JSON válido.')
    }
    for (let tentativa = 1; ; tentativa++) {
      const atual = await armazenamento.ler()
      let resultado: { banco: Banco; mudou: boolean }
      if (typeof corpo?.restaurar === 'string') {
        const versao = await armazenamento.versao(corpo.restaurar)
        if (!versao) throw new Invalido('Versão não encontrada.')
        resultado = { banco: voltar(atual?.banco ?? {}, versao, Date.now()), mudou: true }
      } else resultado = mesclar(atual?.banco ?? {}, corpo?.monstros)
      if (resultado.mudou) {
        try {
          await armazenamento.gravar(resultado.banco, atual?.etag)
        } catch (e) {
          if (tentativa < 3) continue // someone else wrote in between: merge again
          throw e
        }
        if (atual) await armazenamento.arquivar(atual.banco)
      }
      return json({ registros: Object.values(resultado.banco) })
    }
  } catch (e) {
    if (e instanceof Invalido) return json({ erro: e.message }, 400)
    console.error(e)
    const { name, message } = e as Error
    return json({ erro: `Falha ao gravar no servidor. ${name}: ${message}` }, 500)
  }
}

const ATUAL = 'dados.json'
const PASTA = 'historico/'

// The ETag comes from head(): the one on a download can differ from what `ifMatch` accepts
// (large files are compressed on the way), which made every write fail.
// head() goes first, so a change in between makes the write fail and retry, never overwrite.
async function baixar(caminho: string) {
  let etag: string
  try {
    etag = (await head(caminho)).etag
  } catch (e) {
    if (e instanceof BlobNotFoundError) return null
    throw e
  }
  const r = await get(caminho, { access: 'private', useCache: false })
  if (!r || r.statusCode !== 200) return null
  return { banco: (await new Response(r.stream).json()) as Banco, etag }
}
const enviar = (caminho: string, banco: Banco, etag?: string) =>
  put(caminho, JSON.stringify(banco), {
    access: 'private', contentType: 'application/json', addRandomSuffix: false,
    ...(etag ? { ifMatch: etag, allowOverwrite: true } : {}),
  })

const blob: Armazenamento = {
  ler: () => baixar(ATUAL),
  gravar: async (banco, etag) => void (await enviar(ATUAL, banco, etag)),
  async arquivar(banco) {
    await enviar(`${PASTA}${new Date().toISOString().replace(/[:.]/g, '-')}.json`, banco)
    const antigas = (await list({ prefix: PASTA })).blobs.map((b) => b.pathname).sort().slice(0, -VERSOES)
    if (antigas.length) await del(antigas)
  },
  versoes: async () =>
    (await list({ prefix: PASTA })).blobs.map((b) => b.pathname.slice(PASTA.length, -5)).sort().reverse(),
  versao: async (nome) => (/^[\w-]+$/.test(nome) ? ((await baixar(`${PASTA}${nome}.json`))?.banco ?? null) : null),
}

export const GET = () => ver(blob)
export const POST = (pedido: Request) => alterar(blob, pedido)
