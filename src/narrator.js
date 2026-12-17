'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const readline = require('readline');
const { spawn } = require('child_process');

// Recebe caminhos de .wav pelo stdin e toca um de cada vez
const PLAYER = `
while (($file = [Console]::In.ReadLine()) -ne $null) {
  $p = New-Object System.Media.SoundPlayer $file
  $p.PlaySync()
  $p.Dispose()
  Remove-Item -LiteralPath $file -ErrorAction SilentlyContinue
  [Console]::Out.WriteLine('done')
}
`;

// O Piper gera um .wav por linha de texto e o PowerShell vai tocando na ordem,
// então o próximo trecho já está pronto quando o atual termina.
class Narrator {
  constructor(onEvent) {
    this.onEvent = onEvent;
    this.piper = null;
    this.player = null;
    this.tmp = null;
    this.session = 0;
  }

  get isSpeaking() {
    return Boolean(this.piper || this.player);
  }

  speak(chunks, { piperPath, modelPath, configPath, speed = 1 }) {
    this.stop();
    const session = ++this.session;
    const emit = (event) => session === this.session && this.onEvent(event);
    const tmp = (this.tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'md-narrator-')));
    let played = 0;

    const encoded = Buffer.from(PLAYER, 'utf16le').toString('base64');
    this.player = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-EncodedCommand', encoded], { windowsHide: true });

    // length_scale é a duração da fala, por isso o inverso da velocidade
    const lengthScale = (1 / Math.min(Math.max(speed, 0.5), 3)).toFixed(2);
    this.piper = spawn(piperPath, ['--model', modelPath, '--config', configPath, '--output_dir', tmp, '--length_scale', lengthScale], {
      cwd: path.dirname(piperPath),
      windowsHide: true,
    });

    readline.createInterface({ input: this.piper.stdout }).on('line', (file) => {
      if (file.trim().endsWith('.wav')) this.player?.stdin.write(`${file.trim()}\n`);
    });

    readline.createInterface({ input: this.player.stdout }).on('line', (line) => {
      if (line.trim() !== 'done') return;
      played++;
      emit({ type: 'progress', current: played, total: chunks.length });
      if (played === chunks.length) {
        emit({ type: 'end' });
        this.stop();
      }
    });

    let stderr = '';
    this.piper.stderr.on('data', (data) => (stderr += data));
    this.piper.on('error', (error) => emit({ type: 'error', message: error.message }));
    this.player.on('error', (error) => emit({ type: 'error', message: error.message }));
    this.piper.on('exit', (code) => {
      if (!code || session !== this.session) return;
      const message = stderr.split('\n').filter((l) => l.includes('error')).pop() || `Piper saiu com código ${code}`;
      emit({ type: 'error', message });
      this.stop();
    });

    emit({ type: 'progress', current: 0, total: chunks.length });
    this.piper.stdin.end(chunks.join('\n') + '\n', 'utf8');
  }

  stop() {
    this.session++;
    for (const child of [this.piper, this.player]) {
      // kill() não interrompe o PlaySync na hora; taskkill sim
      if (child && child.exitCode === null) spawn('taskkill', ['/pid', String(child.pid), '/T', '/F'], { windowsHide: true });
    }
    this.piper = this.player = null;
    if (this.tmp) {
      const tmp = this.tmp;
      this.tmp = null;
      setTimeout(() => fs.rm(tmp, { recursive: true, force: true }, () => {}), 1500);
    }
  }
}

module.exports = { Narrator };
