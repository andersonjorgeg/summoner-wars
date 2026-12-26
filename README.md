# SW Runas

PWA que compara os status dos seus monstros do Summoners War com as metas de cada conteúdo.
Sem login e sem servidor: os dados ficam no celular (SQLite em WebAssembly, gravado em OPFS).

## Desenvolvimento

```bash
npm install
npm run dev      # servidor local
npm test         # comparação e banco
npm run build    # gera dist/
```

A Vercel reconhece o projeto Vite sem configuração. O modo `opfs-sahpool` não exige cabeçalhos COOP/COEP.

## Instalar no Android

1. Abra o endereço do app no Chrome, com internet.
2. Toque no menu ⋮ e em **Adicionar à tela inicial** (ou **Instalar app**).
3. Confirme e abra pelo ícone **SW Runas**. Depois da primeira visita, funciona sem internet.

Só uma aba ou janela pode usar o app por vez.

## Backup

Na aba **Backup**, **Exportar banco** salva um arquivo `.db` em Downloads e **Restaurar um backup** o carrega de volta.
Limpar os dados do site no Chrome apaga tudo, então guarde um backup.

## Metas

Ficam em `src/metas.json` (guias) e `src/regras.json` (versão 3 das suas regras, que valem sobre os guias para os
mesmos monstros). São recarregadas a cada abertura e atualizá-las não altera os status cadastrados.
Duas cópias chamadas "Kro" são renomeadas para "Kro A" e "Kro B".
O quadro **Onde investir** usa `src/investir.json` (quem conseguir e como).

A tela **Mobs** usa `src/mobs.json`; os nomes de mapas, lojas e pergaminhos ficam em `src/textos.json`.
A lista de quem faz cada função usa `src/habilidades.json` e `src/funcoes.ts`.

## Servidor

Os monstros são sincronizados em `/api/monstros` (Vercel Blob privado, loja `sw-runas-dados`). O endereço é público, sem chave: qualquer um lê e escreve. As últimas 100 versões ficam guardadas para desfazer (aba Backup).
