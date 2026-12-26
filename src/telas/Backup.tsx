import { useState, type ChangeEvent } from 'react'
import type { Acao } from '../App'
import { chamar } from '../db/cliente'
import { Servidor } from './Servidor'

export function Backup({ acao, persistente }: { acao: Acao; persistente?: boolean }) {
  const [aviso, setAviso] = useState('')

  async function exportar() {
    const bytes = await chamar<Uint8Array<ArrayBuffer>>('exportar')
    const url = URL.createObjectURL(new Blob([bytes], { type: 'application/vnd.sqlite3' }))
    const a = document.createElement('a')
    a.href = url
    a.download = `sw-runas-${new Date().toLocaleDateString('sv')}.db`
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 10_000)
    setAviso('Backup gerado. Confira a pasta Downloads.')
  }

  const aoEscolher = (ler: (f: File) => Promise<void>) => async (e: ChangeEvent<HTMLInputElement>) => {
    const input = e.target
    const arquivo = input.files?.[0]
    if (!arquivo) return
    setAviso('')
    await ler(arquivo)
    input.value = ''
  }

  const restaurar = aoEscolher(async (arquivo) => {
    if (!confirm('Restaurar o backup troca todos os dados atuais. Continuar?')) return
    if (await acao('importar', new Uint8Array(await arquivo.arrayBuffer()))) setAviso('Backup restaurado.')
  })

  const lerMonstros = (metodo: 'adicionarMonstros' | 'substituirMonstros') =>
    aoEscolher(async (arquivo) => {
      let lista: unknown
      try {
        lista = JSON.parse(await arquivo.text()).monstros
      } catch {
        return setAviso('O arquivo não é um JSON válido.')
      }
      const substitui = metodo === 'substituirMonstros'
      if (substitui && !confirm('Importar substitui a sua lista de monstros pela do arquivo. Continuar?')) return
      if (await acao(metodo, lista)) setAviso(substitui ? 'Monstros importados.' : 'Monstros adicionados.')
    })

  return (
    <>
      <Servidor acao={acao} />
      <h2>Backup do banco</h2>
      <button className="principal" onClick={exportar}>Exportar banco</button>
      <label>
        Restaurar um backup (.db)
        <input type="file" onChange={restaurar} />
      </label>
      <h2>Lista de monstros</h2>
      <label>
        Adicionar monstros (.json), sem apagar nenhum
        <input type="file" accept=".json,application/json" onChange={lerMonstros('adicionarMonstros')} />
      </label>
      <label>
        Importar monstros (.json), substitui a lista inteira
        <input type="file" accept=".json,application/json" onChange={lerMonstros('substituirMonstros')} />
      </label>
      {aviso && <p role="status">{aviso}</p>}
      <p className="nota">
        Armazenamento persistente:{' '}
        {persistente ? 'concedido.' : 'não concedido pelo navegador. Instale o app e exporte um backup de vez em quando.'}
      </p>
    </>
  )
}
