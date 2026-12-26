import { describe, expect, it, vi } from 'vitest'

// Behaves like the real store: a compressed download carries a weak ETag that writes reject.
const arquivos = vi.hoisted(() => new Map<string, { texto: string; etag: string }>())
vi.mock('@vercel/blob', () => {
  class BlobNotFoundError extends Error {}
  const achar = (c: string) => {
    const a = arquivos.get(c)
    if (!a) throw new BlobNotFoundError()
    return a
  }
  return {
    BlobNotFoundError,
    head: async (c: string) => ({ etag: achar(c).etag }),
    get: async (c: string) => ({ statusCode: 200, stream: new Response(achar(c).texto).body, blob: { etag: `W/${achar(c).etag}` } }),
    put: async (c: string, texto: string, o: { ifMatch?: string }) => {
      if (o.ifMatch && o.ifMatch !== arquivos.get(c)?.etag) throw new Error('ETag mismatch')
      arquivos.set(c, { texto, etag: `"${Math.random()}"` })
    },
    list: async () => ({ blobs: [...arquivos.keys()].filter((k) => k.startsWith('historico/')).map((pathname) => ({ pathname })) }),
    del: async () => {},
  }
})

const { POST } = await import('../api/monstros')
const enviar = (monstros: unknown[]) => POST(new Request('http://x', { method: 'POST', body: JSON.stringify({ monstros }) }))

describe('gravação no Blob', () => {
  it('a segunda gravação também persiste', async () => {
    expect((await enviar([{ nome: 'Kro A', precisao: 2936 }])).status).toBe(200)
    const r = await enviar([{ nome: 'Kro A', precisao: 36 }])
    expect(r.status).toBe(200)
    expect((await r.json()).registros[0].precisao).toBe(36)
  })
})
