const worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' })
const pendentes = new Map<number, { resolve: (v: any) => void; reject: (e: Error) => void }>()
let proximo = 0

worker.onmessage = ({ data }) => {
  const p = pendentes.get(data.id)
  pendentes.delete(data.id)
  if ('erro' in data) p?.reject(new Error(data.erro))
  else p?.resolve(data.ok)
}
worker.onerror = () => {
  for (const p of pendentes.values()) p.reject(new Error('Não foi possível iniciar o banco de dados.'))
  pendentes.clear()
}

export function chamar<T = void>(metodo: string, arg?: unknown): Promise<T> {
  return new Promise((resolve, reject) => {
    pendentes.set(++proximo, { resolve, reject })
    worker.postMessage({ id: proximo, metodo, arg })
  })
}
