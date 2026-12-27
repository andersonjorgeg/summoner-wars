import { useEffect, useState, type FormEvent } from 'react'
import { ler, type Diario as Lista } from '../diario'

const CHAVE = 'diario'
const hoje = () => new Date().toLocaleDateString('sv') // local date, YYYY-MM-DD
const carregar = () => ler(localStorage.getItem(CHAVE), hoje())

export function Diario() {
  const [lista, setLista] = useState(carregar)
  const [novo, setNovo] = useState('')

  // The app may stay open past midnight.
  useEffect(() => {
    const conferir = () => setLista(carregar())
    const relogio = setInterval(conferir, 60_000)
    document.addEventListener('visibilitychange', conferir)
    return () => {
      clearInterval(relogio)
      document.removeEventListener('visibilitychange', conferir)
    }
  }, [])

  function salvar(mudar: (l: Lista) => Partial<Lista>) {
    const atual = carregar()
    const nova = { ...atual, ...mudar(atual) }
    localStorage.setItem(CHAVE, JSON.stringify(nova))
    setLista(nova)
  }

  function adicionar(e: FormEvent) {
    e.preventDefault()
    const texto = novo.trim()
    if (texto) salvar((l) => ({ itens: l.itens.includes(texto) ? l.itens : [...l.itens, texto] }))
    setNovo('')
  }

  const faltam = lista.itens.filter((i) => !lista.feitos.includes(i)).length
  return (
    <>
      <h2>Diário</h2>
      <p>{faltam ? `Faltam ${faltam} de ${lista.itens.length} hoje.` : 'Tudo feito hoje.'}</p>
      <ul>
        {lista.itens.map((item) => (
          <li key={item} className="tarefa">
            <label>
              <input
                type="checkbox"
                checked={lista.feitos.includes(item)}
                onChange={(e) => {
                  const marcado = e.target.checked
                  salvar((l) => ({ feitos: marcado ? [...l.feitos, item] : l.feitos.filter((f) => f !== item) }))
                }}
              />
              {item}
            </label>
            <button
              aria-label={`Remover ${item}`}
              onClick={() => confirm(`Remover "${item}" da lista?`) && salvar((l) => ({ itens: l.itens.filter((i) => i !== item) }))}
            >
              ✕
            </button>
          </li>
        ))}
      </ul>
      <form onSubmit={adicionar}>
        <label>
          Nova tarefa
          <input value={novo} maxLength={100} onChange={(e) => setNovo(e.target.value)} />
        </label>
        <button>Adicionar</button>
      </form>
      <p className="nota">A lista se desmarca à meia-noite e fica salva só neste celular.</p>
    </>
  )
}
