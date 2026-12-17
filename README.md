# Leitor de Markdown em Voz Alta

Extensão do VS Code que lê em voz alta o markdown aberto, em português. A voz é gerada no seu computador pelo [Piper](https://github.com/rhasspy/piper), então o texto não vai para nenhum servidor. Funciona no Windows.

![Botões Ler e Voz na barra inferior](assets/status-bar-idle.png)

## Instalação

Procure **Leitor de Markdown em Voz Alta** na aba de extensões do VS Code (`Ctrl+Shift+X`) e clique em Install. Também dá pelo terminal:

```powershell
code --install-extension pedrohygorveras.md-narrator
```

Na primeira leitura a extensão baixa o Piper (uns 22 MB) e a voz escolhida (uns 63 MB). Depois disso funciona sem internet.

## Uso

Com um `.md` aberto, clique em **Ler** na barra de baixo. Se tiver texto selecionado, ele lê só a seleção; senão, lê o arquivo todo. Funciona tanto no editor quanto no preview.

Durante a leitura o botão vira **Parar** e mostra em que trecho está. Trocar de aba também para a leitura.

![Botão Parar durante a leitura](assets/status-bar-reading.png)

O botão ao lado mostra a voz atual. Clique nele para trocar entre Cadu, Faber e Jeff.

![Lista de vozes](assets/voice-picker.png)

Tabelas e blocos de código não são lidos; a voz só avisa que foram pulados. Links, negrito, títulos e afins são lidos como texto normal.

## Outras vozes

Ouça as opções em [piper-samples](https://rhasspy.github.io/piper-samples/), pegue o caminho da voz em [piper-voices](https://huggingface.co/rhasspy/piper-voices/tree/main) (por exemplo `pt/pt_BR/faber/medium`) e adicione na configuração `mdNarrator.voiceCatalog`. Ela aparece na lista e é baixada na primeira vez que você usar.

Se preferir, copie os arquivos `.onnx` e `.onnx.json` da voz para a pasta que abre com o comando **Leitor de Markdown: Abrir pasta de vozes**.

## Configurações

- `mdNarrator.speed`: velocidade da fala, de 0.5 a 2 (padrão 1).
- `mdNarrator.voiceCatalog`: vozes do Piper que aparecem para baixar.
- `mdNarrator.extraVoicesFolder`: outra pasta onde procurar vozes.
- `mdNarrator.stopOnWindowBlur`: para a leitura quando o VS Code perde o foco.

## Problemas

Se os botões não aparecerem, abra um arquivo `.md` e rode **Developer: Reload Window**. Se o download falhar, é só clicar em **Ler** de novo: ele baixa só o que faltou.
