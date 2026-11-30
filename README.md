# Desempenho WS

Plataforma web para gerar, na hora, um **dashboard de desempenho do competidor** a partir da planilha de correção de prova **CIS** (padrão WorldSkills).

O treinador arrasta ou seleciona o arquivo Excel (`.xlsx`) e o site mostra o aproveitamento por critério, subcritério e seção WSOS, os aspectos com mais pontos perdidos e um texto com o que precisa melhorar.

## Privacidade

- Todo o processamento acontece **no navegador**.
- O arquivo **não é enviado** para nenhum servidor e **não é alterado**.
- **Nada fica salvo**: ao recarregar ou fechar a página, tudo é apagado.

## Como usar

1. Abra o site.
2. Arraste o arquivo `.xlsx` da CIS para a área indicada ou clique em **Selecionar arquivo**.
3. (Opcional) Digite o nome do competidor no topo do dashboard.
4. Para comparar competidores, use **+ Adicionar CIS** e carregue outros arquivos. A aba **Comparação** aparece a partir de dois arquivos.
5. Use **Imprimir / salvar PDF** para gerar o relatório.

### O que o dashboard mostra

- Nota obtida / nota máxima, percentual de aproveitamento, pontos perdidos, aspectos zerados e com nota máxima.
- Gráficos de aproveitamento (%) por critério, subcritério, seção WSOS e Medição × Julgamento.
- Os 10 aspectos com mais pontos perdidos, com os itens detalhados de cada um.
- Listas de aspectos zerados e com nota máxima.
- Tabela completa com busca, filtros (critério, subcritério, tipo e WSOS) e ordenação por coluna.
- **O que precisa melhorar**: subcritérios e seções WSOS com menor aproveitamento, aspectos prioritários com os itens para revisar e pontos fortes (subcritérios acima de 85%). O texto é montado por regras fixas, sem serviços externos.

## Estrutura esperada da planilha

É lida apenas a aba **CIS Marking Scheme Import**.

| Elemento | Onde fica |
|---|---|
| Título da prova | Célula A1 |
| Seções WSOS | Primeiras 15 linhas: número de 1 a 7 na coluna A, nome na B, peso na I |
| Critérios | Uma letra na coluna A (A, B, C…) e nome na coluna B |
| Subcritérios | Letra + número na coluna A (A1, B2…) e nome na coluna B |
| Aspectos | `M` (medição) ou `J` (julgamento) na coluna D |
| Descrição do aspecto | Coluna E |
| Itens detalhados | Coluna G, com o valor de cada item entre colchetes, ex.: `[0,05]` |
| Seção WSOS do aspecto | Coluna I |
| Nota máxima (Max Mark) | Coluna K |
| Nota obtida (Total Mark) | Coluna M |

- Aspectos `J` são seguidos pelas linhas da escala de 0 a 3 (nota na coluna F e descrição na G). O dashboard mostra o nível mais próximo da nota obtida (nota obtida ÷ nota máxima × 3, arredondado).
- Números com vírgula ou ponto são aceitos.
- Célula vazia na coluna M significa **nota não lançada**, o que é diferente de zero. Aspectos sem nota não entram no cálculo do aproveitamento e o dashboard avisa quantos são.

### Mensagens de validação

O site avisa quando:

- a aba **CIS Marking Scheme Import** não existe;
- nenhum aspecto `M`/`J` é encontrado;
- nenhuma nota foi lançada na coluna M (CIS original, sem correção);
- alguma nota obtida é menor que 0 ou maior que a nota máxima (com o número da linha).

## Estrutura do projeto

```
index.html          página principal
css/style.css       estilos (tela, tablet e impressão)
js/parser.js        leitura da CIS
js/dashboard.js     indicadores, gráficos, tabelas e textos
js/app.js           carregamento dos arquivos, abas e sessão
vendor/             SheetJS (xlsx.full.min.js) e Chart.js (chart.umd.min.js)
```

As bibliotecas ficam na pasta `vendor/` para o site funcionar sem depender de CDN.

## Rodar localmente

Basta abrir o `index.html` no navegador. Se preferir um servidor local:

```
npx serve .
```

## Publicar no GitHub Pages

1. Envie os arquivos para o repositório (branch `main`):
   ```
   git remote add origin https://github.com/maybecher/desempenho_WS.git
   git push -u origin main
   ```
2. No GitHub, abra o repositório e vá em **Settings > Pages**.
3. Em **Build and deployment > Source**, escolha **Deploy from a branch**.
4. Em **Branch**, selecione **main** e a pasta **/ (root)** e clique em **Save**.
5. Em alguns minutos o site fica disponível em `https://maybecher.github.io/desempenho_WS/`.

## Bibliotecas

- [SheetJS Community Edition](https://sheetjs.com/) — licença Apache 2.0
- [Chart.js](https://www.chartjs.org/) — licença MIT
