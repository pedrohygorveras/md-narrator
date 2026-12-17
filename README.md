# 🔊 MD Narrator

Lê em voz alta, em português, o arquivo markdown aberto no VS Code.

- Funciona **sem internet**: a voz é gerada no seu computador pelo [Piper](https://github.com/rhasspy/piper).
- Já vem com três vozes em português: **Cadu**, **Faber** e **Jeff**.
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

> As imagens são ilustrações dos botões; as cores seguem o tema escuro padrão do VS Code.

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

### Neste computador

Já está instalada. Se os botões não aparecerem, aperte `Ctrl+Shift+P` e rode **Developer: Reload Window**.

### Em outro computador

**Opção A: com o arquivo `.vsix` (mais fácil)**

1. Copie o arquivo `md-narrator-0.1.0.vsix` (cerca de 190 MB, já com as vozes).
2. No VS Code, abra **Extensões** (`Ctrl+Shift+X`), clique em **⋯** no topo e escolha **Install from VSIX...**.
3. Selecione o arquivo e rode **Developer: Reload Window**.

**Opção B: a partir do código**

Copie a pasta `md-narrator` e rode no PowerShell. O primeiro comando baixa o Piper e as vozes (só se ainda não estiverem na pasta); o segundo gera o `.vsix`; o terceiro instala:

```powershell
cd C:\caminho\para\md-narrator
powershell -ExecutionPolicy Bypass -File scripts\download-voices.ps1
npx --yes @vscode/vsce package --allow-missing-repository --skip-license --no-rewrite-relative-links
code --install-extension md-narrator-0.1.0.vsix --force
```

Depois, rode **Developer: Reload Window**.

---

## Adicionar vozes novas

1. Ouça as vozes em [piper-samples](https://rhasspy.github.io/piper-samples/) e escolha uma.
2. Baixe os **dois arquivos** dela em [piper-voices](https://huggingface.co/rhasspy/piper-voices/tree/main), por exemplo `pt_BR-faber-medium.onnx` e `pt_BR-faber-medium.onnx.json` (pasta `pt/pt_BR/faber/medium`).
3. Coloque os dois na pasta de vozes. Para abrir essa pasta, aperte `Ctrl+Shift+P` e rode **MD Narrator: Abrir pasta de vozes**.
4. Clique no botão da voz: a nova já aparece na lista, sem reinstalar nada.

> 💡 A pasta de vozes da extensão é substituída quando você reinstala. Para manter suas vozes, guarde-as em outra pasta e informe o caminho na configuração `mdNarrator.extraVoicesFolder`.

---

## Configurações

Aperte `Ctrl+,` e procure por **MD Narrator**.

| Configuração | Padrão | Para que serve |
|---|---|---|
| `mdNarrator.voice` | `pt_BR-faber-medium` | Voz usada. O botão da voz muda esse valor. |
| `mdNarrator.speed` | `1` | Velocidade da fala, de `0.5` (devagar) a `2` (rápido). |
| `mdNarrator.extraVoicesFolder` | vazio | Pasta extra com vozes suas. |
| `mdNarrator.stopOnWindowBlur` | `false` | Parar também quando você sai do VS Code (Alt+Tab). |

---

## Problemas comuns

| O que acontece | O que fazer |
|---|---|
| Os botões não aparecem | Abra uma aba `.md` e rode **Developer: Reload Window**. |
| "Nenhuma voz encontrada" | A pasta `voices` está vazia. Rode o `scripts\download-voices.ps1` (Opção B da instalação). |
| A voz demora a começar | O primeiro trecho leva cerca de 1 segundo para ser gerado. |
| A leitura recomeça do início | Ainda não existe "pausar"; parar e ler de novo começa do topo. |

---

## Para quem for mexer no código

```mermaid
flowchart LR
  A[Aba markdown ativa] --> B[Limpa o markdown<br/>e divide em trechos]
  B --> C[Piper gera<br/>um áudio por trecho]
  C --> D[PowerShell toca<br/>os áudios na ordem]
  E[Botão Parar<br/>ou troca de aba] -.-> F[Encerra tudo<br/>e apaga os áudios]
```

```
md-narrator/
├── extension.js           botões, comandos e detecção da aba (source ou preview)
├── src/
│   ├── markdown-text.js   transforma o markdown em frases faladas
│   ├── narrator.js        controla o Piper e o tocador
│   └── voices.js          encontra as vozes nas pastas
├── bin/piper/             motor de voz (baixado pelo script)
├── voices/                vozes .onnx + .onnx.json (baixadas pelo script)
├── scripts/
│   └── download-voices.ps1
└── assets/                imagens deste readme
```

O próximo trecho é gerado enquanto o atual toca, por isso não há pausa entre as frases.

O `piper.exe` para Windows é de 2023 e recusa as vozes publicadas depois (erro "is not a single codepoint"). A extensão corrige isso sozinha: gera uma cópia da configuração da voz sem os fonemas novos, sem alterar o arquivo original.
