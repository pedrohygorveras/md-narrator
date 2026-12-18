'use strict';

const fs = require('fs');
const path = require('path');
const vscode = require('vscode');
const { Narrator } = require('./src/narrator');
const { markdownToChunks } = require('./src/markdown-text');
const { findVoices, compatibleConfigPath, voiceLabel } = require('./src/voices');
const { ensurePiper, ensureKokoro, kokoroInstalled, downloadVoice, voiceIdFromPath } = require('./src/downloader');

const MARKDOWN_FILE = /\.(md|markdown)$/i;
const PREFIX = 'Leitor de Markdown';
// sid é o número da voz dentro do modelo multilíngue do Kokoro
const KOKORO_VOICES = [
  { id: 'kokoro-dora', label: 'Dora', sid: 42 },
  { id: 'kokoro-santa', label: 'Santa', sid: 44 },
];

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
  const kokoroVoice = () => KOKORO_VOICES.find((v) => v.id === voiceId());

  const readButton = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 1000);
  readButton.command = 'mdNarrator.toggle';
  const menuButton = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 999);
  menuButton.command = 'mdNarrator.menu';
  menuButton.text = '$(gear)';
  menuButton.tooltip = 'Opções da leitura';

  let readingTab = null;
  // texto em leitura e quantos trechos já tocaram, para retomar dali ao pausar ou trocar voz e velocidade
  let reading = null;
  let paused = false;

  const narrator = new Narrator((event) => {
    if (event.type === 'progress') {
      reading.done = reading.offset + event.current;
      refresh();
      return;
    }
    readingTab = null;
    reading = null;
    refresh();
    if (event.type === 'error') vscode.window.showErrorMessage(`${PREFIX}: ${event.message}`);
  });

  const voiceName = () => (kokoroVoice() || currentVoice())?.label || voiceLabel(voiceId());

  function refresh() {
    if (reading && (narrator.isSpeaking || paused)) {
      // mostra o trecho que está tocando, não os que já terminaram
      const position = `${Math.min(reading.done + 1, reading.chunks.length)}/${reading.chunks.length}`;
      readButton.text = paused ? `$(play) ${position}` : `$(debug-pause) ${position}`;
      readButton.tooltip = paused ? 'Continuar a leitura' : 'Pausar a leitura';
    } else {
      readButton.text = hasSelection() ? '$(play) Ler seleção' : '$(play) Ler';
      readButton.tooltip = hasSelection() ? 'Ler só o texto selecionado' : 'Ler o markdown aberto';
    }
    const visible = reading || activeMarkdown();
    for (const button of [readButton, menuButton]) visible ? button.show() : button.hide();
  }

  function stop() {
    narrator.stop();
    readingTab = null;
    reading = null;
    paused = false;
    refresh();
  }

  // a pausa encerra o áudio e guarda o trecho atual; ao continuar, a leitura recomeça do início desse trecho
  function pause() {
    narrator.stop();
    paused = true;
    refresh();
  }

  function toggle() {
    if (paused) {
      paused = false;
      return play(reading.chunks, reading.done);
    }
    return narrator.isSpeaking ? pause() : start();
  }

  // Baixa o motor e a voz na primeira vez, com notificação de progresso
  function prepare() {
    return vscode.window.withProgress({ location: vscode.ProgressLocation.Notification, title: PREFIX }, async (progress) => {
      let last = 0;
      const report = (message, percent) => {
        if (percent === undefined) return progress.report({ message });
        progress.report({ message: `${message} (${Math.round(percent)}%)`, increment: Math.max(0, percent - last) });
        last = percent;
      };

      const speed = Math.min(Math.max(config().get('speed'), 0.5), 3);

      const kokoro = kokoroVoice();
      if (kokoro) {
        const { modules, model } = await ensureKokoro(storage, report);
        // roda no Node do próprio VS Code, que carrega o addon do sherpa-onnx
        return (tmp) => ({
          command: process.execPath,
          args: [path.join(__dirname, 'src', 'kokoro-worker.js'), modules, model, tmp, String(kokoro.sid), String(speed)],
          env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' },
        });
      }

      const piperPath = fs.existsSync(localPiper) ? localPiper : await ensurePiper(storage, report);
      if (!currentVoice()) {
        const entry = config().get('voiceCatalog').find((p) => voiceIdFromPath(p) === voiceId());
        if (!entry) throw new Error(`a voz "${voiceId()}" não está instalada nem no catálogo.`);
        last = 0;
        await downloadVoice(entry, voicesFolder, report);
      }
      const voice = currentVoice();
      const configPath = compatibleConfigPath(voice, storage);
      // length_scale é a duração da fala, por isso o inverso da velocidade
      const lengthScale = (1 / speed).toFixed(2);
      return (tmp) => ({
        command: piperPath,
        args: ['--model', voice.modelPath, '--config', configPath, '--output_dir', tmp, '--length_scale', lengthScale],
        cwd: path.dirname(piperPath),
      });
    });
  }

  async function start() {
    const target = activeMarkdown();
    if (!target) return;
    const chunks = markdownToChunks(await textToRead(target));
    if (chunks.length === 0) return vscode.window.showInformationMessage(`${PREFIX}: não há texto para ler.`);

    readingTab = tabKey(target.tab);
    await play(chunks, 0);
  }

  async function play(chunks, offset) {
    let engine;
    try {
      engine = await prepare();
    } catch (error) {
      stop();
      return vscode.window.showErrorMessage(`${PREFIX}: ${error.message}`);
    }
    // pode ter trocado de aba durante o download
    if (!readingTab || tabKey(vscode.window.tabGroups.activeTabGroup.activeTab) !== readingTab) return;

    reading = { chunks, offset, done: offset };
    narrator.speak(chunks.slice(offset), engine);
    refresh();
  }

  // janelinha da engrenagem: parar, voz, velocidade e pasta de vozes
  async function menu() {
    const items = [
      { label: `$(person) Voz: ${voiceName()}`, run: chooseVoice },
      { label: `$(dashboard) Velocidade: ${config().get('speed').toFixed(1)}x`, run: chooseSpeed },
      { label: '$(folder) Abrir pasta de vozes', run: openVoicesFolder },
    ];
    if (reading) items.unshift({ label: '$(debug-stop) Parar a leitura', run: stop });
    const picked = await vscode.window.showQuickPick(items, { title: PREFIX });
    if (picked) await picked.run();
  }

  function openVoicesFolder() {
    fs.mkdirSync(voicesFolder, { recursive: true });
    vscode.env.openExternal(vscode.Uri.file(voicesFolder));
  }

  async function chooseVoice() {
    const installed = allVoices();
    const missing = config()
      .get('voiceCatalog')
      .map(voiceIdFromPath)
      .filter((id) => !installed.some((v) => v.id === id))
      .map((id) => ({ id, label: voiceLabel(id), detail: 'baixa cerca de 63 MB no primeiro uso' }));
    const kokoro = KOKORO_VOICES.map((v) => ({
      ...v,
      detail: kokoroInstalled(storage) ? 'Kokoro · pt_BR' : 'Kokoro · baixa cerca de 380 MB no primeiro uso (Dora e Santa juntas)',
    }));

    const picked = await vscode.window.showQuickPick(
      [...installed, ...missing, ...kokoro]
        .sort((a, b) => a.label.localeCompare(b.label))
        .map((v) => ({ label: v.label, detail: v.detail, description: v.id === voiceId() ? '(atual)' : '', id: v.id })),
      { title: 'Voz da leitura' }
    );
    if (!picked) return;
    await config().update('voice', picked.id, vscode.ConfigurationTarget.Global);
    restartIfReading();
    refresh();
  }

  async function chooseSpeed() {
    const current = config().get('speed');
    const options = Array.from({ length: 21 }, (_, i) => (1 + i / 10).toFixed(1));
    const picked = await vscode.window.showQuickPick(
      options.map((value) => ({ label: `${value}x`, description: Number(value) === current ? '(atual)' : '', value: Number(value) })),
      { title: 'Velocidade da leitura' }
    );
    if (!picked) return;
    await config().update('speed', picked.value, vscode.ConfigurationTarget.Global);
    restartIfReading();
    refresh();
  }

  // recomeça do trecho que estava tocando, já com a voz ou velocidade nova (pausado, isso fica para quando continuar)
  function restartIfReading() {
    if (narrator.isSpeaking && reading) play(reading.chunks, reading.done);
  }

  function onTabChange() {
    if (readingTab && tabKey(vscode.window.tabGroups.activeTabGroup.activeTab) !== readingTab) stop();
    refresh();
  }

  context.subscriptions.push(
    readButton,
    menuButton,
    { dispose: () => narrator.stop() },
    vscode.commands.registerCommand('mdNarrator.toggle', toggle),
    vscode.commands.registerCommand('mdNarrator.stop', stop),
    vscode.commands.registerCommand('mdNarrator.menu', menu),
    vscode.commands.registerCommand('mdNarrator.chooseVoice', chooseVoice),
    vscode.commands.registerCommand('mdNarrator.chooseSpeed', chooseSpeed),
    vscode.commands.registerCommand('mdNarrator.openVoicesFolder', openVoicesFolder),
    vscode.window.tabGroups.onDidChangeTabs(onTabChange),
    vscode.window.tabGroups.onDidChangeTabGroups(onTabChange),
    vscode.window.onDidChangeActiveTextEditor(onTabChange),
    vscode.window.onDidChangeTextEditorSelection(() => refresh()),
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

// Seleção só existe no editor de texto; o preview não expõe o texto selecionado para extensões
function hasSelection() {
  const target = activeMarkdown();
  const editor = vscode.window.activeTextEditor;
  return Boolean(target?.uri && editor && editor.document.uri.toString() === target.uri.toString() && !editor.selection.isEmpty);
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
