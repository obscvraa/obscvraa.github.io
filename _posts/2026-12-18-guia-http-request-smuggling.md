---
layout: post
title: "Guia: HTTP Request Smuggling"
description: "Variantes, exemplos HTTP, causas e mitigação."
date: 2026-12-18
categories: [guia]
tags: [http, http2, request-smuggling, desync, websocket, proxy, seguranca-web]
---

# Guia: HTTP Request Smuggling

HTTP Request Smuggling é uma divergência na interpretação de mensagens HTTP entre componentes. Pode comprometer autorização, integridade de respostas e cache.

## Fundamentos

```text
Cliente → CDN/WAF → Reverse Proxy → Back-end
```

| Termo | Significado |
|---|---|
| CL | Content-Length: comprimento em bytes |
| TE | Transfer-Encoding: codificação de transferência |
| 0 | Corpo considerado vazio |
| H2 | HTTP/2: frames e streams |
| CRLF | Delimitador de linha HTTP/1.1 (dois bytes) |
| Keep-Alive | Reutilização de conexão |
| Framing | Delimitação de mensagens |

A ordem CL.TE indica o critério do primeiro e do segundo componente. HTTP/2 usa frames e END_STREAM; Content-Length, quando presente, deve corresponder ao conteúdo. Pipelining envia requisições sem esperar cada resposta; multiplexação H2 usa streams independentes.

Os exemplos são requisições de controle válidas ou representações de testes internos, não payloads de exploração. Os comandos cURL pressupõem um serviço local disponível; -i inclui headers, -d envia dados via POST e --http1.1/--http2 selecionam o protocolo.

## Índice

