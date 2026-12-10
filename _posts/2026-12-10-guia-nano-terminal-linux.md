---
layout: post
title: "Guia: Nano e terminal Linux"
description: "Atalhos práticos do GNU Nano e Bash, edição de arquivos, busca e substituição, histórico, controle de processos e clipboard no WSL."
date: 2026-12-10
categories: [tutorial]
tags: [linux, terminal, bash, nano, readline, wsl, sed, grep, productivity]
---

# Guia: Nano e terminal Linux

Durante os estudos de Linux e os laboratórios do TryHackMe, é comum precisar editar um script, trocar um IP em várias linhas ou corrigir um comando grande sem digitar tudo novamente. Reuni aqui os atalhos e comandos que considero mais úteis para consultar nessas situações.

Os exemplos consideram GNU Nano com atalhos tradicionais, Bash com Readline no modo Emacs (padrão) e ferramentas GNU, como as disponíveis no Ubuntu e no WSL.

## Índice

1. [Nano: abrir, salvar e sair](#nano)
2. [Selecionar, copiar e apagar tudo](#selecao)
3. [Buscar e substituir texto](#substituir)
4. [Atalhos do Nano](#atalhos-nano)
5. [Bash: edição de comandos](#bash)
6. [Histórico de comandos](#historico)
7. [Controle de processos](#processos)
8. [Editar arquivos sem abrir um editor](#arquivos)
9. [Clipboard e WSL](#clipboard)
10. [Referências](#referencias)

<a id="nano"></a>

## 1. Nano: abrir, salvar e sair

~~~bash
nano arquivo.txt
nano -l script.sh
nano +42 script.sh
nano --version
~~~

- `-l` mostra a numeração das linhas.
- `+42` abre o arquivo na linha 42.
- `--version` informa qual versão do editor está instalada.

| Atalho | Função |
|---|---|
| `Ctrl + O` | Gravar o conteúdo; confirme o nome com Enter |
| `Ctrl + S` | Salvar diretamente (nas versões que oferecem esse atalho) |
| `Ctrl + X` | Fechar o editor; se houver alterações, pergunta se deseja salvá-las |
| `Ctrl + G` | Consultar a ajuda |

No rodapé, `^` significa Ctrl e `M-` significa Meta, normalmente Alt. Se o terminal não enviar uma combinação com Alt, tente pressionar Esc, soltar e pressionar a outra tecla.

<a id="selecao"></a>

## 2. Selecionar, copiar e apagar tudo

Para selecionar todo o conteúdo de um arquivo:

~~~text
Alt + \
Alt + A
Alt + /
~~~

A primeira combinação posiciona o cursor no início do arquivo, a segunda ativa a marca de seleção e a terceira leva o cursor ao final.

Depois de selecionar:

| Atalho | Resultado |
|---|---|
| `Alt + 6` | Copiar sem apagar |
| `Ctrl + K` | Recortar e guardar no buffer interno |
| `Ctrl + U` | Colar o conteúdo do buffer |

### Quero copiar e apagar o arquivo inteiro

Use `Alt + \`, `Alt + A`, `Alt + /` e `Ctrl + K`. Não é necessário copiar antes: recortar já guarda o texto no buffer.

Outra forma, ainda mais curta, é ir ao início com `Alt + \` e usar `Alt + T`, que recorta do cursor até o final do arquivo.

Para substituir todo o conteúdo por um texto externo, recorte o texto antigo, cole o novo com o atalho do terminal e salve com `Ctrl + O`.

> **Nota:** copiar ou recortar encerra a seleção automaticamente. O buffer do Nano não é o clipboard do sistema operacional e pode ser sobrescrito por outro recorte. Para desfazer uma edição, use `Alt + U`. O arquivo em disco só muda quando é salvo.

<a id="substituir"></a>

## 3. Buscar e substituir texto

### Encontrar uma palavra

Pressione `Ctrl + W`, digite o texto e confirme com Enter. No Nano 8 e posteriores, `Ctrl + F` também inicia uma busca para frente.

### Substituir todas as ocorrências de um IP

Imagine um arquivo com várias referências a `192.0.2.10` que precisam mudar para `192.0.2.20`.

1. Vá ao início do arquivo e desative uma eventual seleção.
2. Pressione `Ctrl + \` ou `Alt + R`.
3. Digite `192.0.2.10` e confirme.
4. Digite `192.0.2.20` e confirme.
5. Escolha `A` (All) para substituir todas as ocorrências.

| Opção | Ação |
|---|---|
| `Y` | Substituir a ocorrência atual |
| `N` | Pular a ocorrência atual |
| `A` | Substituir todas as ocorrências restantes |
| `Ctrl + C` | Cancelar a operação |

As letras podem variar conforme o idioma da interface; observe o rodapé. A busca normalmente começa como texto literal e sem distinção entre maiúsculas e minúsculas. Para usar expressões regulares ou alternar a distinção de caixa, consulte as opções exibidas no prompt de busca.

Se houver texto marcado, a substituição pode ficar restrita àquela seleção. Isso é útil para alterar apenas uma função de um script.

<a id="atalhos-nano"></a>

## 4. Atalhos do Nano

| Atalho | Função |
|---|---|
| `Ctrl + A` / `Ctrl + E` | Início / fim da linha |
| `Alt + \` / `Alt + /` | Início / fim do arquivo |
| `Alt + G` | Ir para uma linha específica |
| `Ctrl + Y` / `Ctrl + V` | Página anterior / seguinte |
| `Ctrl + W` | Buscar texto |
| `Alt + W` | Próxima ocorrência (Nano 7 e anteriores) |
| `Alt + F` / `Alt + B` | Próxima / anterior (Nano 8+, atalhos tradicionais) |
| `Alt + R` | Buscar e substituir |
| `Alt + A` | Ativar ou desativar a seleção |
| `Alt + 6` | Copiar linha ou seleção |
| `Ctrl + K` | Recortar linha ou seleção |
| `Ctrl + U` | Colar do buffer |
| `Alt + T` | Recortar até o final do arquivo |
| `Alt + U` / `Alt + E` | Desfazer / refazer |
| `Alt + N` | Mostrar ou ocultar números de linha |
| `Ctrl + C` | Informar posição do cursor no editor |
| `Ctrl + G` | Ajuda |

> **Atenção às versões:** desde o Nano 8, existe o modo de atalhos modernos (`--modernbindings`). Nele, por exemplo, Ctrl+C copia, Ctrl+X recorta e Ctrl+Q sai. Os atalhos deste guia são os tradicionais; confira `nano --version` e a ajuda do editor se algum deles tiver outro comportamento.

<a id="bash"></a>

## 5. Bash: edição de comandos

No prompt do Bash, quem normalmente interpreta os atalhos de edição é a biblioteca GNU Readline, não o Nano.

| Atalho | Função |
|---|---|
| `Ctrl + A` | Início da linha de comando |
| `Ctrl + E` | Final da linha |
| `Ctrl + U` | Recortar do cursor até o início |
| `Ctrl + K` | Recortar do cursor até o final |
| `Ctrl + W` | Recortar a palavra anterior (delimitada por espaços) |
| `Ctrl + Y` | Recuperar texto recortado |
| `Alt + B` / `Alt + F` | Retroceder / avançar uma palavra |
| `Alt + D` | Recortar até o final da palavra |
| `Ctrl + _` | Desfazer edição da linha |
| `Tab` | Autocompletar |
| `Tab` duas vezes | Listar possíveis complementos |
| `Ctrl + L` | Limpar a área visível do terminal |

### Apagar um comando inteiro sem executá-lo

~~~text
Ctrl + A
Ctrl + K
~~~

O cursor vai para o início e o restante é recortado. Se mudar de ideia, `Ctrl + Y` recupera o texto.

### Corrigir um comando grande

Use `Ctrl + A` para ir ao início ou `Alt + B` para voltar por palavras. Corrija apenas o trecho necessário e pressione Enter. Não é preciso levar o cursor ao final para executar.

<a id="historico"></a>

## 6. Histórico de comandos

| Atalho ou comando | Função |
|---|---|
| `Seta para cima / baixo` | Comandos anteriores / seguintes |
| `Ctrl + R` | Busca reversa interativa no histórico |
| `Ctrl + G` | Cancelar a busca interativa |
| `history` | Listar histórico |
| `!!` | Expandir o último comando |
| `!$` | Expandir a última palavra do comando anterior |
| `!123` | Expandir o evento de número 123 |

~~~bash
history | grep 'nano'
history | grep 'curl'
!!:p
!123:p
~~~

O modificador `:p` imprime a expansão sem executar o comando. É uma forma de conferir o que será recuperado antes de rodar comandos antigos.

> **Dica:** na busca com Ctrl+R, digite parte do comando e pressione Ctrl+R novamente para encontrar resultados mais antigos. Use uma seta para editar o resultado antes de executar. Evite colocar senhas e tokens em argumentos de comandos, pois eles podem ficar registrados no histórico.

<a id="processos"></a>

## 7. Controle de processos

| Atalho | Função |
|---|---|
| `Ctrl + C` | Solicitar interrupção do processo em primeiro plano (SIGINT) |
| `Ctrl + Z` | Suspender o processo em primeiro plano (SIGTSTP) |
| `Ctrl + D` | EOF quando a entrada está vazia; pode encerrar o shell |
| `Ctrl + S` | Pausar a saída, se o controle de fluxo XON/XOFF estiver habilitado |
| `Ctrl + Q` | Retomar a saída pausada |

~~~bash
sleep 300
~~~

Pressione Ctrl+Z durante a execução e depois:

~~~bash
jobs
bg %1
fg %1
~~~

`jobs` lista as tarefas gerenciadas pelo shell; `bg` retoma uma tarefa em segundo plano e `fg` traz a tarefa de volta ao primeiro plano. `%1` representa a tarefa número 1; use o número que aparecer em `jobs`.

Se a tela aparentemente travar após Ctrl+S, tente Ctrl+Q. Isso não significa necessariamente que o processo parou.

<a id="arquivos"></a>

## 8. Editar arquivos sem abrir um editor

### Procurar texto e ler arquivos grandes

~~~bash
grep -nF -- '192.0.2.10' arquivo.txt
less -N arquivo.txt
head -n 20 arquivo.txt
tail -n 20 arquivo.txt
~~~

- `grep -nF` busca texto literal e mostra o número da linha; `--` encerra as opções.
- `less -N` permite navegar no arquivo exibindo números de linha. Use `/texto` para pesquisar, `n` para repetir a busca e `q` para sair.
- `head -n 20` e `tail -n 20` mostram as primeiras e últimas 20 linhas.

### Substituir texto com sed

Primeiro visualize a alteração, sem modificar o arquivo:

~~~bash
sed 's/192\.0\.2\.10/192.0.2.20/g' arquivo.txt
~~~

Depois, aplique com backup:

~~~bash
sed -i.bak 's/192\.0\.2\.10/192.0.2.20/g' arquivo.txt
diff -u arquivo.txt.bak arquivo.txt
~~~

| Parâmetro | Finalidade |
|---|---|
| `s/antigo/novo/` | Operação de substituição |
| `g` | Substituir todas as correspondências em cada linha |
| `\.` | Tratar o ponto do padrão como caractere literal |
| `-i.bak` | Alterar o arquivo e guardar o original com extensão .bak |

O `sed` interpreta expressões regulares no padrão, diferente de uma busca literal. As aspas simples preservam os caracteres do comando contra expansões do shell.

### Copiar, esvaziar ou reescrever um arquivo

~~~bash
cp -i -- arquivo.txt backup.txt
truncate -s 0 -- arquivo.txt
~~~

`cp -i` pede confirmação antes de sobrescrever o destino. `truncate -s 0` reduz o tamanho do arquivo para zero, sem remover o arquivo em si.

Para inserir várias linhas sem abrir o Nano, use um here-document:

~~~bash
cat > exemplo.txt <<'EOF'
linha 1
linha 2
linha 3
EOF
~~~

`>` sobrescreve o conteúdo existente; `>>` acrescenta ao final. O delimitador `'EOF'` entre aspas impede que o Bash expanda variáveis e substituições de comandos dentro do texto.

> **Cuidado:** truncar um arquivo ou usar `>` pode causar perda de dados. Faça uma cópia antes e confira o caminho.

<a id="clipboard"></a>

## 9. Clipboard e WSL

Existem três mecanismos diferentes de copiar e colar: o buffer do Nano, o histórico de recortes do Readline e a área de transferência do sistema.

| Ambiente | Copiar | Colar |
|---|---|---|
| Nano | Alt + 6 | Ctrl + U |
| Bash / Readline | Atalhos de recorte | Ctrl + Y |
| Terminal gráfico | Ctrl + Shift + C (com seleção) | Ctrl + Shift + V |

Os atalhos do terminal gráfico podem ser personalizados. No Windows Terminal, por exemplo, eles podem ser conferidos nas configurações de ações.

### Copiar um arquivo inteiro para o Windows

No WSL, com a interoperabilidade do Windows habilitada:

~~~bash
clip.exe < arquivo.txt
~~~

O comando envia o conteúdo completo ao clipboard do Windows, sem precisar selecionar linhas no Nano. É especialmente útil para textos grandes. Ele lê a versão salva em disco, não alterações ainda abertas no editor.

### Salvar o conteúdo do clipboard em um arquivo no WSL

~~~bash
powershell.exe -NoProfile -Command 'Get-Clipboard -Raw' > clipboard.txt
~~~

`-NoProfile` evita carregar o perfil do PowerShell e `-Raw` retorna o conteúdo como texto. A saída pode ter diferenças de codificação e de finais de linha em relação ao original, portanto isso não é um método de cópia binária.

<a id="referencias"></a>

## 10. Referências

- [GNU Nano — documentação e atalhos](https://nano-editor.org/docs.php)
- [GNU Nano — manual da versão 8](https://nano-editor.org/dist/v8/nano.html)
- [GNU Bash — Readline e edição de comandos](https://www.gnu.org/software/bash/manual/html_node/Command-Line-Editing.html)
- [GNU sed — manual](https://www.gnu.org/software/sed/manual/sed.html)
- [Microsoft — atalhos e ações do Windows Terminal](https://learn.microsoft.com/en-us/windows/terminal/customize-settings/actions)
- [Nmap, Telnet e Hydra — guia prático de redes e pentest](/notes/guia-nmap-telnet-hydra/)
