'use strict';

const path = require('path');
const vscode = require('vscode');
const { Narrator } = require('./src/narrator');
const { markdownToChunks } = require('./src/markdown-text');
const { findVoices, compatibleConfigPath } = require('./src/voices');

const CONFIG_SECTION = 'mdNarrator';
const MARKDOWN_FILE = /\.(md|markdown)$/i;

/** @param {vscode.ExtensionContext} context */
function activate(context) {
  const piperPath = path.join(context.extensionPath, 'bin', 'piper', 'piper.exe');
  const builtInVoicesFolder = path.join(context.extensionPath, 'voices');

  // Aba que estava ativa quando a leitura começou; trocar de aba para a leitura
  let readingTabKey = null;

  const readButton = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 1000);
  readButton.command = 'mdNarrator.toggle';
  const voiceButton = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 999);
  voiceButton.command = 'mdNarrator.chooseVoice';

  const narrator = new Narrator({
    piperPath,
    onEvent: (event) => {
      if (event.type === 'progress') {
        readButton.text = `$(debug-stop) Parar ${event.current}/${event.total}`;
      } else if (event.type === 'end') {
        finishReading();
      } else if (event.type === 'error') {
        finishReading();
        vscode.window.showErrorMessage(`MD Narrator: ${event.message}`);
      }
    },
  });

  const settings = () => vscode.workspace.getConfiguration(CONFIG_SECTION);
  const voiceFolders = () => [builtInVoicesFolder, settings().get('extraVoicesFolder')];
  const currentVoice = () => {
    const voices = findVoices(voiceFolders());
    return voices.find((voice) => voice.id === settings().get('voice')) || voices[0];
  };

  // Volta os botões ao estado parado
  const finishReading = () => {
    readingTabKey = null;
    refreshButtons();
  };

  const refreshButtons = () => {
    const voice = currentVoice();
    const markdownOpen = Boolean(activeMarkdownTab());
    if (!narrator.isSpeaking) {
      readButton.text = '$(unmute) Ler';
      readButton.tooltip = 'Ler em voz alta o markdown aberto (ou só o texto selecionado)';
    } else {
      readButton.tooltip = 'Parar a leitura';
    }
    voiceButton.text = `$(person) ${voice ? voice.label : 'Sem voz'}`;
    voiceButton.tooltip = 'Trocar a voz da leitura';

    if (markdownOpen || narrator.isSpeaking) {
      readButton.show();
      voiceButton.show();
    } else {
      readButton.hide();
      voiceButton.hide();
    }
  };

  const stopReading = () => {
    narrator.stop();
    finishReading();
  };

  const startReading = async () => {
    const tab = activeMarkdownTab();
    if (!tab) {
      vscode.window.showInformationMessage('MD Narrator: abra um arquivo markdown para ler.');
      return;
    }
    const voice = currentVoice();
    if (!voice) {
      vscode.window.showErrorMessage('MD Narrator: nenhuma voz encontrada na pasta voices. Veja o readme da extensão.');
      return;
    }

    const text = await textToRead(tab);
    const chunks = markdownToChunks(text);
    if (chunks.length === 0) {
      vscode.window.showInformationMessage('MD Narrator: não há texto para ler.');
      return;
    }

    readingTabKey = tabKey(tab.tab);
    narrator.speak(chunks, {
      modelPath: voice.modelPath,
      configPath: compatibleConfigPath(voice, context.globalStorageUri.fsPath),
      speed: settings().get('speed'),
    });
    refreshButtons();
  };

  // Sair da aba que está sendo lida para a leitura
  const stopIfTabChanged = () => {
    if (narrator.isSpeaking && readingTabKey) {
      const active = vscode.window.tabGroups.activeTabGroup.activeTab;
      if (!active || tabKey(active) !== readingTabKey) stopReading();
    }
    refreshButtons();
  };

  context.subscriptions.push(
    readButton,
    voiceButton,
    { dispose: () => narrator.stop() },
    vscode.commands.registerCommand('mdNarrator.toggle', () => (narrator.isSpeaking ? stopReading() : startReading())),
    vscode.commands.registerCommand('mdNarrator.chooseVoice', async () => {
      const voices = findVoices(voiceFolders());
      if (voices.length === 0) {
        vscode.window.showErrorMessage('MD Narrator: nenhuma voz encontrada na pasta voices.');
        return;
      }
      const selectedId = currentVoice()?.id;
      const picked = await vscode.window.showQuickPick(
        voices.map((voice) => ({
          label: voice.label,
          description: voice.id === selectedId ? '(atual)' : '',
          detail: voice.detail,
          voice,
        })),
        { title: 'Escolha a voz da leitura', placeHolder: 'Vozes encontradas na pasta voices' }
      );
      if (!picked) return;
      await settings().update('voice', picked.voice.id, vscode.ConfigurationTarget.Global);
      refreshButtons();
    }),
    vscode.commands.registerCommand('mdNarrator.openVoicesFolder', () =>
      vscode.env.openExternal(vscode.Uri.file(builtInVoicesFolder))
    ),
    vscode.window.tabGroups.onDidChangeTabs(stopIfTabChanged),
    vscode.window.tabGroups.onDidChangeTabGroups(stopIfTabChanged),
    vscode.window.onDidChangeActiveTextEditor(stopIfTabChanged),
    vscode.window.onDidChangeWindowState((state) => {
      if (!state.focused && narrator.isSpeaking && settings().get('stopOnWindowBlur')) stopReading();
    }),
    vscode.workspace.onDidChangeConfiguration((event) => {
      if (event.affectsConfiguration(CONFIG_SECTION)) refreshButtons();
    })
  );

  refreshButtons();
}

