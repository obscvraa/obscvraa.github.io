---
layout: post
title: "Guia: HTTP Request Smuggling"
description: "Fundamentos de HTTP Desync, CL.TE, TE.CL, TE.TE, HTTP/2, h2c, WebSockets, Browser Desync, impactos e mitigação."
date: 2026-12-18
categories: [guia]
tags: [http, http2, request-smuggling, desync, websocket, proxy, seguranca-web]
---

# Guia: HTTP Request Smuggling

HTTP Request Smuggling é uma classe de vulnerabilidades em que componentes de uma comunicação HTTP discordam sobre os limites ou o significado das mensagens. Essa inconsistência pode causar processamento indevido de requisições, respostas fora de ordem e falhas de autorização.

## Índice

1. [Arquitetura e fundamentos](#fundamentos)
2. [CL.TE](#cl-te)
3. [TE.CL](#te-cl)
4. [TE.TE](#te-te)
5. [HTTP/2 e downgrade](#http2)
6. [Request Tunneling](#tunneling)
7. [h2c Smuggling](#h2c)
8. [WebSocket Smuggling](#websocket)
9. [Browser Desync](#browser)
10. [Impactos e vulnerabilidades relacionadas](#impactos)
11. [Diagnóstico e mitigação](#diagnostico)
12. [Consulta rápida](#consulta)
13. [Referências](#referencias)
14. [Exemplos e mitigação por variante](#14-exemplos-de-interpretação-e-mitigação-por-variante)
15. [Interpretação de evidências](#15-como-interpretar-evidências)

<a id="fundamentos"></a>

## 1. Arquitetura e fundamentos

~~~text
Navegador → CDN / WAF → Reverse Proxy → Back-end
                          ↓
                        Cache
~~~

O front-end recebe e encaminha tráfego; o back-end processa a aplicação. Um load balancer distribui tráfego entre servidores. Um reverse proxy representa os servidores perante o cliente. Esses papéis podem coexistir no mesmo componente.

### Estrutura HTTP/1.1

~~~http
POST /example HTTP/1.1
Host: example.com
Content-Type: text/plain
Content-Length: 5

hello
~~~

| Elemento | Função |
|---|---|
| Request line | Método, destino e versão HTTP |
| Headers | Metadados da mensagem |
| Body | Conteúdo da mensagem |
| CRLF | Delimitador de linha, composto por CR e LF |
| Content-Length (CL) | Tamanho do corpo em bytes |
| Transfer-Encoding (TE) | Codificação de transferência, como chunked |

O exemplo contém cinco bytes de corpo. Em UTF-8, a quantidade de caracteres nem sempre coincide com a quantidade de bytes. CRLF ocupa dois bytes.

### Chunked transfer encoding

O corpo é dividido em blocos, cada um precedido pelo tamanho em hexadecimal. Um bloco de tamanho zero sinaliza o fim dos dados, seguido da seção de trailers, quando presente.

### Keep-Alive, Pipelining e WebSocket

| Mecanismo | Característica |
|---|---|
| Keep-Alive | Reutilização de conexão TCP |
| HTTP Pipelining | Várias requisições pendentes sem aguardar cada resposta; respostas em ordem |
| HTTP/2 Multiplexing | Streams independentes sobre uma conexão |
| WebSocket | Comunicação bidirecional por frames após negociação |

Conexões persistentes são normais. O risco surge quando a delimitação ou a mudança de protocolo é incorreta.

<a id="cl-te"></a>

## 2. CL.TE — Content-Length / Transfer-Encoding

| Componente | Interpretação |
|---|---|
| Front-end | Content-Length |
| Back-end | Transfer-Encoding |

**Causa:** divergência entre os critérios usados para delimitar o corpo.

**Impacto:** bytes podem permanecer no fluxo e ser interpretados como outra mensagem.

**Prevenção:** rejeitar mensagens ambíguas, aplicar regras consistentes de framing e fechar conexões após erros de delimitação.

<a id="te-cl"></a>

## 3. TE.CL — Transfer-Encoding / Content-Length

| Componente | Interpretação |
|---|---|
| Front-end | Transfer-Encoding |
| Back-end | Content-Length |

É a situação inversa de CL.TE. A divergência pode provocar consumo incompleto ou incorreto do corpo.

**Prevenção:** garantir interpretação uniforme e reconstrução segura das mensagens encaminhadas.

<a id="te-te"></a>

## 4. TE.TE — Transfer-Encoding / Transfer-Encoding

Também chamado de Transfer-Encoding Obfuscation. Ambos os componentes suportam TE, mas divergem no tratamento de valores inválidos, duplicados ou ambíguos.

A divergência pode levar um componente a ignorar TE e recorrer a CL, resultando em comportamento equivalente a CL.TE ou TE.CL.

**Prevenção:** rejeitar codificações inválidas e combinações ambíguas; não depender de normalização permissiva.

<a id="http2"></a>

## 5. HTTP/2 Request Smuggling

HTTP/2 utiliza frames binários, streams e pseudo-headers, como :method, :path, :scheme e :authority. O framing e o sinal END_STREAM delimitam mensagens, em vez de depender do modelo textual do HTTP/1.1.

O campo content-length continua permitido, mas deve corresponder ao conteúdo efetivo. Transfer-Encoding não é permitido em HTTP/2; o campo TE tem uso restrito ao valor trailers.

### HTTP Downgrade

~~~text
Cliente -- HTTP/2 --> Proxy -- HTTP/1.1 --> Back-end
~~~

A tradução entre protocolos pode introduzir inconsistências.

| Variante | Conceito |
|---|---|
| H2.CL | Divergência envolvendo o tamanho declarado na tradução para HTTP/1.1 |
| H2.TE | Tratamento indevido de Transfer-Encoding durante a tradução |
| CRLF Injection | Caracteres de controle indevidamente convertidos em delimitadores HTTP/1.1 |

**Prevenção:** validar campos HTTP/2, rejeitar caracteres proibidos e utilizar HTTP/2 de ponta a ponta quando viável.

<a id="tunneling"></a>

## 6. Request Tunneling vs Desync

Desync é a perda de sincronização entre mensagens. Request Tunneling descreve o encaminhamento de tráfego através de uma conexão que deixa de receber a inspeção HTTP esperada.

Uma conexão dedicada a um cliente limita a interferência direta em conexões de outros usuários, mas não elimina riscos de autorização ou cache compartilhado.

<a id="h2c"></a>

## 7. h2c Smuggling

| Identificador | Significado |
|---|---|
| h2 | HTTP/2 sobre TLS, normalmente negociado por ALPN |
| h2c | HTTP/2 sem TLS |

O mecanismo histórico de upgrade h2c via HTTP/1.1 foi descontinuado na especificação atual, embora ainda exista em implementações legadas.

**Causa:** encaminhamento indevido da negociação de upgrade e perda da inspeção de tráfego pelo proxy.

**Prevenção:** desabilitar upgrades não necessários, controlar protocolos permitidos e aplicar autorização no back-end.

<a id="websocket"></a>

## 8. WebSocket Smuggling

WebSocket permite comunicação full-duplex, utilizada em chats, jogos e sistemas de monitoramento em tempo real.

~~~text
Cliente → Solicitação de upgrade → Servidor
Cliente ← 101 Switching Protocols ← Servidor
Cliente ↔ Frames WebSocket ↔ Servidor
~~~

No handshake HTTP/1.1, o código 101 indica mudança de protocolo; 426 pode indicar que o upgrade solicitado não foi aceito.

### Broken WebSocket Tunnel

O proxy cria um túnel mesmo sem confirmação válida do upgrade. O back-end permanece utilizando HTTP.

### WebSocket Smuggling associado a SSRF

Uma aplicação que propaga respostas de serviços externos sem validação pode comprometer a confiança do proxy no resultado da negociação.

**Prevenção:** verificar o handshake completo, restringir upgrades a rotas previstas, impedir propagação indevida de respostas externas e aplicar autorização no servidor. Uma allowlist de versões WebSocket, isoladamente, não corrige a falha.

<a id="browser"></a>

## 9. Browser Desync — Client-Side Desync (CSD)

A dessincronização ocorre entre navegador e servidor, sem necessariamente envolver reverse proxy. Um servidor que responde antes de consumir corretamente o corpo e mantém a conexão reutilizável pode deixar o fluxo em estado inconsistente.

| Desync tradicional | Browser Desync |
|---|---|
| Divergência entre componentes servidores | Divergência entre navegador e servidor |
| Pode afetar conexões compartilhadas | Afeta conexões reutilizadas pelo navegador |

A CVE-2022-29361 está associada ao Werkzeug 2.1.0. Browser Desync pode ser combinado com XSS em condições específicas, mas não implica automaticamente bypass de CORS, SameSite ou HttpOnly.

**Prevenção:** consumir integralmente o corpo ou encerrar a conexão, atualizar bibliotecas HTTP e corrigir falhas de XSS.

<a id="impactos"></a>

## 10. Impactos e vulnerabilidades relacionadas

| Conceito | Impacto potencial |
|---|---|
| Response Queue Poisoning | Associação incorreta de respostas a requisições |
| Web Cache Poisoning | Armazenamento de conteúdo incorreto sob uma chave de cache |
| Internal Header Leakage | Exposição de metadados internos |
| Authorization Bypass | Contorno de controles aplicados apenas no proxy |
| SSRF | Requisições indevidas iniciadas pelo servidor |
| XSS | Execução de scripts não autorizados no contexto da aplicação |
| Session Hijacking | Comprometimento de uma sessão |

Esses impactos dependem da arquitetura e não são consequências inevitáveis de toda vulnerabilidade de smuggling.

<a id="diagnostico"></a>

## 11. Diagnóstico e mitigação

A investigação deve começar pela arquitetura, não por combinações aleatórias de headers.

- Inventariar proxies, servidores, versões HTTP e pontos de tradução.
- Revisar configurações e dependências contra avisos de segurança.
- Correlacionar logs do front-end e back-end, identificadores de requisição e erros de parsing.
- Validar em ambiente isolado que mensagens inválidas sejam rejeitadas sem reutilização insegura da conexão.
- Monitorar respostas fora de ordem, erros 400/502 e divergências entre contagens de requisições. Esses sinais não comprovam uma vulnerabilidade isoladamente.

### Checklist de proteção

- Rejeitar framing ambíguo e campos inválidos.
- Não encaminhar mensagens HTTP malformadas.
- Encerrar conexões quando não for possível determinar seus limites com segurança.
- Validar upgrades e restringir protocolos desnecessários.
- Atualizar proxies e bibliotecas.
- Aplicar autenticação e autorização também no back-end.
- Revisar chaves de cache e impedir armazenamento de respostas sensíveis.
- Corrigir SSRF e XSS; utilizar cookies HttpOnly, Secure e SameSite conforme a aplicação.

<a id="consulta"></a>

## 12. Consulta rápida

| Termo | Ponto central |
|---|---|
| CL.TE | Front-end CL, back-end TE |
| TE.CL | Front-end TE, back-end CL |
| TE.TE | Interpretação divergente de TE |
| H2.CL / H2.TE | Inconsistência na tradução HTTP/2 |
| h2c | Negociação de protocolo sem TLS |
| WebSocket Smuggling | Túnel estabelecido indevidamente |
| Browser Desync | Dessincronização da conexão do navegador |
| Cache Poisoning | Associação incorreta de conteúdo ao cache |

<a id="referencias"></a>

## 13. Referências

- [RFC 9110 — HTTP Semantics](https://www.rfc-editor.org/rfc/rfc9110)
- [RFC 9112 — HTTP/1.1](https://www.rfc-editor.org/rfc/rfc9112)
- [RFC 9113 — HTTP/2](https://www.rfc-editor.org/rfc/rfc9113)
- [RFC 6455 — WebSocket Protocol](https://www.rfc-editor.org/rfc/rfc6455)
- [CWE-444 — Inconsistent Interpretation of HTTP Requests](https://cwe.mitre.org/data/definitions/444.html)
- [CVE-2022-29361](https://www.cve.org/CVERecord?id=CVE-2022-29361)

## 14. Exemplos de interpretação e mitigação por variante

Os exemplos abaixo são representações conceituais de logs e fluxos. Uma divergência observada precisa ser correlacionada com a configuração e com os registros de ambos os componentes.

### CL.TE

**Onde está a falha** O intermediário delimita a mensagem por Content-Length e o servidor seguinte considera Transfer-Encoding.

**Exemplo de diagnóstico** O proxy registra uma mensagem completa. O servidor registra o término do corpo antes do ponto registrado pelo proxy. Os bytes restantes podem afetar a mensagem seguinte.

**Mitigação** Rejeitar mensagens com CL e TE simultâneos. A RFC 9112 determina precedência de TE e exige remoção de CL antes de encaminhar quando um intermediário opta por processar a mensagem. Encerrar conexões com framing inválido.

### TE.CL

**Onde está a falha** O proxy interpreta a codificação de transferência e o servidor seguinte utiliza o tamanho declarado em CL.

**Exemplo de diagnóstico** O registro do proxy indica término de um corpo chunked. O back-end contabiliza um tamanho diferente e pode aguardar bytes adicionais.

**Mitigação** Aplicar a mesma política de framing em todos os saltos e reconstruir a mensagem de saída sem campos conflitantes.

### TE.TE

**Onde está a falha** Componentes divergem ao interpretar valores de Transfer-Encoding inválidos ou duplicados. Um deles pode ignorar TE.

**Exemplo de diagnóstico** Um salto registra codificação inválida enquanto o outro registra chunked para a mesma mensagem.

**Mitigação** Rejeitar codificações inválidas e combinações ambíguas. Padronizar versões e configurações dos parsers.

### CL.0 e 0.CL

**Onde está a falha** Um componente considera o corpo vazio enquanto outro considera o tamanho declarado. A ordem identifica a interpretação do primeiro e do segundo componente.

**Exemplo de diagnóstico** Um endpoint responde antes de consumir o corpo, mantendo a conexão aberta. Em 0.CL, o servidor seguinte pode aguardar dados e provocar timeout.

**Mitigação** Consumir integralmente o corpo conforme o framing ou fechar a conexão antes de reutilizá-la. Revisar respostas antecipadas e redirecionamentos.

### Desync por timeout

**Onde está a falha** Um componente considera concluída uma mensagem após um timeout e mantém a conexão reutilizável.

**Exemplo de diagnóstico** Um registro mostra timeout de leitura e outro mostra reutilização posterior da conexão incompleta.

**Mitigação** Descartar conexões com mensagens incompletas e alinhar políticas de timeout entre os componentes.

### H2.CL

**Onde está a falha** A tradução HTTP/2 para HTTP/1.1 preserva um Content-Length incompatível com os dados recebidos.

**Exemplo de diagnóstico** Os frames contêm uma quantidade de bytes diferente da declarada no header.

**Mitigação** Validar o comprimento dos frames DATA e rejeitar mensagens inconsistentes antes de encaminhar. Preferir HTTP/2 de ponta a ponta quando viável.

### H2.TE

**Onde está a falha** O intermediário aceita ou encaminha indevidamente Transfer-Encoding em uma mensagem HTTP/2.

**Exemplo de diagnóstico** Um log HTTP/2 contém um campo proibido que aparece no tráfego HTTP/1.1 de saída.

**Mitigação** Rejeitar campos proibidos em HTTP/2 e validar a mensagem produzida na conversão. O campo TE com valor trailers tem tratamento específico.

### H2.0 e desync no processamento HTTP/2

**Onde está a falha** Um componente recebe uma mensagem HTTP/2 com conteúdo e outro a trata como vazia após a tradução ou o processamento.

**Exemplo de diagnóstico** A entrada contém DATA e o registro do servidor de origem indica corpo vazio.

**Mitigação** Validar o conteúdo durante a tradução e assegurar consumo ou encerramento seguro das conexões. Revisar o tratamento de streams cancelados.

### CRLF Injection e request splitting

**Onde está a falha** Dados de um campo são convertidos indevidamente em delimitadores de linhas HTTP/1.1.

**Exemplo de diagnóstico** Um único campo de entrada aparece como múltiplos campos nos logs do servidor seguinte.

**Mitigação** Rejeitar CR e LF em valores de campos onde são proibidos. Usar bibliotecas de serialização HTTP e validar a saída.

### h2c Smuggling

**Onde está a falha** Um proxy encaminha uma negociação de protocolo sem manter os controles esperados sobre o tráfego subsequente.

**Exemplo de diagnóstico** A política do proxy registra apenas a requisição inicial e o servidor registra outras rotas no túnel.

**Mitigação** Desabilitar upgrades h2c legados quando desnecessários e aplicar autorização no servidor de origem. O uso histórico do token h2c para Upgrade foi descontinuado na RFC 9113.

### WebSocket Smuggling

**Onde está a falha** O proxy estabelece um túnel após uma negociação inválida ou confia em uma resposta 101 produzida indevidamente.

**Exemplo de diagnóstico** O proxy registra upgrade enquanto a aplicação continua processando HTTP.

**Mitigação** Validar o handshake e a resposta 101 no contexto esperado, restringir upgrades às rotas necessárias e impedir propagação indevida de respostas externas. Uma lista de versões permitidas isoladamente é insuficiente.

### Browser Desync

**Onde está a falha** O servidor responde sem consumir o corpo completo e reutiliza a conexão com o navegador.

**Exemplo de diagnóstico** A navegação recebe uma resposta inesperada após uma resposta antecipada. A correlação com logs é necessária para confirmar a causa.

**Mitigação** Atualizar o servidor, consumir o corpo ou encerrar a conexão e corrigir falhas de XSS que possam ampliar o impacto.

### Request Tunneling

**Onde está a falha** Um túnel ou uma tradução deixa mensagens subsequentes fora dos controles HTTP esperados no proxy.

**Exemplo de diagnóstico** O back-end registra uma rota que não aparece nos registros de autorização do proxy.

**Mitigação** Aplicar autorização no back-end, restringir túneis e revisar a inspeção após mudanças de protocolo.

### Response Queue Poisoning e Web Cache Poisoning

**Onde está a falha** Uma resposta é associada à requisição ou à chave de cache incorreta. São impactos possíveis de diferentes falhas de processamento.

**Exemplo de diagnóstico** A URL de um arquivo estático retorna conteúdo correspondente a outro recurso.

**Mitigação** Descartar respostas excedentes, impedir reutilização de conexões dessincronizadas e revisar chaves e políticas de cache. Invalidar objetos afetados após corrigir a origem.

### Response Splitting

**Onde está a falha** Dados não confiáveis são incorporados a uma resposta sem validação e alteram sua estrutura.

**Exemplo de diagnóstico** Um valor fornecido pela aplicação aparece como um campo adicional de resposta.

**Mitigação** Validar valores de headers e usar APIs de resposta que rejeitem caracteres de controle. A falha pode ocorrer independentemente de request smuggling.

## 15. Como interpretar evidências

| Evidência | Verificação defensiva |
|---|---|
| HTTP 400 | Conferir motivo da rejeição e fechamento da conexão |
| HTTP 502 ou 504 | Correlacionar erros e timeouts dos dois componentes |
| HTTP 101 | Conferir negociação e protocolo efetivamente estabelecido |
| Resposta inesperada | Correlacionar identificadores, rota e chave de cache |
| Diferença de contagem | Considerar retries, cache e conexões reutilizadas |

Nenhum desses sinais confirma sozinho uma vulnerabilidade.

## Referências adicionais

- [PortSwigger Research — HTTP desync](https://portswigger.net/research/http1-must-die)
- [RFC 9114 — HTTP/3](https://www.rfc-editor.org/rfc/rfc9114)
