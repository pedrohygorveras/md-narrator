'use strict';

const fs = require('fs');
const https = require('https');
const path = require('path');
const { execFile } = require('child_process');

const PIPER_ZIP = 'https://github.com/rhasspy/piper/releases/download/2023.11.14-2/piper_windows_amd64.zip';
const VOICES_URL = 'https://huggingface.co/rhasspy/piper-voices/resolve/main';

function download(url, target, onProgress) {
  return new Promise((resolve, reject) => {
    https
      .get(url, { headers: { 'User-Agent': 'md-narrator' } }, (res) => {
        // GitHub e Hugging Face redirecionam para a CDN
        if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
          res.resume();
          return download(new URL(res.headers.location, url).href, target, onProgress).then(resolve, reject);
        }
        if (res.statusCode !== 200) {
          res.resume();
          return reject(new Error(`download falhou (${res.statusCode}): ${url}`));
        }
        const total = Number(res.headers['content-length']) || 0;
        let received = 0;
        // grava em .part para um download pela metade não parecer completo
        const file = fs.createWriteStream(`${target}.part`);
        res.on('data', (chunk) => {
          received += chunk.length;
          if (onProgress && total) onProgress((received / total) * 100);
        });
        res.pipe(file);
        file.on('error', reject);
        file.on('finish', () => file.close(() => fs.rename(`${target}.part`, target, (e) => (e ? reject(e) : resolve()))));
      })
      .on('error', reject);
  });
}

async function ensurePiper(storage, report) {
  const exe = path.join(storage, 'piper', 'piper.exe');
  if (fs.existsSync(exe)) return exe;

  fs.mkdirSync(storage, { recursive: true });
  const zip = path.join(storage, 'piper.zip');
  await download(PIPER_ZIP, zip, (p) => report('Baixando o motor de voz', p));
  report('Extraindo o motor de voz');
  // caminho completo: o tar do Git Bash, se vier antes no PATH, não entende C:\
  const tar = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'tar.exe');
  await new Promise((resolve, reject) => execFile(tar, ['-xf', zip, '-C', storage], (e) => (e ? reject(e) : resolve())));
  fs.rmSync(zip, { force: true });
  return exe;
}

// voicePath segue o catálogo do Piper: pt/pt_BR/faber/medium
async function downloadVoice(voicePath, folder, report) {
  const id = voiceIdFromPath(voicePath);
  const name = voicePath.split('/')[2];
  fs.mkdirSync(folder, { recursive: true });
  const model = path.join(folder, `${id}.onnx`);
  // o .json por último: a voz só conta como instalada quando os dois existem
  if (!fs.existsSync(model)) await download(`${VOICES_URL}/${voicePath}/${id}.onnx`, model, (p) => report(`Baixando a voz ${name}`, p));
  if (!fs.existsSync(`${model}.json`)) await download(`${VOICES_URL}/${voicePath}/${id}.onnx.json`, `${model}.json`);
}

function voiceIdFromPath(voicePath) {
  const [, locale, name, quality] = voicePath.split('/');
  return `${locale}-${name}-${quality}`;
}

module.exports = { ensurePiper, downloadVoice, voiceIdFromPath };
