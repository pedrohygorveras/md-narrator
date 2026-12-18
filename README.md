# Leitor de Markdown em Voz Alta

Extensão do VS Code que lê em voz alta o markdown aberto, em português. A voz é gerada no seu computador, pelo [Piper](https://github.com/rhasspy/piper) ou pelo [Kokoro](https://huggingface.co/hexgrad/Kokoro-82M), então o texto não vai para nenhum servidor. Funciona no Windows.

![Botão Ler e engrenagem na barra inferior](assets/status-bar-idle.png)

## Instalação

Procure **Leitor de Markdown em Voz Alta** na aba de extensões do VS Code (`Ctrl+Shift+X`) e clique em Install. Também dá pelo terminal:

```powershell
code --install-extension pedrohygorveras.md-narrator
```

Na primeira leitura a extensão baixa o que a voz escolhida precisa: uns 85 MB para as vozes do Piper (Cadu, Faber e Jeff) ou uns 380 MB para as do Kokoro (Dora e Santa, que soam mais naturais). Depois disso funciona sem internet.

## Uso

Com um `.md` aberto, aparecem dois botões no canto direito da barra de baixo: **Ler** e a engrenagem.

![Botão Ler e engrenagem](assets/status-bar-idle.png)

**Ler** começa a leitura do arquivo todo. Funciona tanto no editor quanto no preview. Se tiver texto selecionado no editor, o botão vira **Ler seleção** e lê só o trecho marcado (no preview não dá, porque o VS Code não informa o que foi selecionado lá).

Durante a leitura o botão vira pausa. O número ao lado é o progresso: o texto é dividido em trechos (cada parágrafo, título ou item de lista é um trecho), e `3/64` quer dizer que ele está no terceiro de 64.

![Leitura em andamento](assets/status-bar-reading.png)

Clicando, a leitura pausa e o botão vira play. Clicando de novo, ela continua do começo do trecho em que parou.

![Leitura pausada](assets/status-bar-paused.png)

A engrenagem abre as opções: parar a leitura, trocar a voz, mudar a velocidade e abrir a pasta de vozes. Trocar de aba também para a leitura.

![Opções](assets/options-menu.png)

Cadu, Faber e Jeff são do Piper; Dora e Santa são do Kokoro, mais naturais e um pouco mais lentas para começar.

![Lista de vozes](assets/voice-picker.png)

A velocidade vai de 1.0x a 3.0x.

![Lista de velocidades](assets/speed-picker.png)

Trocar a voz ou a velocidade no meio da leitura vale na hora, a partir do trecho atual.

Tabelas e blocos de código não são lidos; a voz só avisa que foram pulados. Links, negrito, títulos e afins são lidos como texto normal.

## Outras vozes

Ouça as opções em [piper-samples](https://rhasspy.github.io/piper-samples/), pegue o caminho da voz em [piper-voices](https://huggingface.co/rhasspy/piper-voices/tree/main) (por exemplo `pt/pt_BR/faber/medium`) e adicione na configuração `mdNarrator.voiceCatalog`. Ela aparece na lista e é baixada na primeira vez que você usar.

Se preferir, copie os arquivos `.onnx` e `.onnx.json` da voz para a pasta que abre com o comando **Leitor de Markdown: Abrir pasta de vozes**.

## Configurações

- `mdNarrator.speed`: velocidade da fala, de 0.5 a 3 (padrão 1).
- `mdNarrator.voiceCatalog`: vozes do Piper que aparecem para baixar.
- `mdNarrator.extraVoicesFolder`: outra pasta onde procurar vozes.
- `mdNarrator.stopOnWindowBlur`: para a leitura quando o VS Code perde o foco.

## Problemas

Se os botões não aparecerem, abra um arquivo `.md` e rode **Developer: Reload Window**. Se o download falhar, é só clicar em **Ler** de novo: ele baixa só o que faltou.
