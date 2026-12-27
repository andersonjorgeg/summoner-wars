import { useCallback, useEffect, useRef, useState } from 'react'
import { chamar } from './db/cliente'
import { Backup } from './telas/Backup'
import { Comparar } from './telas/Comparar'
import { Diario } from './telas/Diario'
import { Guia } from './telas/Guia'
import { Mobs } from './telas/Mobs'
import { Monstros } from './telas/Monstros'
import type { Dados } from './tipos'

const ABAS = { guia: 'Guia', diario: 'Diário', comparar: 'Comparar', monstros: 'Monstros', mobs: 'Mobs', backup: 'Backup' } as const

export type Acao = (metodo: string, arg?: unknown) => Promise<boolean>

export function App() {
  const [dados, setDados] = useState<Dados>()
  const [aba, setAba] = useState<keyof typeof ABAS>('guia')
  const [erro, setErro] = useState('')
  const [menu, setMenu] = useState(false)
  const [persistente, setPersistente] = useState<boolean>()

  const recarregar = useCallback(async () => setDados(await chamar<Dados>('carregar')), [])

  const [servidor, setServidor] = useState('')
  const fila = useRef(Promise.resolve())

  /** Sends this phone's monsters and takes what is newer on the server. One run at a time. */
  const sincronizar = useCallback(() => {
    fila.current = fila.current.then(async () => {
      try {
        const monstros = await chamar<unknown[]>('paraSincronizar')
        const r = await fetch('/api/monstros', { method: 'POST', body: JSON.stringify({ monstros }) })
        const corpo = await r.json()
        if (!r.ok) return setServidor(`Não salvou no servidor: ${corpo.erro}`)
        if (await chamar<boolean>('aplicarSync', corpo.registros)) await recarregar()
        setServidor(`Salvo no servidor às ${new Date().toLocaleTimeString('pt-BR')}.`)
      } catch {
        setServidor('Sem servidor agora: está salvo só no celular.')
      }
    })
  }, [recarregar])

  useEffect(() => {
    const voltar = () => document.visibilityState === 'visible' && sincronizar()
    addEventListener('online', voltar)
    document.addEventListener('visibilitychange', voltar)
    return () => {
      removeEventListener('online', voltar)
      document.removeEventListener('visibilitychange', voltar)
    }
  }, [sincronizar])

  useEffect(() => {
    recarregar().then(sincronizar, (e) => setErro(e.message))
    navigator.storage?.persist?.().then(setPersistente, () => setPersistente(false))
  }, [recarregar, sincronizar])

  /** Runs a database change and reloads; resolves false (and shows why) if it failed. */
  const acao: Acao = async (metodo, arg) => {
    try {
      await chamar(metodo, arg)
      await recarregar()
      setErro('')
      sincronizar()
      return true
    } catch (e) {
      setErro((e as Error).message)
      return false
    }
  }

  if (!dados)
    return (
      <main>
        <h1>SW Runas</h1>
        {erro ? (
          <>
            <p className="erro" role="alert">{erro}</p>
            <button onClick={() => location.reload()}>Tentar de novo</button>
          </>
        ) : (
          <p>Abrindo…</p>
        )}
      </main>
    )

  return (
    <>
      <header>
        <h1>SW Runas</h1>
        <button aria-expanded={menu} aria-controls="menu" onClick={() => setMenu(!menu)}>
          ☰ {ABAS[aba]}
        </button>
        {menu && (
          <nav id="menu">
            {Object.entries(ABAS).map(([id, nome]) => (
              <button
                key={id}
                aria-current={aba === id ? 'page' : undefined}
                onClick={() => {
                  setAba(id as keyof typeof ABAS)
                  setMenu(false)
                  scrollTo(0, 0)
                }}
              >
                {nome}
              </button>
            ))}
          </nav>
        )}
      </header>
      <main>
        {erro && <p className="erro" role="alert">{erro}</p>}
        {servidor && <p className="nota">{servidor}</p>}
        {aba === 'guia' && <Guia dados={dados} acao={acao} />}
        {aba === 'diario' && <Diario />}
        {aba === 'comparar' && <Comparar dados={dados} acao={acao} />}
        {aba === 'monstros' && <Monstros monstros={dados.monstros} acao={acao} />}
        {aba === 'mobs' && <Mobs obter={dados.obter} monstros={dados.monstros} acao={acao} />}
        {aba === 'backup' && <Backup acao={acao} persistente={persistente} />}
      </main>
    </>
  )
}
