'use strict';

const path = require('path');
const vscode = require('vscode');
const { Narrator } = require('./src/narrator');
const { markdownToChunks } = require('./src/markdown-text');
const { findVoices, compatibleConfigPath } = require('./src/voices');
const { ensurePiper, downloadVoice, voiceIdFromPath } = require('./src/downloader');

const CONFIG_SECTION = 'mdNarrator';
const MARKDOWN_FILE = /\.(md|markdown)$/i;

/** @param {vscode.ExtensionContext} context */
function activate(context) {
  const storageFolder = context.globalStorageUri.fsPath;
  // Vozes baixadas ficam na pasta de dados da extensão, que sobrevive a atualizações
  const downloadedVoicesFolder = path.join(storageFolder, 'voices');
  // Pastas bin e voices dentro da extensão só existem em instalação local feita a partir do código
  const bundledPiperPath = path.join(context.extensionPath, 'bin', 'piper', 'piper.exe');
  const bundledVoicesFolder = path.join(context.extensionPath, 'voices');

  // Aba que estava ativa quando a leitura começou; trocar de aba para a leitura
  let readingTabKey = null;

  const readButton = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 1000);
  readButton.command = 'mdNarrator.toggle';
  const voiceButton = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 999);
  voiceButton.command = 'mdNarrator.chooseVoice';

  const narrator = new Narrator({
    onEvent: (event) => {
      if (event.type === 'progress') {
        readButton.text = `$(debug-stop) Parar ${event.current}/${event.total}`;
      } else if (event.type === 'end') {
        finishReading();
      } else if (event.type === 'error') {
        finishReading();
        vscode.window.showErrorMessage(`Leitor de Markdown: ${event.message}`);
      }
    },
  });

  const settings = () => vscode.workspace.getConfiguration(CONFIG_SECTION);
  const voiceFolders = () => [bundledVoicesFolder, downloadedVoicesFolder, settings().get('extraVoicesFolder')];
  const catalog = () => settings().get('voiceCatalog') || [];
  const selectedVoiceId = () => settings().get('voice');
  const currentVoice = () => findVoices(voiceFolders()).find((voice) => voice.id === selectedVoiceId());

  // Nome exibido da voz escolhida, mesmo antes de ser baixada
  const selectedVoiceLabel = () => {
    const installed = currentVoice();
    if (installed) return installed.label;
    const name = selectedVoiceId().split('-')[1] || selectedVoiceId();
    return name.charAt(0).toUpperCase() + name.slice(1);
  };

  /**
   * Garante o motor e a voz escolhida, baixando o que faltar com uma notificação de progresso.
   * @returns {Promise<{piperPath: string, voice: import('./src/voices').Voice} | null>}
   */
  const prepare = () =>
    vscode.window.withProgress(
      { location: vscode.ProgressLocation.Notification, title: 'Leitor de Markdown', cancellable: false },
      async (progress) => {
        let lastPercent = 0;
        const report = (message, percent) => {
          const increment = percent === undefined ? undefined : Math.max(0, percent - lastPercent);
          if (percent !== undefined) lastPercent = percent;
          progress.report({ message: percent === undefined ? message : `${message} (${Math.round(percent)}%)`, increment });
        };
        const piperPath = require('fs').existsSync(bundledPiperPath) ? bundledPiperPath : await ensurePiper(storageFolder, report);
        let voice = currentVoice();
        if (!voice) {
          const entry = catalog().find((item) => voiceIdFromPath(item) === selectedVoiceId());
          if (!entry) {
            vscode.window.showErrorMessage(`Leitor de Markdown: a voz "${selectedVoiceId()}" não está instalada nem no catálogo.`);
            return null;
          }
          lastPercent = 0;
          await downloadVoice(entry, downloadedVoicesFolder, report);
          voice = currentVoice();
        }
        return voice ? { piperPath, voice } : null;
      }
    );

  // Volta os botões ao estado parado
  const finishReading = () => {
    readingTabKey = null;
    refreshButtons();
  };

  const refreshButtons = () => {
    const markdownOpen = Boolean(activeMarkdownTab());
    if (!narrator.isSpeaking) {
      readButton.text = '$(unmute) Ler';
      readButton.tooltip = 'Ler em voz alta o markdown aberto (ou só o texto selecionado)';
    } else {
      readButton.tooltip = 'Parar a leitura';
    }
    voiceButton.text = `$(person) ${selectedVoiceLabel()}`;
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
      vscode.window.showInformationMessage('Leitor de Markdown: abra um arquivo markdown para ler.');
      return;
    }
    const text = await textToRead(tab);
    const chunks = markdownToChunks(text);
    if (chunks.length === 0) {
      vscode.window.showInformationMessage('Leitor de Markdown: não há texto para ler.');
      return;
    }

    let ready;
    try {
      ready = await prepare();
    } catch (error) {
      vscode.window.showErrorMessage(`Leitor de Markdown: não consegui baixar o motor ou a voz. ${error.message}`);
      return;
    }
    if (!ready) return;
    const { piperPath, voice } = ready;
    // O usuário pode ter trocado de aba durante o download
    const active = vscode.window.tabGroups.activeTabGroup.activeTab;
    if (!active || tabKey(active) !== tabKey(tab.tab)) return;

    readingTabKey = tabKey(tab.tab);
    narrator.speak(chunks, {
      piperPath,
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
      const installed = findVoices(voiceFolders());
      const installedIds = new Set(installed.map((voice) => voice.id));
      // Vozes do catálogo ainda não baixadas aparecem também; o download acontece na próxima leitura
      const notDownloaded = catalog()
        .map(voiceIdFromPath)
        .filter((id) => !installedIds.has(id))
        .map((id) => {
          const [locale, name, quality] = [id.split('-')[0], id.split('-')[1], id.split('-').slice(2).join('-')];
          return { id, label: name.charAt(0).toUpperCase() + name.slice(1), detail: `${locale} · ${quality} · baixa cerca de 63 MB no primeiro uso` };
        });
      const options = [...installed, ...notDownloaded].sort((a, b) => a.label.localeCompare(b.label));
      if (options.length === 0) {
        vscode.window.showErrorMessage('Leitor de Markdown: nenhuma voz instalada nem no catálogo.');
        return;
      }
      const picked = await vscode.window.showQuickPick(
        options.map((voice) => ({
          label: voice.label,
          description: voice.id === selectedVoiceId() ? '(atual)' : '',
          detail: voice.detail,
          id: voice.id,
        })),
        { title: 'Escolha a voz da leitura', placeHolder: 'Vozes instaladas e disponíveis para baixar' }
      );
      if (!picked) return;
      await settings().update('voice', picked.id, vscode.ConfigurationTarget.Global);
      refreshButtons();
    }),
    vscode.commands.registerCommand('mdNarrator.openVoicesFolder', () =>
      {
      require('fs').mkdirSync(downloadedVoicesFolder, { recursive: true });
      return vscode.env.openExternal(vscode.Uri.file(downloadedVoicesFolder));
    }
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
