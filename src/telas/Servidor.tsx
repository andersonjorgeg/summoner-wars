import { useEffect, useState } from 'react'
import type { Acao } from '../App'

/** "2026-12-26T14-03-05-123Z" → local date and time. */
const quando = (v: string) => new Date(v.replace(/T(\d\d)-(\d\d)-(\d\d)-(\d+)Z/, 'T$1:$2:$3.$4Z')).toLocaleString('pt-BR')

export function Servidor({ acao }: { acao: Acao }) {
  const [versoes, setVersoes] = useState<string[]>([])
  const [versao, setVersao] = useState('')
  const [aviso, setAviso] = useState('')
  const endereco = `${location.origin}/api/monstros`

  useEffect(() => {
    fetch('/api/monstros').then((r) => r.json()).then((d) => setVersoes(d.versoes ?? [])).catch(() => {})
  }, [])

  async function voltar() {
    if (!confirm(`Voltar os monstros para como estavam antes de ${quando(versao)}?`)) return
    try {
      const r = await fetch('/api/monstros', { method: 'POST', body: JSON.stringify({ restaurar: versao }) })
      if (!r.ok) throw new Error()
      if (await acao('aplicarSync', (await r.json()).registros)) setAviso('Versão restaurada.')
    } catch {
      setAviso('Não consegui restaurar. Confira a internet.')
    }
  }

  return (
    <>
      <h2>Servidor</h2>
      <p className="aviso">Os monstros são públicos: quem tiver o endereço pode ver, alterar e apagar.</p>
      <label>
        Link para a IA preencher
        <input readOnly value={endereco} onFocus={(e) => e.target.select()} />
      </label>
      <label>
        Desfazer: versões anteriores
        <select value={versao} onChange={(e) => setVersao(e.target.value)}>
          <option value="">{versoes.length ? 'Escolha um horário' : 'Nenhuma ainda'}</option>
          {versoes.map((v) => <option key={v} value={v}>Antes de {quando(v)}</option>)}
        </select>
      </label>
      <button onClick={voltar} disabled={!versao}>Voltar para essa versão</button>
      {aviso && <p role="status">{aviso}</p>}
    </>
  )
}
