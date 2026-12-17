'use strict';

// Processo separado que segue o mesmo protocolo do piper.exe: lê uma linha de texto do stdin,
// grava um .wav na pasta de saída e imprime o caminho. Assim o modelo carrega uma vez só.
// Uso: node kokoro-worker.js <node_modules> <pasta do modelo> <pasta de saída> <speaker id> <velocidade>

const path = require('path');
const readline = require('readline');

const [modulesDir, modelDir, outDir, sid, speed] = process.argv.slice(2);
const sherpa = require(path.join(modulesDir, 'sherpa-onnx-node'));

const tts = new sherpa.OfflineTts({
  model: {
    kokoro: {
      model: path.join(modelDir, 'model.onnx'),
      voices: path.join(modelDir, 'voices.bin'),
      tokens: path.join(modelDir, 'tokens.txt'),
      dataDir: path.join(modelDir, 'espeak-ng-data'),
      lexicon: path.join(modelDir, 'lexicon-us-en.txt'),
      lang: 'pt-br',
    },
    numThreads: 4,
  },
  maxNumSentences: 1,
});

let count = 0;
// processa uma linha por vez, na ordem, mesmo que cheguem todas juntas
let queue = Promise.resolve();
readline.createInterface({ input: process.stdin }).on('line', (text) => {
  queue = queue.then(() => {
    if (!text.trim()) return;
    // o Electron do VS Code não aceita buffer externo
    const audio = tts.generate({ text, sid: Number(sid), speed: Number(speed), enableExternalBuffer: false });
    const file = path.join(outDir, `${String(++count).padStart(4, '0')}.wav`);
    sherpa.writeWave(file, { samples: audio.samples, sampleRate: audio.sampleRate });
    process.stdout.write(`${file}\n`);
  });
});
