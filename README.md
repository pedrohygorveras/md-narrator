# 🔊 Leitor de Markdown em Voz Alta

Lê em voz alta, em português, o arquivo markdown aberto no VS Code.

- A voz é gerada no seu computador pelo [Piper](https://github.com/rhasspy/piper): depois do primeiro uso, funciona **sem internet**.
- Três vozes em português: **Cadu**, **Faber** e **Jeff**.
- Funciona no modo **source** (texto) e no modo **preview** (renderizado).
- Só para **Windows**.

![Botões Ler e Voz na barra inferior](assets/status-bar-idle.png)

---

## Instalação

**Pela loja do VS Code (recomendado)**

1. No VS Code, abra **Extensões** (`Ctrl+Shift+X`).
2. Busque **Leitor de Markdown em Voz Alta**.
3. Clique em **Install**.

Ou abra a página da extensão no [Marketplace](https://marketplace.visualstudio.com/items?itemName=pedrohygorveras.md-narrator) e clique em **Install**.

**Pelo terminal**

```powershell
code --install-extension pedrohygorveras.md-narrator
```

**Primeiro uso**

Na primeira vez que você clicar em **Ler**, a extensão baixa o motor de voz (cerca de 22 MB) e a voz escolhida (cerca de 63 MB). Uma notificação mostra o progresso. Depois disso, tudo funciona sem internet.

---

## Como usar

### 1. Ler

Abra um arquivo `.md` e clique em **Ler**, na barra inferior, à direita.

- Sem nada selecionado, ele lê o arquivo inteiro.
- Com um trecho selecionado no modo source, ele lê só esse trecho.

### 2. Parar

Durante a leitura, o botão vira **Parar** e mostra em que trecho a leitura está. Clique para parar.

![Botão Parar durante a leitura](assets/status-bar-reading.png)

A leitura também para sozinha quando você **troca de aba**.

### 3. Trocar a voz

Clique no botão com o nome da voz (ex.: **Faber**) e escolha outra na lista.

![Lista de vozes](assets/voice-picker.png)

### O que ele lê e o que pula

| No markdown | Na leitura |
|---|---|
| Títulos, listas, negrito, `código entre crases` | Lidos como texto normal, sem os símbolos |
| Links `[texto](url)` | Só o texto |
| Tabelas | "Tabela omitida." |
| Blocos de código | "Bloco de código omitido." |
| Emojis e `---` | Ignorados |

---

## Adicionar vozes novas

1. Ouça as vozes em [piper-samples](https://rhasspy.github.io/piper-samples/) e escolha uma.
2. Ache o caminho dela em [piper-voices](https://huggingface.co/rhasspy/piper-voices/tree/main), por exemplo `pt/pt_BR/faber/medium`.
3. Aperte `Ctrl+,`, procure **Leitor de Markdown: Voice Catalog** e acrescente esse caminho à lista.
4. Clique no botão da voz: a nova aparece na lista e é baixada na primeira leitura.

Também dá para copiar os dois arquivos da voz (`.onnx` e `.onnx.json`) direto para a pasta de vozes, que abre pelo comando **Leitor de Markdown: Abrir pasta de vozes**.

---

## Configurações

Aperte `Ctrl+,` e procure por **Leitor de Markdown**.

| Configuração | Padrão | Para que serve |
|---|---|---|
| `mdNarrator.voice` | `pt_BR-faber-medium` | Voz usada. O botão da voz muda esse valor. |
| `mdNarrator.speed` | `1` | Velocidade da fala, de `0.5` (devagar) a `2` (rápido). |
| `mdNarrator.voiceCatalog` | Cadu, Faber e Jeff | Vozes do Piper que aparecem para baixar no seletor. |
| `mdNarrator.extraVoicesFolder` | vazio | Pasta extra com vozes suas. |
| `mdNarrator.stopOnWindowBlur` | `false` | Parar também quando você sai do VS Code (Alt+Tab). |

---

## Problemas comuns

| O que acontece | O que fazer |
|---|---|
| Os botões não aparecem | Abra uma aba `.md` e rode **Developer: Reload Window**. |
| Erro no download | Confira a internet e clique em **Ler** de novo; o download recomeça do arquivo que faltou. |
| A voz demora a começar | O primeiro trecho leva cerca de 1 segundo para ser gerado. |
| A leitura recomeça do início | Ainda não existe "pausar"; parar e ler de novo começa do topo. |

---

## Privacidade

O texto lido nunca sai do seu computador: a voz é gerada localmente pelo Piper. A internet só é usada no primeiro uso, para baixar o motor de voz do [GitHub do Piper](https://github.com/rhasspy/piper/releases) e as vozes do [Hugging Face](https://huggingface.co/rhasspy/piper-voices).

