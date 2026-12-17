'use strict';

const fs = require('fs');
const path = require('path');
const vscode = require('vscode');
const { Narrator } = require('./src/narrator');
const { markdownToChunks } = require('./src/markdown-text');
const { findVoices, compatibleConfigPath, voiceLabel } = require('./src/voices');
const { ensurePiper, downloadVoice, voiceIdFromPath } = require('./src/downloader');

const MARKDOWN_FILE = /\.(md|markdown)$/i;
const PREFIX = 'Leitor de Markdown';

function activate(context) {
  const storage = context.globalStorageUri.fsPath;
  const voicesFolder = path.join(storage, 'voices');
  // bin/ e voices/ dentro da extensão só existem quando instalo a partir do código
  const localPiper = path.join(context.extensionPath, 'bin', 'piper', 'piper.exe');
  const localVoices = path.join(context.extensionPath, 'voices');

  const config = () => vscode.workspace.getConfiguration('mdNarrator');
  const voiceId = () => config().get('voice');
  const allVoices = () => findVoices([localVoices, voicesFolder, config().get('extraVoicesFolder')]);
  const currentVoice = () => allVoices().find((v) => v.id === voiceId());

  const readButton = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 1000);
  readButton.command = 'mdNarrator.toggle';
  const voiceButton = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 999);
  voiceButton.command = 'mdNarrator.chooseVoice';
  voiceButton.tooltip = 'Trocar a voz';

  let readingTab = null;

  const narrator = new Narrator((event) => {
    if (event.type === 'progress') {
      readButton.text = `$(debug-stop) Parar ${event.current}/${event.total}`;
      return;
    }
    readingTab = null;
    refresh();
    if (event.type === 'error') vscode.window.showErrorMessage(`${PREFIX}: ${event.message}`);
  });

  function refresh() {
    if (!narrator.isSpeaking) readButton.text = '$(unmute) Ler';
    readButton.tooltip = narrator.isSpeaking ? 'Parar a leitura' : 'Ler o markdown aberto (ou a seleção)';
    voiceButton.text = `$(person) ${currentVoice()?.label || voiceLabel(voiceId())}`;
    const visible = narrator.isSpeaking || activeMarkdown();
    for (const button of [readButton, voiceButton]) visible ? button.show() : button.hide();
  }

  function stop() {
    narrator.stop();
    readingTab = null;
    refresh();
  }

  // Baixa o Piper e a voz na primeira vez, com notificação de progresso
  function prepare() {
    return vscode.window.withProgress({ location: vscode.ProgressLocation.Notification, title: PREFIX }, async (progress) => {
      let last = 0;
      const report = (message, percent) => {
        if (percent === undefined) return progress.report({ message });
        progress.report({ message: `${message} (${Math.round(percent)}%)`, increment: Math.max(0, percent - last) });
        last = percent;
      };

      const piperPath = fs.existsSync(localPiper) ? localPiper : await ensurePiper(storage, report);
      if (!currentVoice()) {
        const entry = config().get('voiceCatalog').find((p) => voiceIdFromPath(p) === voiceId());
        if (!entry) throw new Error(`a voz "${voiceId()}" não está instalada nem no catálogo.`);
        last = 0;
        await downloadVoice(entry, voicesFolder, report);
      }
      return { piperPath, voice: currentVoice() };
    });
  }

  async function start() {
    const target = activeMarkdown();
    if (!target) return;
    const chunks = markdownToChunks(await textToRead(target));
    if (chunks.length === 0) return vscode.window.showInformationMessage(`${PREFIX}: não há texto para ler.`);

    let ready;
    try {
      ready = await prepare();
    } catch (error) {
      return vscode.window.showErrorMessage(`${PREFIX}: ${error.message}`);
    }
    // pode ter trocado de aba durante o download
    if (tabKey(vscode.window.tabGroups.activeTabGroup.activeTab) !== tabKey(target.tab)) return;

    readingTab = tabKey(target.tab);
    narrator.speak(chunks, {
      piperPath: ready.piperPath,
      modelPath: ready.voice.modelPath,
      configPath: compatibleConfigPath(ready.voice, storage),
      speed: config().get('speed'),
    });
    refresh();
  }

  async function chooseVoice() {
    const installed = allVoices();
    const missing = config()
      .get('voiceCatalog')
      .map(voiceIdFromPath)
      .filter((id) => !installed.some((v) => v.id === id))
      .map((id) => ({ id, label: voiceLabel(id), detail: 'baixa cerca de 63 MB no primeiro uso' }));

    const picked = await vscode.window.showQuickPick(
      [...installed, ...missing]
        .sort((a, b) => a.label.localeCompare(b.label))
        .map((v) => ({ label: v.label, detail: v.detail, description: v.id === voiceId() ? '(atual)' : '', id: v.id })),
      { title: 'Voz da leitura' }
    );
    if (!picked) return;
    await config().update('voice', picked.id, vscode.ConfigurationTarget.Global);
    refresh();
  }

  function onTabChange() {
    if (readingTab && tabKey(vscode.window.tabGroups.activeTabGroup.activeTab) !== readingTab) stop();
    refresh();
  }

  context.subscriptions.push(
    readButton,
    voiceButton,
    { dispose: () => narrator.stop() },
    vscode.commands.registerCommand('mdNarrator.toggle', () => (narrator.isSpeaking ? stop() : start())),
    vscode.commands.registerCommand('mdNarrator.chooseVoice', chooseVoice),
    vscode.commands.registerCommand('mdNarrator.openVoicesFolder', () => {
      fs.mkdirSync(voicesFolder, { recursive: true });
      vscode.env.openExternal(vscode.Uri.file(voicesFolder));
    }),
    vscode.window.tabGroups.onDidChangeTabs(onTabChange),
    vscode.window.tabGroups.onDidChangeTabGroups(onTabChange),
    vscode.window.onDidChangeActiveTextEditor(onTabChange),
    vscode.window.onDidChangeWindowState((state) => {
      if (!state.focused && narrator.isSpeaking && config().get('stopOnWindowBlur')) stop();
    }),
    vscode.workspace.onDidChangeConfiguration((e) => e.affectsConfiguration('mdNarrator') && refresh())
  );

  refresh();
}