/**
 * Descobre o markdown da aba ativa, no modo source (editor de texto) ou no modo preview.
 * @returns {{tab: vscode.Tab, uri?: vscode.Uri, fileName?: string} | null}
 */
function activeMarkdownTab() {
  const tab = vscode.window.tabGroups.activeTabGroup.activeTab;
  if (!tab) return null;
  const input = tab.input;

  // Modo source (TabInputText) e preview como editor (TabInputCustom) trazem a uri do arquivo
  if (input && input.uri instanceof vscode.Uri && MARKDOWN_FILE.test(input.uri.fsPath)) {
    return { tab, uri: input.uri };
  }

  // Preview antigo (webview "Preview arquivo.md") só traz o nome do arquivo no título da aba
  if (input instanceof vscode.TabInputWebview && /markdown/i.test(input.viewType)) {
    const match = tab.label.match(/([^\s[\]]+\.(md|markdown))\]?$/i);
    if (match) return { tab, fileName: match[1] };
  }
  return null;
}

/**
 * Texto a ler: a seleção, se houver no editor de texto; senão o arquivo inteiro.
 * @param {{tab: vscode.Tab, uri?: vscode.Uri, fileName?: string}} target
 * @returns {Promise<string>}
 */
async function textToRead(target) {
  const editor = vscode.window.activeTextEditor;
  if (editor && target.uri && editor.document.uri.toString() === target.uri.toString()) {
    const selection = editor.selection;
    if (!selection.isEmpty) return editor.document.getText(selection);
    return editor.document.getText();
  }

  let uri = target.uri;
  if (!uri && target.fileName) {
    // Preview antigo: procura o documento já aberto ou o arquivo na pasta do projeto
    const open = vscode.workspace.textDocuments.find((doc) => path.basename(doc.fileName) === target.fileName);
    if (open) return open.getText();
    const [found] = await vscode.workspace.findFiles(`**/${target.fileName}`, '**/node_modules/**', 1);
    uri = found;
  }
  if (!uri) return '';
  const document = await vscode.workspace.openTextDocument(uri);
  return document.getText();
}

// Identifica a aba pelo grupo e pelo título, para saber se o usuário saiu dela
function tabKey(tab) {
  const uri = tab.input && tab.input.uri ? tab.input.uri.toString() : '';
  return `${tab.group.viewColumn}|${tab.label}|${uri}`;
}

function deactivate() {}

module.exports = { activate, deactivate };
