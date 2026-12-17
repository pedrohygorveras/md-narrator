# 🔊 Leitor de Markdown em Voz Alta

Lê em voz alta, em português, o arquivo markdown aberto no VS Code.

- A voz é gerada no seu computador pelo [Piper](https://github.com/rhasspy/piper): depois do primeiro uso, funciona **sem internet**.
- Três vozes em português: **Cadu**, **Faber** e **Jeff**.
- Funciona no modo **source** (texto) e no modo **preview** (renderizado).
- Só para **Windows**.

![Botões Ler e Voz na barra inferior](assets/status-bar-idle.png)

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

## Instalação

1. No VS Code, abra **Extensões** (`Ctrl+Shift+X`), busque **Leitor de Markdown** e clique em **Install**.
2. Abra um arquivo `.md` e clique em **Ler**.

No primeiro uso, a extensão baixa o motor de voz (cerca de 22 MB) e a voz escolhida (cerca de 63 MB). Uma notificação mostra o progresso. Depois disso, tudo funciona sem internet.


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

---

## Como funciona

1. A extensão tira a sintaxe do markdown e divide o texto em trechos curtos.
2. O Piper gera um áudio para cada trecho.
3. O PowerShell toca os áudios na ordem; o próximo trecho é gerado enquanto o atual toca, por isso não há pausa entre as frases.
4. Ao parar ou trocar de aba, tudo é encerrado e os áudios temporários são apagados.

---

## Desenvolvimento

Código em [github.com/pedrohygorveras/md-narrator](https://github.com/pedrohygorveras/md-narrator).

```
md-narrator/
├── extension.js           botões, comandos e detecção da aba (source ou preview)
├── src/
│   ├── markdown-text.js   transforma o markdown em frases faladas
│   ├── narrator.js        controla o Piper e o tocador
│   ├── voices.js          encontra as vozes nas pastas
│   └── downloader.js      baixa o motor e as vozes no primeiro uso
├── scripts/
│   └── download-voices.ps1  baixa motor e vozes para a pasta do projeto (uso local)
└── assets/                imagens deste readme
```

Para gerar e instalar uma versão local, rode no PowerShell:

```powershell
cd C:\caminho\para\md-narrator
npx --yes @vscode/vsce package --skip-license
code --install-extension md-narrator-0.1.1.vsix --force
```

Depois, aperte `Ctrl+Shift+P` e rode **Developer: Reload Window**.

O `piper.exe` para Windows é de 2023 e recusa as vozes publicadas depois (erro "is not a single codepoint"). A extensão corrige isso sozinha: gera uma cópia da configuração da voz sem os fonemas novos, sem alterar o arquivo original.

---

## Créditos

Motor de voz [Piper](https://github.com/rhasspy/piper), licença MIT. Cada voz tem sua própria licença, descrita no arquivo `MODEL_CARD` da pasta dela em [piper-voices](https://huggingface.co/rhasspy/piper-voices).