// Aceita o editor de texto e o preview. O preview novo traz a uri; o antigo (webview) só o nome do arquivo no título.
function activeMarkdown() {
  const tab = vscode.window.tabGroups.activeTabGroup.activeTab;
  const input = tab?.input;
  if (input?.uri instanceof vscode.Uri && MARKDOWN_FILE.test(input.uri.fsPath)) return { tab, uri: input.uri };
  if (input instanceof vscode.TabInputWebview && /markdown/i.test(input.viewType)) {
    const match = tab.label.match(/([^\s[\]]+\.(md|markdown))\]?$/i);
    if (match) return { tab, fileName: match[1] };
  }
  return null;
}

async function textToRead({ uri, fileName }) {
  const editor = vscode.window.activeTextEditor;
  if (editor && uri && editor.document.uri.toString() === uri.toString()) {
    return editor.document.getText(editor.selection.isEmpty ? undefined : editor.selection);
  }
  if (!uri) {
    const open = vscode.workspace.textDocuments.find((doc) => path.basename(doc.fileName) === fileName);
    if (open) return open.getText();
    [uri] = await vscode.workspace.findFiles(`**/${fileName}`, '**/node_modules/**', 1);
  }
  return uri ? (await vscode.workspace.openTextDocument(uri)).getText() : '';
}

function tabKey(tab) {
  return tab ? `${tab.group.viewColumn}|${tab.label}|${tab.input?.uri || ''}` : '';
}

function deactivate() {}

module.exports = { activate, deactivate };
