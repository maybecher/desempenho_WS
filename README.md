# Desempenho WS

Plataforma web para acompanhar o **desempenho de competidores** a partir das planilhas de correção de prova **CIS** (padrão WorldSkills), organizada por perfis: Coordenador, Interlocutor e Avaliador.

> **Versão de teste.** Esta é apenas uma versão de teste da plataforma: não há login e nada fica salvo. O próximo passo é evoluir esta plataforma.

## Dados iniciais

Ao abrir o site, a sessão já começa com:

- a unidade **SENAI Roberto Simonsen**;
- as modalidades **08 Desenvolvimento de Aplicativos Móveis** e **17 Desenvolvimento Web**, oferecidas pela unidade;
- a avaliadora **Caroline Falcão**, vinculada às duas modalidades.

Não há competidores, provas nem avaliações cadastrados: a primeira avaliação é criada por quem usa a plataforma.

## Privacidade

- Todo o processamento acontece **no navegador**.
- As planilhas **não são enviadas** para nenhum servidor e **não são alteradas**.
- **Nada fica salvo** (nem no armazenamento do navegador): ao recarregar ou fechar a página, tudo é apagado.

## Perfis

| Perfil | O que faz | Páginas |
|---|---|---|
| **Coordenador** | Visão geral de todas as escolas e modalidades | Visão geral · Escolas em evolução · Modalidades · Escolas |
| **Interlocutor** | Gestão e visão da própria unidade | Painel da unidade · Acompanhamento por modalidade · Modalidades da unidade · Avaliadores |
| **Avaliador** | Competidores, provas e desempenho das suas modalidades | Competidores · Provas · Desempenho do competidor · Comparação |

- **Coordenador:** cartões gerais e aproveitamento médio por escola; ranking das escolas de uma modalidade pelo aproveitamento médio e pela evolução (média da diferença entre a primeira e a última prova de cada competidor), com gráfico de linha por data de prova; cadastro do catálogo de modalidades e das escolas.
- **Interlocutor:** escolhe a unidade na entrada. Vê o painel da unidade (aproveitamento por modalidade, competidores em destaque e com mais dificuldade, critérios e seções WSOS mais fracos) e entra em cada modalidade no **Acompanhamento por modalidade**: provas aplicadas e CIS enviadas por mês, o que foi feito (provas com data, módulo, competidores avaliados e média), evolução média e de cada competidor, critérios e seções WSOS mais fracos, aspectos que mais perderam pontos e pontos fortes. Também escolhe as modalidades que a unidade oferece e cadastra os avaliadores, vinculando cada um a uma ou mais modalidades.
- **Avaliador:** escolhe o próprio nome na entrada. Cadastra competidores e provas (nome, módulo e data), envia a CIS de um competidor para uma prova e vê o histórico de envios. O desempenho do competidor é dividido em subabas: **Resumo**, **Gráficos**, **O que melhorar**, **Aspectos** e **Evolução**. A página **Comparação** compara os seus competidores na mesma prova.

O botão **Trocar perfil**, na barra superior, volta à tela de entrada sem apagar os dados da sessão.

## Como usar

1. Abra o site.
2. Para criar a primeira avaliação:
   1. Escolha **Avaliador** e selecione **Caroline Falcão**.
   2. Em **Competidores**, cadastre o competidor.
   3. Em **Provas**, cadastre a prova (nome, módulo e data) e envie a CIS: selecione o competidor e a prova e arraste o arquivo `.xlsx`.
   4. O resultado aparece no desempenho do competidor e nos painéis do Interlocutor e do Coordenador.
3. Para cadastrar outras unidades, modalidades ou avaliadores, use os perfis **Coordenador** (Escolas e Modalidades) e **Interlocutor** (Modalidades da unidade e Avaliadores).
4. Use **Imprimir / salvar PDF** no desempenho do competidor ou na comparação. A impressão sai sempre no tema claro e inclui todas as subabas.

## Temas

- **Azul e branco** (padrão): fundo branco, superfícies em cinza-azulado claro e o azul institucional `#003764`.
- **Azul e preto**: fundo quase preto, superfícies em cinza muito escuro e o mesmo azul em tom mais claro.

O botão de tema fica na barra superior. A escolha vale só durante a sessão.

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

- Aspectos `J` são seguidos pelas linhas da escala de 0 a 3 (nota na coluna F e descrição na G). O desempenho mostra o nível mais próximo da nota obtida (nota obtida ÷ nota máxima × 3, arredondado).
- Números com vírgula ou ponto são aceitos.
- Célula vazia na coluna M significa **nota não lançada**, o que é diferente de zero. Aspectos sem nota não entram no cálculo do aproveitamento, e a página avisa quantos são.
- Fórmulas de total na coluna M (como `=SUM(L111:L163)`) são ignoradas.

### Mensagens de validação

O site avisa quando:

- a aba **CIS Marking Scheme Import** não existe;
- nenhum aspecto `M`/`J` é encontrado;
- nenhuma nota foi lançada na coluna M (CIS original, sem correção);
- alguma nota obtida é menor que 0 ou maior que a nota máxima (com o número da linha).

## Estrutura do projeto

```
index.html               página principal (barra superior, menu lateral e área de conteúdo)
css/style.css            estilos, temas claro e escuro, tablet e impressão
img/                     logo
js/parser.js             leitura da CIS
js/dashboard.js          indicadores, gráficos, tabelas e textos reaproveitados pelas páginas
js/store.js              dados da sessão (somente em memória) e dados iniciais
js/router.js             rotas por hash (#/perfil/pagina), menu e barra superior
js/views/entrada.js      tela de escolha de perfil
js/views/coordenador.js  páginas do Coordenador
js/views/interlocutor.js páginas do Interlocutor
js/views/avaliador.js    páginas do Avaliador
vendor/                  SheetJS (xlsx.full.min.js) e Chart.js (chart.umd.min.js)
```

As bibliotecas ficam na pasta `vendor/` para o site funcionar sem depender de CDN.

## Rodar localmente

Basta abrir o `index.html` no navegador. Se preferir um servidor local:

```
npx serve .
```

## Publicar no GitHub Pages

1. Envie os arquivos para o branch `main` do repositório.
2. No GitHub, abra o repositório e vá em **Settings > Pages**.
3. Em **Build and deployment > Source**, escolha **Deploy from a branch**.
4. Em **Branch**, selecione **main** e a pasta **/ (root)** e clique em **Save**.
5. Em alguns minutos o site fica disponível em `https://maybecher.github.io/desempenho_WS/`.

## Bibliotecas

- [SheetJS Community Edition](https://sheetjs.com/) — licença Apache 2.0
- [Chart.js](https://www.chartjs.org/) — licença MIT
