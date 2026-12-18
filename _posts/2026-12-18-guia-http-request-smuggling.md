---
layout: post
title: "Guia: HTTP Request Smuggling"
description: "Conceitos, variantes, exemplos de requisição e mitigação."
date: 2026-12-18
categories: [guia]
tags: [http, http2, request-smuggling, desync, websocket, proxy, seguranca-web]
---

# Guia: HTTP Request Smuggling

HTTP Request Smuggling acontece quando dois componentes da mesma cadeia HTTP discordam sobre onde uma requisição termina. Um proxy pode considerar que recebeu uma mensagem completa enquanto o servidor de origem ainda espera bytes — ou interpreta parte deles como outra requisição.

A falha aparece principalmente em cadeias com proxy reverso, balanceador, CDN, WAF e servidor de aplicação. O problema está na diferença entre os parsers ou na tradução de um protocolo para outro.

> **Uso dos exemplos:** os exemplos são didáticos e destinados a sistemas locais ou a testes autorizados. Os caminhos usam `/health` para evitar ações sobre contas, dados ou usuários.

## Índice

- [Como pensar no problema](#como-pensar-no-problema)
- [CL.TE](#clte)
- [TE.CL](#tecl)
- [TE.TE](#tete)
- [CL.0](#cl0)
- [0.CL](#0cl)
- [HTTP/2: H2.CL, H2.TE e H2.0](#http2-h2cl-h2te-e-h20)
- [CRLF injection e request splitting](#crlf-injection-e-request-splitting)
- [h2c smuggling](#h2c-smuggling)
- [WebSocket tunneling](#websocket-tunneling)
- [Browser desync (CSD)](#browser-desync-csd)
- [Request tunneling](#request-tunneling)
- [Detecção e impactos](#detecção-e-impactos)
- [Mitigação geral](#mitigação-geral)
- [Glossário](#glossário)

## Como pensar no problema

Uma requisição pode atravessar mais de um parser:

```text
Navegador → CDN/WAF → proxy reverso → servidor de origem
```

Em HTTP/1.1, o corpo é delimitado principalmente por `Content-Length` (CL) ou `Transfer-Encoding: chunked` (TE). A ambiguidade surge se um componente privilegia CL e outro TE, ou se um componente aceita conteúdo que outro rejeita.

CRLF significa os bytes `\r\n`, usados para encerrar linhas em HTTP/1.1. O tamanho de um corpo é contado em **bytes**, incluindo CRLFs que estejam dentro dele. As linhas vazias entre cabeçalhos e corpo também fazem parte do fluxo HTTP, mas não do valor de Content-Length.

HTTP/2 usa frames e streams para delimitar mensagens. O risco reaparece quando um intermediário converte HTTP/2 para HTTP/1.1 e serializa os dados incorretamente. Keep-alive permite reutilizar conexão; pipelining permite enviar várias requisições HTTP/1.1 sem esperar cada resposta. Em HTTP/2, streams multiplexados são separados, portanto não são o mesmo mecanismo que pipelining.

### Requisição HTTP/1.1 normal

```http
POST /search HTTP/1.1
Host: app.example
Content-Type: application/x-www-form-urlencoded
Content-Length: 9

q=health
```

O valor 9 corresponde aos bytes de `q=health`. Em requisições com conflito de enquadramento, os componentes podem discordar sobre quais bytes pertencem ao corpo.

## CL.TE

**Como ocorre:** o front-end usa Content-Length; o back-end usa Transfer-Encoding. O front-end encaminha os bytes como parte de uma requisição, enquanto o back-end encerra o corpo ao encontrar o fim dos chunks.

**Exemplo didático de payload:**

```http
POST / HTTP/1.1
Host: app.example
Content-Length: 48
Transfer-Encoding: chunked

0

GET /health HTTP/1.1
Host: app.example

```

No exemplo, o front-end lê os 48 bytes definidos por CL como corpo. O back-end que respeita TE encerra o primeiro corpo no chunk de tamanho zero e pode interpretar os bytes seguintes como uma nova requisição. Os espaços de linha neste exemplo representam CRLFs; ao testar em um ambiente local, o Content-Length precisa corresponder exatamente aos bytes enviados.

**Onde está a vulnerabilidade:** na divergência entre o parser do proxy e o parser do servidor de origem, geralmente agravada por conexão reutilizada.

**Mitigação:** rejeitar requisições com CL e TE juntos, salvo tratamento rigoroso previsto pelo padrão; normalizar a mensagem antes do encaminhamento; fechar a conexão em caso de erro ou ambiguidade.

## TE.CL

**Como ocorre:** o front-end usa Transfer-Encoding; o back-end usa Content-Length. O proxy decodifica os chunks, mas a origem usa outro limite para decidir onde termina o corpo.

**Exemplo didático de payload:**

```http
POST / HTTP/1.1
Host: app.example
Content-Length: 4
Transfer-Encoding: chunked

2b
GET /health HTTP/1.1
Host: app.example


0

```

O front-end que aceita chunked interpreta o tamanho hexadecimal do chunk e o terminador zero. O back-end que usa CL considera somente o número de bytes indicado por Content-Length; os bytes restantes podem ficar na conexão e afetar a próxima leitura. Este exemplo ilustra a diferença de framing; os comprimentos e CRLFs precisam ser calculados byte a byte para um teste controlado.

**Onde está a vulnerabilidade:** na conversão ou no encaminhamento em que um parser usa chunked e o seguinte confia em CL.

**Mitigação:** escolher uma única interpretação, decodificar e reconstruir a mensagem com um enquadramento correto; rejeitar conflitos e encerrar conexões que tenham sido parcialmente lidas.

## TE.TE

**Como ocorre:** os dois componentes aceitam Transfer-Encoding, mas interpretam de forma diferente sua sintaxe, duplicidade, ordem ou variações. Um deles pode ignorar um campo que o outro reconhece. O resultado frequentemente se reduz a uma divergência equivalente a CL.TE ou TE.CL.

**Exemplo de teste seguro:**

```http
POST /health HTTP/1.1
Host: app.example
Transfer-Encoding: chunked
Content-Length: 0

0

```

Use a resposta apenas para comparar como cada componente lida com uma mensagem ambígua. Não existe uma variante universal de cabeçalho obfuscado: o comportamento depende dos parsers e configurações envolvidos.

**Onde está a vulnerabilidade:** validação inconsistente de cabeçalhos duplicados ou malformados na cadeia proxy–origem.

**Mitigação:** rejeitar campos de framing duplicados, inválidos ou conflitantes; nunca fazer fallback silencioso para outro método de delimitação; registrar e fechar a conexão.

## CL.0

**Como ocorre:** o front-end lê o corpo conforme Content-Length, mas o back-end trata a requisição como se não tivesse corpo (zero). Os bytes que o proxy considera corpo podem ser interpretados pela origem como início da próxima mensagem.

**Exemplo de controle:**

```http
POST /health HTTP/1.1
Host: app.example
Content-Length: 4

test
```

Essa é uma requisição normal de quatro bytes. A condição CL.0 aparece se o servidor de origem ou uma rota descarta o corpo sem consumi-lo e depois reutiliza a conexão.

**Onde está a vulnerabilidade:** rotas, frameworks ou servidores que respondem sem consumir o corpo, combinados com keep-alive.

**Mitigação:** consumir o corpo completo conforme framing ou fechar a conexão antes de reutilizá-la. Não presumir que GET, rota inexistente ou resposta antecipada significa corpo vazio.

## 0.CL

**Como ocorre:** o front-end considera que a requisição não tem corpo; o back-end espera os bytes indicados por Content-Length. A origem pode ficar aguardando dados, travar a conexão ou interpretar dados posteriores de forma inesperada.

**Exemplo conceitual:**

```text
Visão do front-end: cabeçalhos → corpo vazio → próxima requisição
Visão do back-end: cabeçalhos → aguarda N bytes de corpo
```

Para diagnosticar, compare o comportamento em uma conexão descartável e observe se a origem espera bytes que o proxy não encaminha como corpo.

**Onde está a vulnerabilidade:** componentes discordam se existe corpo ou não, ou divergem sobre o comprimento recebido.

**Mitigação:** validar que o framing é idêntico antes e depois da tradução; rejeitar mensagens incompletas e fechar a conexão em timeout.

## HTTP/2: H2.CL, H2.TE e H2.0

HTTP/2 delimita o conteúdo por DATA frames e fim do stream. As variantes aparecem principalmente quando o intermediário traduz a requisição para HTTP/1.1.

### H2.CL

**Como ocorre:** o valor Content-Length não coincide com o total de bytes dos DATA frames, ou a tradução para HTTP/1 usa um tamanho incorreto.

**Exemplo ilustrativo:**

```text
:method: POST
:path: /health
content-length: 3
DATA: test
END_STREAM
```

O DATA contém quatro bytes, mas o cabeçalho declara três. A mensagem é malformada e deve ser rejeitada; a vulnerabilidade surge se a conversão encaminha um framing diferente para a origem.

**Onde está a vulnerabilidade:** validação ausente ou incorreta durante a conversão HTTP/2 → HTTP/1.1.

**Mitigação:** conferir Content-Length contra todos os DATA frames e rejeitar a mensagem antes de encaminhá-la.

### H2.TE

**Como ocorre:** um intermediário aceita um campo proibido em HTTP/2 ou o transforma incorretamente em Transfer-Encoding: chunked em HTTP/1.1. HTTP/2 não usa chunked. O campo `TE` em HTTP/2 só pode ter o valor `trailers`; ele não é o mesmo que `Transfer-Encoding`.

**Exemplo ilustrativo de mensagem inválida:**

```text
:method: POST
:path: /health
transfer-encoding: chunked
```

O receptor HTTP/2 deve rejeitar esse campo. O problema ocorre se algum componente o aceita, remove ou serializa de modo diferente.

**Onde está a vulnerabilidade:** conversão H2→H1 que preserva ou reconstrói framing proibido de maneira inconsistente.

**Mitigação:** rejeitar campos de conexão proibidos em HTTP/2; remover corretamente cabeçalhos hop-by-hop durante conversão e validar a mensagem HTTP/1 resultante.

### H2.0

**Como ocorre:** o cliente envia corpo em DATA frames, mas um componente posterior ignora o corpo e considera a requisição sem conteúdo. Os bytes podem afetar a próxima requisição em uma conexão reutilizada.

**Exemplo de requisição HTTP/2 normal:**

```text
:method: POST
:path: /health
content-length: 4
DATA: test
END_STREAM
```

Esta mensagem é válida porque o comprimento declarado e o conteúdo coincidem. H2.0 só existe se algum componente descartar esses quatro bytes e reutilizar a conexão de forma insegura.

**Onde está a vulnerabilidade:** rota ou servidor que não consome o corpo, ou camada de downgrade que o descarta.

**Mitigação:** preservar e consumir todo o corpo durante a tradução ou encerrar a conexão; usar HTTP/2 de ponta a ponta quando possível.

## CRLF injection e request splitting

**Como ocorre:** um valor controlado pelo cliente contém CR ou LF e é inserido sem validação em um cabeçalho HTTP/1.1. Esses bytes passam a criar linhas ou cabeçalhos adicionais.

**Exemplo de payload representado para um teste local:**

```text
POST /hello HTTP/2
Host: app.example
Content-Length: 0
Foo: bar\r\nHost: app.example\r\n\r\nGET /health HTTP/1.1\r\nX-Test: x\r\n\r\n
```

A sequência escapada mostra CRLF inserido no valor de Foo. Em um proxy vulnerável, essa quebra pode virar novas linhas HTTP/1.1 e separar uma segunda requisição. O caminho `/health` é apenas um destino inofensivo para laboratório; as sequências `\r\n` representam bytes de controle, não texto que deva ser aceito como valor de cabeçalho.

Em uma cadeia HTTP/2→HTTP/1, o gateway também precisa bloquear caracteres de controle antes de serializar cabeçalhos.

**Onde está a vulnerabilidade:** construção manual de mensagens HTTP ou serialização insegura de campos, inclusive no proxy.

**Mitigação:** usar bibliotecas HTTP; rejeitar CR/LF e caracteres de controle em nomes e valores; nunca concatenar dados não confiáveis em linhas de protocolo.

## h2c smuggling

**Como ocorre:** h2c é HTTP/2 sem TLS, negociado por upgrade HTTP/1.1. Se o proxy encaminha o upgrade à origem e depois apenas faz túnel, as requisições HTTP/2 posteriores podem não passar pelas mesmas regras de inspeção e autorização.

**Exemplo de negociação — sem requisição adicional:**

```http
GET / HTTP/1.1
Host: app.example
Connection: Upgrade, HTTP2-Settings
Upgrade: h2c
HTTP2-Settings: AAMAAABkAAQAAP__
```

Um upgrade legítimo é confirmado com `101 Switching Protocols`. O uso de h2c, por si só, não é uma vulnerabilidade; o risco está no proxy que não aplica as políticas depois de estabelecer o túnel.

**Onde está a vulnerabilidade:** proxy que encaminha o upgrade sem manter autorização, inspeção ou controle do protocolo após a troca.

**Mitigação:** desabilitar h2c se não for necessário; terminar e validar o protocolo no proxy; aplicar autorização também na origem.

## WebSocket tunneling

**Como ocorre:** o cliente pede upgrade com `Upgrade: websocket`. A vulnerabilidade aparece quando o proxy presume que o upgrade ocorreu sem validar a resposta e o handshake completo. Por exemplo, uma origem pode rejeitar o upgrade com 426, mas o proxy ainda assim tratar os bytes seguintes como tráfego de túnel.

**Exemplo de resposta correta de upgrade:**

```http
HTTP/1.1 101 Switching Protocols
Upgrade: websocket
Connection: Upgrade
Sec-WebSocket-Accept: valor-calculado-pelo-servidor
```

O status 101 isolado não basta: o proxy deve validar os campos e o estado do handshake. Respostas 4xx, incluindo 426, significam que o protocolo não foi atualizado.

**Onde está a vulnerabilidade:** proxy que confia nos cabeçalhos de upgrade do cliente ou cria o túnel sem validar a resposta da origem. Uma SSRF que permita influenciar essa resposta pode agravar o cenário.

**Mitigação:** validar handshake e resposta completos; só criar o túnel após upgrade confirmado; restringir destinos de SSRF e não aceitar respostas de terceiros como estado de protocolo.

## Browser desync (CSD)

**Como ocorre:** Client-Side Desync é uma dessincronização entre navegador e servidor. Um servidor responde antes de consumir o corpo de uma requisição; o navegador mantém a conexão e a requisição seguinte pode ser interpretada junto com os bytes pendentes.

**Exemplo de requisição normal para teste autorizado:**

```javascript
fetch('http://localhost:5000/', {
  method: 'POST',
  body: 'teste',
  mode: 'cors'
});
```

O código envia um POST comum; sozinho, não demonstra vulnerabilidade. A confirmação depende de observar se a resposta foi enviada antes de o servidor consumir o corpo e se a conexão foi reutilizada incorretamente. CORS não é uma mitigação de desync; cookies e políticas do navegador dependem da origem, credenciais e atributos configurados.

**Onde está a vulnerabilidade:** servidor ou framework que mantém uma conexão reutilizável após resposta antecipada sem descartar o corpo.

**Mitigação:** ler o corpo integral ou encerrar a conexão; atualizar servidor/framework; não deixar respostas de erro reutilizarem conexões com bytes pendentes.

## Request tunneling

**Como ocorre:** request tunneling descreve o resultado em que uma requisição atravessa o proxy por um canal que ele não inspeciona completamente. Pode ocorrer com bugs de framing, upgrades h2c ou WebSocket. É uma técnica/efeito, não uma variante única de CL/TE.

**Exemplo conceitual:**

```text
Requisição permitida pelo proxy → canal em túnel → origem
O proxy precisa manter autenticação, autorização e inspeção nesse canal.
```

**Onde está a vulnerabilidade:** o proxy deixa de aplicar controles depois de um upgrade, ou aceita uma conversão de protocolo inconsistente.

**Mitigação:** manter controles no ponto que termina o túnel; validar cada stream/requisição; aplicar autorização também no back-end.

## Detecção e impactos

Pause-based testing é uma forma de detecção, não uma variante independente. Em um ambiente autorizado, o teste observa se uma conexão fica aguardando bytes ou se a resposta sofre atraso conforme o framing é interpretado. Timeouts, retries e balanceamento podem produzir sinais parecidos; confirme com registros do proxy e da origem.

Outros resultados possíveis são impactos, não variantes de framing:

| Impacto | O que acontece |
|---|---|
| Bypass de controles | A origem recebe uma rota ou requisição que o proxy não autorizou corretamente. |
| Vazamento de cabeçalhos internos | A resposta reflete metadados inseridos por um proxy ou serviço interno. |
| Response queue poisoning | Respostas ficam associadas às requisições erradas numa conexão. |
| Cache poisoning | Uma resposta é armazenada sob uma chave de cache que não corresponde ao conteúdo. |
| Browser desync | A conexão de um navegador passa a associar respostas a pedidos incorretos. |

Cache poisoning e response queue poisoning dependem de condições adicionais. Não são sinônimos de CL.TE ou TE.CL.

## Mitigação geral

1. **Use HTTP/2 de ponta a ponta**, quando possível, para evitar downgrade para HTTP/1.1.
2. **Normalize framing no front-end** e rejeite CL/TE ambíguos, duplicados, inválidos ou inconsistentes.
3. **Rejeite mensagens malformadas na origem** e feche a conexão afetada em vez de tentar recuperá-la.
4. **Consuma o corpo completo** antes de reutilizar a conexão; em erro, timeout ou resposta antecipada, descarte-a.
5. **Valide a tradução de protocolos**, incluindo comprimento, pseudo-cabeçalhos e caracteres CR/LF.
6. **Aplique autorização na origem**; não dependa apenas de regras no proxy.
7. **Valide upgrades e túneis** antes de mudar o estado da conexão; aplique as mesmas políticas após o upgrade.
8. **Atualize servidores, proxies, frameworks e bibliotecas HTTP** e teste a cadeia completa, não cada componente isoladamente.

## Glossário

| Termo | Significado |
|---|---|
| Back-end / origem | Servidor que processa a requisição depois do proxy. |
| CSD | Client-Side Desync; dessincronização entre navegador e servidor. |
| CL | `Content-Length`; número de bytes do corpo. |
| CRLF | Par de bytes `\r\n`, usado como fim de linha em HTTP/1.1. |
| Framing | Regras que determinam onde cabeçalhos, corpo e requisição terminam. |
| Front-end | Proxy, CDN, WAF ou balanceador que recebe a conexão do cliente. |
| h2c | HTTP/2 sem TLS, negociado por upgrade HTTP/1.1. |
| Keep-alive | Reutilização de uma conexão para mais de uma requisição. |
| Pipelining | Envio de múltiplas requisições HTTP/1.1 sem esperar cada resposta. |
| Request smuggling | Exploração de parsers que discordam sobre os limites de uma requisição. |
| Request tunneling | Encaminhamento de tráfego por um túnel que o proxy não inspeciona integralmente. |
| TE | `Transfer-Encoding`; codificação de transferência em HTTP/1.1, como chunked. |
| Upgrade | Negociação de troca de protocolo, por exemplo HTTP/1.1 para WebSocket. |
| DATA frame | Frame HTTP/2 que transporta bytes do corpo de uma mensagem. |
| Stream | Fluxo independente de requisição/resposta dentro de uma conexão HTTP/2. |
