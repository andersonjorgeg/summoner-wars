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

Ficam em `src/metas.json` (guias) e `src/regras.json` (times e regras próprias, que valem sobre os guias para os
mesmos monstros). São recarregadas a cada abertura e atualizá-las não altera os status cadastrados.
Duas cópias chamadas "Kro" são renomeadas para "Kro A" e "Kro B".
O quadro **Onde investir** usa `src/investir.json` (quem conseguir e como).

## Runas

Na aba Runas, cadastre uma a uma ou cole/importe um JSON (o formato está na própria aba). Na tela Comparar, o app sugere trocas para monstros com status base e 6 runas cadastradas. A busca é aproximada (`src/runas.ts`).
