---
layout: post
title: "Guia: HTTP Request Smuggling"
description: "Conceitos, exemplos de interpretação e mitigação de HTTP desync."
date: 2026-12-18
categories: [guia]
tags: [http, http2, request-smuggling, desync, websocket, proxy, seguranca-web]
---

# Guia: HTTP Request Smuggling

HTTP Request Smuggling ocorre quando componentes discordam sobre os limites ou a interpretação de mensagens HTTP. A divergência pode afetar a associação de respostas, a autorização e o cache.

## Fundamentos

- **CL** significa Content-Length, comprimento em bytes.
- **TE** significa Transfer-Encoding, codificação de transferência.
- **0** indica que o componente considera o corpo vazio.
- **H2** identifica HTTP/2.
- A ordem nas variantes indica a interpretação do primeiro e do segundo componente.

```text
Cliente → Proxy → Servidor de origem
          ↓             ↓
       Framing A     Framing B
```

## Índice

1. [CL.TE](#variante-1)
2. [TE.CL](#variante-2)
3. [TE.TE](#variante-3)
4. [CL.0](#variante-4)
5. [0.CL](#variante-5)
6. [Desync por timeout](#variante-6)
7. [H2.CL](#variante-7)
8. [H2.TE](#variante-8)
9. [H2.0](#variante-9)
10. [CRLF Injection / Request Splitting](#variante-10)
11. [h2c Smuggling](#variante-11)
12. [WebSocket Smuggling](#variante-12)
13. [Browser Desync](#variante-13)
14. [Request Tunneling](#variante-14)
15. [Response Queue Poisoning](#variante-15)
16. [Web Cache Poisoning](#variante-16)
17. [Response Splitting](#variante-17)

Os exemplos representam logs e interpretações. A presença de erros ou timeouts isolados não confirma uma vulnerabilidade.

<a id="variante-1"></a>

## CL.TE

**Conceito** — O proxy usa Content-Length e o servidor usa Transfer-Encoding.

**Vulnerabilidade** — Os dois componentes delimitam o mesmo corpo de formas diferentes.

**Exemplo de interpretação**

```text
Proxy: corpo completo por CL
Servidor: corpo encerrado por TE
```

**Mitigação** — Rejeitar CL e TE simultâneos e fechar conexões ambíguas.

---

<a id="variante-2"></a>

## TE.CL

**Conceito** — O proxy usa Transfer-Encoding e o servidor usa Content-Length.

**Vulnerabilidade** — O comprimento declarado diverge do término da codificação.

**Exemplo de interpretação**

```text
Proxy: fim por chunked
Servidor: aguarda bytes por CL
```

**Mitigação** — Uniformizar o processamento e remover campos conflitantes antes do encaminhamento.

---

<a id="variante-3"></a>

## TE.TE

**Conceito** — Os componentes interpretam Transfer-Encoding de formas diferentes.

**Vulnerabilidade** — Um parser aceita uma codificação que o outro rejeita ou ignora.

**Exemplo de interpretação**

```text
Proxy: TE válido
Servidor: TE inválido
```

**Mitigação** — Rejeitar valores inválidos ou ambíguos em todos os saltos.

---

<a id="variante-4"></a>

## CL.0

**Conceito** — O primeiro componente considera o tamanho declarado e o segundo considera o corpo vazio.

**Vulnerabilidade** — O servidor responde sem consumir o corpo e reutiliza a conexão.

**Exemplo de interpretação**

```text
Proxy: corpo de 5 bytes
Servidor: corpo de 0 bytes
```

**Mitigação** — Consumir o corpo integralmente ou fechar a conexão.

---

<a id="variante-5"></a>

## 0.CL

**Conceito** — O primeiro componente considera o corpo vazio e o segundo espera o tamanho declarado.

**Vulnerabilidade** — O servidor aguarda dados que o intermediário considera ausentes.

**Exemplo de interpretação**

```text
Proxy: corpo de 0 bytes
Servidor: aguarda 5 bytes
```

**Mitigação** — Validar o framing e descartar conexões incompletas.

---

<a id="variante-6"></a>

## Desync por timeout

**Conceito** — Uma mensagem incompleta sofre timeout durante a leitura.

**Vulnerabilidade** — A conexão permanece reutilizável após a interrupção da leitura.

**Exemplo de interpretação**

```text
Leitura: timeout
Conexão: reutilizada indevidamente
```

**Mitigação** — Fechar a conexão quando a leitura do corpo falhar.

---

<a id="variante-7"></a>

## H2.CL

**Conceito** — A tradução de HTTP/2 preserva um comprimento incompatível.

**Vulnerabilidade** — O comprimento declarado difere dos dados dos frames.

**Exemplo de interpretação**

```text
HTTP/2: 5 bytes DATA
Header: comprimento 0
```

**Mitigação** — Validar content-length antes de encaminhar e rejeitar divergências.

---

<a id="variante-8"></a>

## H2.TE

**Conceito** — Um campo Transfer-Encoding proibido atravessa a tradução.

**Vulnerabilidade** — O servidor HTTP/1.1 pode interpretar o campo como framing.

**Exemplo de interpretação**

```text
Entrada HTTP/2: transfer-encoding presente
Validação: rejeitar
```

**Mitigação** — Rejeitar campos proibidos e validar a mensagem HTTP/1.1 gerada.

---

<a id="variante-9"></a>

## H2.0

**Conceito** — Um componente considera vazio um corpo HTTP/2 recebido.

**Vulnerabilidade** — O conteúdo é ignorado durante o processamento ou tradução.

**Exemplo de interpretação**

```text
Entrada: DATA presente
Saída: corpo vazio
```

**Mitigação** — Validar o processamento dos frames e encerrar conexões inconsistentes.

---

<a id="variante-10"></a>

## CRLF Injection / Request Splitting

**Conceito** — Caracteres de controle são interpretados como delimitadores.

**Vulnerabilidade** — Dados de um campo passam a alterar a estrutura HTTP/1.1.

**Exemplo de interpretação**

```text
Entrada: valor com controle inválido
Saída: campo adicional inesperado
```

**Mitigação** — Rejeitar CR e LF em valores de headers e usar serialização segura.

---

<a id="variante-11"></a>

## h2c Smuggling

**Conceito** — Um upgrade legado permite um túnel HTTP/2 sem inspeção esperada.

**Vulnerabilidade** — O proxy encaminha a negociação e perde visibilidade das rotas seguintes.

**Exemplo de interpretação**

```text
Proxy: registra negociação
Origem: registra rotas adicionais
```

**Mitigação** — Desabilitar upgrades desnecessários e autorizar cada rota na origem.

---

<a id="variante-12"></a>

## WebSocket Smuggling

**Conceito** — Uma negociação de protocolo pode criar um túnel indevido.

**Vulnerabilidade** — O proxy confia em um upgrade inválido ou em resposta inadequadamente propagada.

**Exemplo de interpretação**

```text
Proxy: túnel ativo
Origem: continua em HTTP
```

**Mitigação** — Validar a negociação, restringir rotas e corrigir SSRF e autorização.

---

<a id="variante-13"></a>

## Browser Desync

**Conceito** — O navegador reutiliza uma conexão cujo fluxo foi dessincronizado pelo servidor.

**Vulnerabilidade** — O servidor responde cedo e deixa dados não consumidos.

**Exemplo de interpretação**

```text
Servidor: resposta antecipada
Navegador: conexão reutilizada
```

**Mitigação** — Consumir o corpo ou fechar a conexão e atualizar o servidor.

---

<a id="variante-14"></a>

## Request Tunneling

**Conceito** — Mensagens em um túnel podem escapar dos controles esperados.

**Vulnerabilidade** — O intermediário inspeciona a negociação inicial e deixa de avaliar tráfego posterior.

**Exemplo de interpretação**

```text
Proxy: rota inicial autorizada
Origem: rota adicional registrada
```

**Mitigação** — Aplicar autorização na origem e limitar os protocolos de túnel.

---

<a id="variante-15"></a>

## Response Queue Poisoning

**Conceito** — Respostas são associadas às requisições pendentes incorretamente.

**Vulnerabilidade** — Uma resposta excedente altera a sequência esperada.

**Exemplo de interpretação**

```text
Requisição A: resposta A
Requisição B: resposta inesperada
```

**Mitigação** — Descartar dados excedentes e encerrar conexões dessincronizadas.

---

<a id="variante-16"></a>

## Web Cache Poisoning

**Conceito** — Uma resposta incorreta é armazenada sob uma chave de cache.

**Vulnerabilidade** — A associação incorreta pode decorrer de desync ou de outras falhas de cache.

**Exemplo de interpretação**

```text
Chave: recurso A
Conteúdo: recurso B
```

**Mitigação** — Validar associação e políticas de cache, corrigir a origem e invalidar objetos afetados.

---

<a id="variante-17"></a>

## Response Splitting

**Conceito** — Dados não validados alteram a estrutura de uma resposta.

**Vulnerabilidade** — Caracteres de controle podem ser interpretados como delimitadores de headers.

**Exemplo de interpretação**

```text
Header: valor inválido
Resultado: campo adicional
```

**Mitigação** — Rejeitar caracteres de controle em headers de resposta.

---

## Referências

- [RFC 9112 — HTTP/1.1](https://www.rfc-editor.org/rfc/rfc9112)
- [RFC 9113 — HTTP/2](https://www.rfc-editor.org/rfc/rfc9113)
- [RFC 9114 — HTTP/3](https://www.rfc-editor.org/rfc/rfc9114)
- [RFC 6455 — WebSocket](https://www.rfc-editor.org/rfc/rfc6455)
- [CWE-444 — Interpretação inconsistente de HTTP](https://cwe.mitre.org/data/definitions/444.html)
- [PortSwigger Research — HTTP desync](https://portswigger.net/research/http1-must-die)
