import { useCallback, useEffect, useState } from 'react'
import { chamar } from './db/cliente'
import { Backup } from './telas/Backup'
import { Comparar } from './telas/Comparar'
import { Monstros } from './telas/Monstros'
import { Runas } from './telas/Runas'
import type { Dados } from './tipos'

const ABAS = { comparar: 'Comparar', monstros: 'Monstros', runas: 'Runas', backup: 'Backup' } as const

export type Acao = (metodo: string, arg?: unknown) => Promise<boolean>

export function App() {
  const [dados, setDados] = useState<Dados>()
  const [aba, setAba] = useState<keyof typeof ABAS>('comparar')
  const [erro, setErro] = useState('')
  const [persistente, setPersistente] = useState<boolean>()

  const recarregar = useCallback(async () => setDados(await chamar<Dados>('carregar')), [])

  useEffect(() => {
    recarregar().catch((e) => setErro(e.message))
    navigator.storage?.persist?.().then(setPersistente, () => setPersistente(false))
  }, [recarregar])

  /** Runs a database change and reloads; resolves false (and shows why) if it failed. */
  const acao: Acao = async (metodo, arg) => {
    try {
      await chamar(metodo, arg)
      await recarregar()
      setErro('')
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
      <main>
        <h1>SW Runas</h1>
        {erro && <p className="erro" role="alert">{erro}</p>}
        {aba === 'comparar' && <Comparar dados={dados} acao={acao} />}
        {aba === 'monstros' && <Monstros monstros={dados.monstros} acao={acao} />}
        {aba === 'runas' && <Runas runas={dados.runas} monstros={dados.monstros} acao={acao} />}
        {aba === 'backup' && <Backup acao={acao} persistente={persistente} />}
      </main>
      <nav>
        {Object.entries(ABAS).map(([id, nome]) => (
          <button key={id} aria-current={aba === id ? 'page' : undefined} onClick={() => setAba(id as keyof typeof ABAS)}>
            {nome}
          </button>
        ))}
      </nav>
    </>
  )
}
