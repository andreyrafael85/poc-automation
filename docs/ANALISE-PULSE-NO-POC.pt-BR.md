# Análise: Pulse Assessment dentro do PoC Automation

> Branch `feat/pulse-assessment-section` (PoC 3.7.8 + Pulse 3.0.16 gerado em `ui/app/pulse-assessment/`).
> Análise só de leitura do código, sem consulta a tenant, em 2026-11-23. Três frentes: consistência de dados,
> performance/custo e esforço duplicado. Referências `arquivo:linha` relativas a `ui/app/` (PoC) e
> `ui/app/pulse-assessment/pulse/` (Pulse).

## Resumo executivo

| # | Achado | Impacto | Onde corrigir |
|---|---|---|---|
| 1 | Histórico do Pulse não é apagado pelo "New PoC" e é compartilhado com o app Pulse standalone; a retenção do Pulse **apaga** snapshots do dia | **Crítico** (dados de um cliente na PoC seguinte; deleção em tenant compartilhado) | Pulse (namespace do histórico) + PoC ("New PoC") |
| 2 | O mesmo fato com números diferentes nas duas partes (problemas e % com causa raiz, adoção, cobertura de infra/logs/RUM, contagem de hosts) | **Alto** (o cliente vê dois números para a mesma coisa) | Ambos — decidir uma fonte por fato |
| 3 | Objetos criados pelo PoC Builder (SLOs, detectores, pipeline, workflows) contam como maturidade do cliente no Pulse | **Alto** (infla a nota durante a PoC) | Pulse (ignorar objetos marcados pelo PoC) |
| 4 | O motor do Pulse roda de novo a cada volta para `/pulse` e não cancela a execução anterior | **Alto** (scan pago 2×) | Pulse (motor num provider único) |
| 5 | Cache do Pulse com id fixo no ambiente: só o primeiro usuário tem cache | **Alto** (todos os demais pagam a execução cheia) | Pulse (`perf/queryCache.ts:82`) |
| 6 | Pulse não envia `defaultScanLimitGbytes`; ~60 consultas sem teto; scan compartilhado até 500 GB | **Alto** (custo sem limite) | Pulse |
| 7 | Consumo do Pulse invisível no medidor da sessão, mas faturado como `my.poc.automation` | Médio (painel de consumo incoerente) | Pulse (callback) + PoC (`sessionMeter`) |
| 8 | Dois motores de avaliação, dois históricos, dois planos de ação, dois motores de recomendação | Médio (esforço duplicado, mensagens conflitantes) | Plano em fases abaixo |
| 9 | Colisões de nome: dois "Dynatrace Intelligence", dois "Overview" | Baixo | PoC (rótulos) |

O carregamento sob demanda está correto: o Pulse (e jspdf/Assist) só baixa ao abrir `/pulse` (`App.tsx:106`).

---

## 1. Consistência de dados

Causas transversais:
- **Janela**: o PoC usa o seletor global (24 h padrão, `utils/time.ts:96`); o Pulse usa 2 h (`hooks/useCoverageData.ts:212`) e
  reduz logs para 30 ou 5 min em ambientes grandes (`scale-tier.ts:99-115`). Até `fetch dt.entity.*` muda com a janela.
- **Arredondamento**: PoC `Math.round` e razão > 1 = "incoerente" (`features/assessment/coverageIndex.ts:127`); Pulse trunca e limita a 100.

| Fato | PoC | Pulse | Risco | Fonte única proposta |
|---|---|---|---|---|
| Nº e % de problemas com causa raiz | `prob.summary` conta registros sem `dedup event.id` (7 d); `rca.kpi` por nome (15 d) | `countDistinctExact(event.id)`, predicado por id/smartscape (72 h) | Alto | **Pulse** (dedup + predicado); PoC mantém suas janelas, visíveis |
| Usuários ativos / adoção | `adopt.*` via AUDIT_EVENT, separa usuários Dynatrace (30 d) | QUERY_EXECUTION_EVENT por e-mail; conta o SE e o próprio PoC (`hooks/useAppAdoption.ts:88-113`) | Alto | **PoC**; Pulse exclui org Dynatrace e `my.poc.automation` |
| Cobertura de infraestrutura | full-stack+infra ÷ hosts com modo (`useAssessment.ts:223`) | hosts com métrica ÷ todos (`queries.ts:56-79`) | Alto | **Pulse**; PoC renomeia para "profundidade OneAgent" |
| Cobertura de logs | % de registros com serviço (`log.quality`, 30 min) | % de serviços com logs (`l2`) e % com host (`l4`) | Alto | Nomes distintos para medidas distintas |
| Experiência digital | por `frontend.name`, só usuários reais | por `dt.entity.application`, inclui sintético | Alto | Pulse adota filtro `real_user` |
| Objetos do PoC Builder | criados pelo SE | contados por `g10`, `g11`, `l18`, `g5`, `g6` | Alto | Pulse ignora objetos com a marca do PoC |
| Nº de hosts/serviços | `cov.inventory`, janela global | `fetch dt.entity.*`, 2 h | Médio | Pulse rotula a janela ou lê na janela do host |
| Kubernetes, APM, workflows, vulnerabilidades, stickiness, Assist | dimensões/janelas/filtros diferentes | idem | Médio | Ver tabela completa no histórico da análise |
| Sessões RUM | `countDistinct` | `avg` em `d2` | Baixo | Pulse corrige agregação |

## 2. Performance e custo (Grail)

Ao abrir `/pulse`: ~169 consultas únicas, ~150 execuções (até 10 em paralelo), 13 leituras REST de settings/SLO,
3 leituras de adoção de 30 d e a lista/download de até 90 snapshots.