- [CL.TE](#variante-1)
- [TE.CL](#variante-2)
- [TE.TE](#variante-3)
- [CL.0](#variante-4)
- [0.CL](#variante-5)
- [Pause-based Desync](#variante-6)
- [H2.CL](#variante-7)
- [H2.TE](#variante-8)
- [H2.0](#variante-9)
- [CRLF Injection / Request Splitting](#variante-10)
- [h2c Smuggling](#variante-11)
- [WebSocket Smuggling](#variante-12)
- [Browser Desync (CSD)](#variante-13)
- [Request Tunneling](#variante-14)
- [Response Queue Poisoning](#variante-15)
- [Web Cache Poisoning](#variante-16)
- [Response Splitting](#variante-17)

<a id="variante-1"></a>

## CL.TE

**Como ocorre:** O front-end delimita pelo Content-Length; o back-end interpreta Transfer-Encoding. A falha está na discordância entre parsers sobre o fim do corpo.

**Exemplo**

```http
POST /example HTTP/1.1
Host: example.test
Content-Length: 5

hello
```

Este é o formato CL normal. Se outro componente utilizar framing TE incompatível, os limites podem divergir.

**Mitigação:** Rejeitar framing ambíguo; se houver encaminhamento conforme RFC 9112, remover CL e processar TE corretamente. Fechar conexões ambíguas.

---

<a id="variante-2"></a>

## TE.CL

**Como ocorre:** O front-end interpreta chunked; o back-end utiliza CL. O corpo codificado e o conteúdo decodificado têm tamanhos diferentes.

**Exemplo**

```http
POST /example HTTP/1.1
Host: example.test
Transfer-Encoding: chunked

5
hello
0

```

O chunk contém cinco bytes de conteúdo; os delimitadores também ocupam bytes no transporte. O receptor não deve confundir esses comprimentos. As linhas representam CRLF, incluindo a linha vazia final.

**Mitigação:** Decodificar e reconstruir mensagens com framing consistente; rejeitar conflitos.

---

<a id="variante-3"></a>

## TE.TE

**Como ocorre:** Os dois componentes suportam TE, mas discordam sobre sua sintaxe ou validade.

**Exemplo**

```text
Transfer-Encoding: chunked

Parser A: aceita codificação válida
Parser B: deve aceitar a mesma codificação
```

O exemplo é um controle válido. Valores inválidos não devem provocar fallback silencioso para outro framing.

**Mitigação:** Validar a gramática dos campos e rejeitar codificações ambíguas.

---

<a id="variante-4"></a>

## CL.0

**Como ocorre:** O primeiro componente reconhece o corpo; o segundo ignora seu conteúdo e pode deixar bytes pendentes.

**Exemplo**

```bash
curl --http1.1 -i -d 'hello' http://localhost:8000/example
```

POST normal com cinco bytes. Mesmo quando a rota rejeita o método, o servidor precisa consumir o corpo ou fechar a conexão.

**Mitigação:** Consumir o corpo conforme framing ou fechar a conexão antes de reutilizá-la.

---

<a id="variante-5"></a>

## 0.CL

**Como ocorre:** O primeiro componente considera a mensagem sem corpo; o segundo espera conteúdo conforme CL.

**Exemplo**

```text
Caso de teste interno:
corpo reconhecido pelo primeiro parser: ausente
segundo parser: espera conteúdo
```

A diferença pode bloquear a leitura ou comprometer a delimitação posterior.

**Mitigação:** Validar framing antes de encaminhar; descartar conexões incompletas.

---

<a id="variante-6"></a>

## Pause-based Desync

**Como ocorre:** Uma resposta antecipada ou timeout deixa uma mensagem incompleta em conexão reutilizável.

**Exemplo**

```text
Teste unitário de leitura:
entrada incompleta → timeout → conexão fechada
```

A falha ocorre quando o último estado é reutilizável em vez de fechado.

**Mitigação:** Encerrar conexões após timeout de leitura ou erro de framing.

---

<a id="variante-7"></a>

## H2.CL

**Como ocorre:** Na tradução H2 para H1, o comprimento declarado pode divergir dos dados dos frames DATA.

**Exemplo**

```text
:method: POST
:path: /example
content-length: 5
DATA: hello
END_STREAM
```

Representação decodificada de HTTP/2 válido, não bytes de rede. O comprimento precisa coincidir com os dados.

**Mitigação:** Rejeitar mensagens com comprimento inconsistente e validar a tradução.

---

<a id="variante-8"></a>

## H2.TE

**Como ocorre:** Um campo Transfer-Encoding proibido em H2 chega indevidamente ao parser HTTP/1.1.

**Exemplo**

```text
HTTP/2 — campo permitido:
te: trailers
```

TE: trailers não é Transfer-Encoding. A distinção é importante durante a conversão.

**Mitigação:** Rejeitar Transfer-Encoding em H2 e campos proibidos; validar a saída H1.

---

<a id="variante-9"></a>

## H2.0

**Como ocorre:** O corpo recebido em HTTP/2 é ignorado por um componente posterior.

**Exemplo**

```bash
curl --http2 -i -d 'hello' https://localhost:8443/example
```

Requisição normal para serviço local com HTTP/2 e certificado confiável. O corpo deve ser tratado corretamente mesmo em respostas antecipadas.

**Mitigação:** Validar tradução, consumo do corpo e encerramento de conexões.

---

<a id="variante-10"></a>

## CRLF Injection / Request Splitting

**Como ocorre:** Dados de campos são serializados indevidamente como delimitadores HTTP/1.1.

**Exemplo**

```text
X-Note: hello

CR = 0x0D
LF = 0x0A
```

O header normal possui um valor textual. Caracteres de controle dentro do valor não podem virar novas linhas de protocolo.

**Mitigação:** Rejeitar CR/LF em valores de campos; usar serializadores HTTP seguros.

---

<a id="variante-11"></a>

## h2c Smuggling

**Como ocorre:** Um upgrade legado para HTTP/2 sem TLS pode deixar o tráfego posterior fora da política do proxy.

**Exemplo**

```text
Cliente → proxy → origem
Protocolo: HTTP/2 sem TLS (h2c)
```

HTTP/2 sem TLS não é por si só vulnerável. A falha está no encaminhamento inseguro da negociação e na ausência de autorização posterior.

**Mitigação:** Desabilitar upgrades legados desnecessários; aplicar autorização na origem.

---

<a id="variante-12"></a>

## WebSocket Smuggling

**Como ocorre:** Um túnel é criado sem negociação válida ou mediante confiança indevida em resposta externa, inclusive em cenários associados a SSRF.

**Exemplo**

```http
HTTP/1.1 101 Switching Protocols
Upgrade: websocket
Connection: Upgrade
```

Trecho ilustrativo de resposta de upgrade, não handshake completo. O status 101 sozinho não comprova uma negociação válida.

**Mitigação:** Validar handshake completo e estado do protocolo; restringir rotas e corrigir SSRF.

---

<a id="variante-13"></a>

## Browser Desync (CSD)

**Como ocorre:** O servidor HTTP responde sem consumir o corpo e o navegador reutiliza a conexão. Não exige necessariamente proxy.

**Exemplo**

```bash
curl --http1.1 -i --data 'hello' http://localhost:8000/example
```

Controle de POST comum; cURL não reproduz o comportamento do navegador. Uma resposta antecipada não prova CSD. XSS pode ampliar o impacto.

**Mitigação:** Consumir corpo ou fechar conexão; atualizar servidor e corrigir XSS. HttpOnly reduz exposição direta de cookies.

---

<a id="variante-14"></a>

## Request Tunneling

**Como ocorre:** Uma requisição vista pelo front-end corresponde a mais de uma mensagem processada na origem; não exige necessariamente compartilhamento de conexão entre usuários.

**Exemplo**

```text
Invariante esperado:
1 requisição autorizada → 1 resposta correspondente
```

Uma divergência deve ser investigada correlacionando registros e considerando retries e respostas informativas.

**Mitigação:** Validar framing e tradução; aplicar autorização na origem e rejeitar respostas excedentes.

---

## Impactos e falhas relacionadas

<a id="variante-15"></a>

### Response Queue Poisoning

**Como ocorre:** Impacto de desync em que respostas são associadas às requisições erradas.

**Exemplo**

```text
Esperado: A → resposta A; B → resposta B
Anomalia: B → resposta A
```

Exemplo de associação incorreta, não técnica de exploração.

**Mitigação:** Descartar conexões dessincronizadas e respostas excedentes.

---

<a id="variante-16"></a>

### Web Cache Poisoning

**Como ocorre:** Impacto possível quando conteúdo incorreto é armazenado sob uma chave de cache.

**Exemplo**

```text
Chave: /style.css
Esperado: text/css
Anomalia: conteúdo de outro recurso
```

A divergência também pode ter causas independentes de smuggling.

**Mitigação:** Corrigir desync, revisar chaves e políticas de cache e invalidar objetos afetados.

---

<a id="variante-17"></a>

### Response Splitting

**Como ocorre:** Falha relacionada, mas independente: dados não confiáveis alteram a estrutura da resposta.

**Exemplo**

```http
HTTP/1.1 200 OK
Content-Type: text/plain
Content-Length: 5

hello
```

Resposta normal. Valores de headers não devem conter delimitadores injetados pela aplicação.

**Mitigação:** Usar APIs de resposta que validem campos e rejeitem caracteres de controle.

---

## Referências

- [RFC 9112 — HTTP/1.1, seções 6 e 11](https://datatracker.ietf.org/doc/html/rfc9112)
- [RFC 9113 — HTTP/2, seção 8](https://datatracker.ietf.org/doc/html/rfc9113)
- [RFC 6455 — WebSocket](https://www.rfc-editor.org/rfc/rfc6455)
- [PortSwigger — HTTP Request Smuggling](https://portswigger.net/kb/issues/00200140_http-request-smuggling)
- [PortSwigger — Client-side desync](https://portswigger.net/kb/issues/00200141_client-side-desync)
- [CWE-444](https://cwe.mitre.org/data/definitions/444.html)
