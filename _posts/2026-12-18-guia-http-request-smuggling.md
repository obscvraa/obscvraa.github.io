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
