// The starting list the user approved on 27/12/2026; they can add and remove items.
export const INICIAIS = [
  'Fazer as missões diárias (100 pontos)',
  'Gastar a energia em Gigantes B12 ou Dragões B12, para runas',
  'Olhar a Loja de Magia',
  'Gastar as asas na Arena',
  'Lutar na Arena Rival',
  'Pegar os cristais da Fenda Dimensional',
  'Fazer os desejos diários',
  'Recolher as construções da ilha',
  'Fazer as batalhas de Guilda, se você tiver guilda',
  'Fazer o Labirinto, se sua guilda jogar',
]

export type Diario = { itens: string[]; dia: string; feitos: string[] }

/** The stored list as of `dia` (local date): ticks from another day are cleared. */
export function ler(salvo: string | null, dia: string): Diario {
  let d: Partial<Diario> = {}
  try {
    d = JSON.parse(salvo ?? '{}') ?? {}
  } catch {
    // Unreadable: start over with the initial list.
  }
  return { itens: d.itens ?? INICIAIS, dia, feitos: d.dia === dia ? (d.feitos ?? []) : [] }
}
