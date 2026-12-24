import { useState } from 'react'
import type { Acao } from '../App'
import { avaliar, comTotal, escalar, especie, metasDaVaga, monstroRef, normalizar, posicaoDoLider } from '../comparar'
import { sugerirTrocas, type Sugestao as TipoSugestao } from '../runas'
import { Investir } from './Investir'
import { Sugestao } from './Sugestao'
import { CAMPOS, type Dados, type Meta, type Monstro, type Time, type Vaga } from '../tipos'

const porcento = new Set(['taxa_crit', 'dano_crit', 'precisao', 'resistencia'])
const nomeCampo = (m: Meta) => (m.campo === 'vel_bonus' ? 'Velocidade bônus' : CAMPOS[m.campo])

export function Comparar({ dados, acao }: { dados: Dados; acao: Acao }) {
  const [conteudoId, setConteudo] = useState(() => localStorage.getItem('conteudo') ?? '')
  const [timeId, setTime] = useState(() => localStorage.getItem('time') ?? '')
  const [escolhas, setEscolhas] = useState<Record<string, number>>({})

  const conteudo = dados.conteudos.find((c) => c.id === conteudoId) ?? dados.conteudos[0]
  const base = conteudo.times.find((t) => t.id === timeId) ?? conteudo.times[0]
  // Roles edited by the user replace the ones from the goals file.
  const time: Time = {
    ...base,
    membros: base.membros.map((v) => ({ ...v, papel: dados.papeis[`${base.id}:${v.posicao}`] ?? v.papel })),
  }
  const doTime = Object.fromEntries(
    time.membros.flatMap((v) => {
      const id = escolhas[`${time.id}:${v.posicao}`]
      return id == null ? [] : [[v.posicao, id]]
    }),
  )
  const escalado = escalar(time, dados.monstros, doTime)
  const usaPapel = time.metasGerais.some((m) => m.aplica_a?.startsWith('papel'))
  const usaMasmorra = time.membros.some((v) => v.metas.some((m) => m.campo === 'vel_masmorra'))

  // One rune goes to one monster only, and nothing is taken from the team being built.
  const noTime = new Set([...escalado.values()].map((m) => m.nome))
  let livres = dados.runas.filter((r) => !noTime.has(r.monstro))
  const sugestoes = new Map<number, TipoSugestao>()
  for (const vaga of time.membros) {
    const m = escalado.get(vaga.posicao)
    if (!m) continue
    const s = sugerirTrocas(m, metasDaVaga(time, vaga, conteudo.regras, m.nome), dados.runas, livres)
    if (!s) continue
    sugestoes.set(vaga.posicao, s)
    if (s.status === 'troca') livres = livres.filter((r) => !s.trocas.some((t) => t.entra.id === r.id))
  }

  const tenho = (t: Time) => `${escalar(t, dados.monstros).size}/${t.membros.length}`

  return (
    <>
      <label>
        Conteúdo
        <select value={conteudo.id} onChange={(e) => { setConteudo(e.target.value); localStorage.setItem('conteudo', e.target.value) }}>
          {dados.conteudos.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
        </select>
      </label>
      <Investir conteudo={conteudo} monstros={dados.monstros} />

      <label>
        Time
        <select value={time.id} onChange={(e) => { setTime(e.target.value); localStorage.setItem('time', e.target.value) }}>
          {conteudo.times.map((t) => <option key={t.id} value={t.id}>{t.nome} (você tem {tenho(t)})</option>)}
        </select>
      </label>

      <section className="info">
        {time.observacao && <p>{time.observacao}</p>}
        {time.fonte && (
          <p>
            <a href={time.url} target="_blank" rel="noreferrer">{time.fonte}</a> · {time.data}
            {time.tempo_medio_s != null && <> · tempo médio da fonte: {time.tempo_medio_s} s</>}
          </p>
        )}
        {!time.avulsos && time.fonte && <p>{time.ordem_de_turno ? 'A ordem abaixo é a ordem de turno.' : 'A ordem de turno não importa.'}</p>}
        {usaMasmorra && (
          <p className="aviso">
            “Na masmorra” é a velocidade da tela de time da masmorra, não a do monstro. No guia de Gigantes ela fica 15 a 16
            pontos acima da tela de runas. O guia não diz se inclui torres e líder.
          </p>
        )}
        <p>Metas vindas do seu arquivo de {dados.atualizadoEm.split('-').reverse().join('/')}; o app não as confere nos sites.</p>
      </section>

      {time.membros.map((vaga) => (
        <Cartao
          key={`${time.id}:${vaga.posicao}`}
          time={time}
          regras={conteudo.regras}
          vaga={vaga}
          lider={vaga.posicao === posicaoDoLider(time, escalado)}
          monstro={escalado.get(vaga.posicao)}
          escalado={escalado}
          monstros={dados.monstros}
          sugestao={sugestoes.get(vaga.posicao)}
          escolher={(id) => setEscolhas({ ...escolhas, [`${time.id}:${vaga.posicao}`]: id })}
          papel={usaPapel ? (papel) => acao('salvarPapel', { chave: `${time.id}:${vaga.posicao}`, papel }) : undefined}
        />
      ))}
    </>
  )
}

function Cartao({ time, regras, lider, vaga, monstro, escalado, monstros, sugestao, escolher, papel }: {
  time: Time
  regras: Record<string, Meta[]>
  lider: boolean
  vaga: Vaga
  monstro?: Monstro
  escalado: Map<number, Monstro>
  monstros: Monstro[]
  sugestao?: TipoSugestao
  escolher: (id: number) => void
  papel?: (papel: string) => void
}) {
  const metas = metasDaVaga(time, vaga, regras, monstro?.nome ?? (vaga.opcoes.length === 1 ? vaga.opcoes[0] : undefined))
  const emOutras = new Set([...escalado].filter(([p]) => p !== vaga.posicao).map(([, m]) => especie(m.nome)))
  const candidatos = monstros.filter(
    (m) => vaga.opcoes.some((o) => [normalizar(m.nome), especie(m.nome)].includes(normalizar(o))) && !emOutras.has(especie(m.nome)),
  )

  return (
    <article className={monstro ? '' : 'ausente'}>
      <h2>{monstro?.nome ?? vaga.opcoes.join(' ou ')}{lider && <span className="lider">★ Líder</span>}</h2>
      {!papel && vaga.papel && <p className="funcao">{vaga.papel}</p>}
      {!monstro && <p>Você não tem este monstro cadastrado.</p>}
      {monstro && <Status monstro={monstro} />}
      {candidatos.length > 1 && (
        <label>
          Qual usar
          <select value={monstro?.id} onChange={(e) => escolher(Number(e.target.value))}>
            {candidatos.map((m) => (
              <option key={m.id} value={m.id}>
                {m.nome} · vel {m.vel_total ?? '?'} · ATK {m.atk ?? '?'} · TC {m.taxa_crit ?? '?'}% · DC {m.dano_crit ?? '?'}%
              </option>
            ))}
          </select>
        </label>
      )}
      {papel && (
        <label>
          Papel
          <select value={vaga.papel ?? ''} onChange={(e) => papel(e.target.value)}>
            <option value="dano">dano</option>
            <option value="debuffer">debuffer</option>
            <option value="healer">healer</option>
          </select>
        </label>
      )}
      {metas.length === 0 ? (
        <p className="sem">sem meta: a fonte não dá números para este monstro</p>
      ) : (
        <ul>
          {metas.map((meta, i) => (
            <Linha key={i} meta={meta} monstro={monstro} outro={monstroRef(time, escalado, meta.ref)} />
          ))}
        </ul>
      )}
      {sugestao && <Sugestao sugestao={sugestao} />}
      <p className="runas">
        {vaga.runas.join(' ou ')}
        {vaga.principais.length > 0 && <> · 2/4/6: {vaga.principais.join(' / ')}</>}
        {monstro?.runas && <><br />Suas runas: {monstro.runas}</>}
      </p>
      {vaga.nota && <p className="nota">{vaga.nota}</p>}
    </article>
  )
}

const STATUS = [
  ['vel_total', 'VEL'], ['hp', 'HP'], ['atk', 'ATK'], ['def', 'DEF'],
  ['taxa_crit', 'Taxa crít.'], ['dano_crit', 'Dano crít.'], ['precisao', 'Precisão'], ['resistencia', 'Resist.'],
  ['vel_masmorra', 'Vel. masmorra'],
] as const

function Status({ monstro }: { monstro: Monstro }) {
  const m = comTotal(monstro)
  return (
    <dl className="status">
      {STATUS.filter(([campo]) => campo !== 'vel_masmorra' || m[campo] != null).map(([campo, nome]) => (
        <div key={campo}>
          <dt>{nome}</dt>
          <dd>
            {m[campo] ?? '?'}{m[campo] != null && porcento.has(campo) && '%'}
            {campo === 'vel_total' && m.vel_base != null && !!m.vel_bonus && <small> {m.vel_base}+{m.vel_bonus}</small>}
          </dd>
        </div>
      ))}
    </dl>
  )
}

function Linha({ meta, monstro, outro }: { meta: Meta; monstro?: Monstro; outro: Monstro | null }) {
  const un = porcento.has(meta.campo) ? '%' : ''
  const alvo =
    meta.op === 'igual_a' ? `igual a ${meta.ref}` : meta.op === 'maior_que' ? `maior que ${meta.ref}` : `${meta.valor}${un}`
  const r = monstro ? avaliar(meta, monstro, outro) : null
  const leve = meta.tipo === 'recomendado'

  let classe = 'ref'
  let texto = ''
  const sobra = (atual: number, alvo: number) => (atual > alvo ? `sobram ${atual - alvo}${un}` : 'na meta')
  if (r?.status === 'ok') [classe, texto] = ['ok', `OK, ${sobra(r.atual, r.alvo)} (tem ${r.atual}${un})`]
  else if (r?.status === 'falta') [classe, texto] = [leve ? 'leve' : 'falta', `${leve ? 'sugestão: ' : ''}faltam ${r.falta}${un} (tem ${r.atual}${un})`]
  else if (r?.status === 'diferente') [classe, texto] = [leve ? 'leve' : 'falta', `tem ${r.atual}, precisa ser ${r.alvo}`]
  else if (r?.status === 'informe') [classe, texto] = ['leve', `informe o valor${r.quem === monstro!.nome ? '' : ` de ${r.quem}`}`]
  else if (r?.status === 'referencia') {
    const distancia = r.atual == null ? '' : r.atual < r.alvo ? `, ${r.alvo - r.atual}${un} abaixo` : `, ${sobra(r.atual, r.alvo)}`
    texto = `só referência${r.atual == null ? '' : ` (tem ${r.atual}${un}${distancia})`}`
  }

  return (
    <li>
      <span>{nomeCampo(meta)}: {alvo}</span>
      {texto && <strong className={classe}>{texto}</strong>}
      <small>
        {meta.tipo === 'minimo' ? 'mínimo' : meta.tipo} · <a href={meta.url} target="_blank" rel="noreferrer">{meta.fonte}</a>{meta.data && ` · ${meta.data}`}
      </small>
    </li>
  )
}