| Achado | Efeito | Correção |
|---|---|---|
| Motor vive dentro da rota; sair e voltar reexecuta tudo; sem cancelamento (`kit/PulseCoverage.tsx:94-108`, `pages/CoverageAssessment.tsx:176-204`) | Execução e scan pagos de novo; corrida paga 2× | Motor num provider montado uma vez; cancelar no unmount; reaproveitar probes da sessão |
| Cache com id fixo `pulse-querycache-2` (`perf/queryCache.ts:82`); load descarta a marca de parcial | Só o 1º usuário tem cache; parcial volta como completo | Id por usuário; preservar `p` |
| Sem `defaultScanLimitGbytes`; ~60 consultas sem teto; scan compartilhado 50 GB × membros (`useCoverageData.ts:466`) | Pior caso de centenas de GB numa abertura | Teto por consulta, teto do scan compartilhado e orçamento por execução |
| Polling desiste após 30 s sem cancelar (`useCoverageData.ts:302-312`) | Grail continua lendo e cobrando; resultado perdido | `queryCancel` ao desistir |
| Histórico: mesmo tipo/ids do Pulse standalone, retenção apaga o snapshot do dia, baixa até 90 documentos em toda montagem (`hooks/useAssessmentHistory.ts:44,110,201,243`) | Deleções em tenant compartilhado; leituras desnecessárias | Namespace próprio quando embutido; atualizar em vez de apagar; carregar só na Evolução |
| Leituras do Pulse fora do `sessionMeter` (`features/consumption/sessionMeter.ts`) e do pré-voo, mas faturadas como PoC | Painel de consumo incoerente | Callback `onQueryResult` no kit → `recordRead('pulse.<id>')` |
| Leituras duplicadas entre as partes (entidades, problemas 72 h, adoção, bizevents, logs) | Alguns GB a mais e números diferentes | Decidir fonte por fato; Pulse aceitar `entityCounts`/`adoption` do host |

## 3. Esforço duplicado

| Área | PoC | Pulse | Recomendação |
|---|---|---|---|
| Avaliação de cobertura | `/coverage` (índice por domínio, jornada de maturidade, achados, PDF) | Overview, Overall score, detalhe por capacidade | **Pulse é a nota oficial**; PoC mantém "What is mapped" e "Depth map" (inventário) |
| Histórico | `pvs.assessment.history.v1` (apagado por "New PoC") | Evolution (documentos) | **Evolution**; "New PoC" passa a limpar o histórico do Pulse |
| Plano de ação | dono, prazo, estado (`pvs.assessment.plan.v1`) | ações por critério, "onde agir primeiro" | **Fundir**: linhas do Pulse, dono/prazo/estado do PoC por id de critério |
| Recomendações | `/opportunities`, `/roadmap` (`features/insights/deriveInsights.ts`) | ações e vereditos | Lacunas do Pulse alimentam Opportunities; Roadmap apresenta |
| Adoção | `/adoption` (visão da plataforma) | adoção por capacidade | Manter os dois, uma leitura, link entre eles |
| Consumo | `/consumption`, `/licensing` | DPS badge, relatório FinOps | Um único "custo do app"; link para o FinOps |
| Entregáveis | SE Report, deck Tech Wrapup, Coverage PDF (nota do PoC) | PDFs overall/plan/criteria/FinOps | Deck e SE Report passam a usar o resultado do Pulse; PDFs do Pulse como anexos |
| Nomes | `/problems` = "Dynatrace Intelligence"; `/` = "Overview" | barra "Dynatrace Intelligence"; `/pulse` = "Overview" | Renomear a página do PoC (ex.: "Problems & Davis") |

Sem sobreposição: Timeline, Topology, Technologies, Cloud, Business, Experience, AIOps & RCA, Security, Competitor,
Evidence inteiro, Value & ROI, Licensing, Builder, Settings — mostram o que a PoC provou; o Pulse mede uso da plataforma.

## 4. Plano em fases

**Fase 1 — proteger dados e custo (Pulse, regenerar o kit)**
1. Histórico com namespace próprio quando embutido; nunca apagar automaticamente; "New PoC" limpa o histórico do Pulse.
2. Cache com id por usuário; preservar marca de parcial.
3. `defaultScanLimitGbytes` em toda consulta, teto do scan compartilhado e orçamento por execução; cancelar ao desistir.
4. Motor num provider único (não reexecuta ao voltar para `/pulse`); cancelar execução no unmount.
5. Ignorar objetos criados pelo PoC Builder nos critérios do Pulse.

**Fase 2 — um número por fato**
6. Problemas: dedup por `event.id` e mesmo predicado de causa raiz no catálogo do PoC; janelas visíveis.
7. Adoção: Pulse exclui usuários Dynatrace e `my.poc.automation` (ou recebe a leitura do PoC).
8. Cobertura infra/logs/RUM: nomes distintos no PoC; filtro `real_user` no Pulse; janela do Pulse visível ou alinhada.
9. Consumo do Pulse no `sessionMeter` e no pré-voo.
10. Renomear `/problems` para evitar o segundo "Dynatrace Intelligence".

**Fase 3 — um motor só**
11. Kit expõe o resultado (nota, capacidades, ações) → deck, SE Report, Executive summary e plano de ação passam a usá-lo.
12. Aposentar do `/coverage`: Summary, Index and capabilities, Findings, Before and after e o Coverage PDF/JSON/CSV,
    depois de cruzar regra a regra os achados ASM (`features/assessment/findings.ts`) com os critérios do Pulse.
13. Opportunities consome as lacunas do Pulse.

Cada mudança no PoC segue as regras do repositório (escopos, deck golden, ordem do dono); as correções do Pulse são
feitas no repositório do Pulse e chegam ao PoC por `node scripts/export-coverage-kit.mjs`.
