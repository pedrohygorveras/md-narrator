'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const readline = require('readline');
const { spawn } = require('child_process');

// Tocador persistente: recebe caminhos de .wav pela entrada padrão e toca um por vez
const PLAYER_SCRIPT = `
while (($line = [Console]::In.ReadLine()) -ne $null) {
  if ($line -eq '') { continue }
  $player = New-Object System.Media.SoundPlayer $line
  $player.PlaySync()
  $player.Dispose()
  Remove-Item -LiteralPath $line -ErrorAction SilentlyContinue
  [Console]::Out.WriteLine('done')
  [Console]::Out.Flush()
}
`;

/**
 * Lê trechos de texto em voz alta: um processo do Piper gera um .wav por trecho e um
 * processo do PowerShell toca os arquivos na ordem, enquanto os próximos já são gerados.
 */
class Narrator {
  /**
   * @param {object} options
   * @param {string} options.piperPath caminho do piper.exe
   * @param {(event: {type: 'progress'|'end'|'error', current?: number, total?: number, message?: string}) => void} options.onEvent
   */
  constructor({ piperPath, onEvent }) {
    this.piperPath = piperPath;
    this.onEvent = onEvent;
    this.piper = null;
    this.player = null;
    this.workFolder = null;
    this.session = 0;
  }

  get isSpeaking() {
    return this.piper !== null || this.player !== null;
  }

  /**
   * Começa a leitura, interrompendo a anterior se houver.
   * @param {string[]} chunks trechos já limpos
   * @param {{modelPath: string, configPath: string, speed: number}} voice
   */
  speak(chunks, { modelPath, configPath, speed }) {
    this.stop();
    if (chunks.length === 0) return;

    const session = ++this.session;
    const total = chunks.length;
    let played = 0;
    this.workFolder = fs.mkdtempSync(path.join(os.tmpdir(), 'md-narrator-'));

    // Ignora eventos de uma leitura que já foi parada
    const emit = (event) => {
      if (session === this.session) this.onEvent(event);
    };

    this.player = spawn(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', encodeCommand(PLAYER_SCRIPT)],
      { windowsHide: true }
    );

    // Comprimento da fala: maior = mais devagar, por isso o inverso da velocidade
    const lengthScale = (1 / Math.min(Math.max(speed || 1, 0.5), 2)).toFixed(2);
    this.piper = spawn(
      this.piperPath,
      ['--model', modelPath, '--config', configPath, '--output_dir', this.workFolder, '--length_scale', lengthScale],
      { cwd: path.dirname(this.piperPath), windowsHide: true }
    );

    // Cada linha da saída do Piper é o caminho de um .wav pronto, na ordem dos trechos
    readline.createInterface({ input: this.piper.stdout }).on('line', (line) => {
      const file = line.trim();
      if (file.endsWith('.wav') && this.player) this.player.stdin.write(`${file}\n`);
    });

    readline.createInterface({ input: this.player.stdout }).on('line', (line) => {
      if (line.trim() !== 'done') return;
      played += 1;
      emit({ type: 'progress', current: played, total });
      if (played >= total) {
        // Avisa o fim antes de parar, porque stop() invalida os eventos desta leitura
        emit({ type: 'end' });
        this.stop();
      }
    });

    let piperErrors = '';
    this.piper.stderr.on('data', (data) => {
      piperErrors += data.toString();
    });
    this.piper.on('error', (error) => emit({ type: 'error', message: error.message }));
    this.piper.on('exit', (code) => {
      if (code && session === this.session) {
        const lastError = piperErrors.split('\n').filter((l) => l.includes('error')).pop();
        emit({ type: 'error', message: lastError || `Piper saiu com código ${code}` });
        this.stop();
      }
    });
    this.player.on('error', (error) => emit({ type: 'error', message: error.message }));

    emit({ type: 'progress', current: 0, total });
    // Um trecho por linha; fechar a entrada faz o Piper terminar depois do último
    this.piper.stdin.write(chunks.map((chunk) => chunk.replace(/\n/g, ' ')).join('\n') + '\n', 'utf8');
    this.piper.stdin.end();
  }

  /** Para a leitura na hora e apaga os áudios temporários. */
  stop() {
    this.session += 1;
    for (const child of [this.piper, this.player]) {
      if (child && child.exitCode === null) {
        // taskkill garante que o som pare mesmo no meio de um PlaySync
        spawn('taskkill', ['/pid', String(child.pid), '/T', '/F'], { windowsHide: true });
      }
    }
    this.piper = null;
    this.player = null;
    const folder = this.workFolder;
    this.workFolder = null;
    if (folder) {
      // Espera o tocador soltar o arquivo antes de apagar a pasta
      setTimeout(() => fs.rm(folder, { recursive: true, force: true }, () => {}), 1500);
    }
  }
}

// O PowerShell aceita o script em Base64 UTF-16LE, sem problemas de aspas
function encodeCommand(script) {
  return Buffer.from(script, 'utf16le').toString('base64');
}

module.exports = { Narrator };
