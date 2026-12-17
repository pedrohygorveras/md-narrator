'use strict';

const fs = require('fs');
const https = require('https');
const path = require('path');
const { execFile } = require('child_process');

const PIPER_ZIP = 'https://github.com/rhasspy/piper/releases/download/2023.11.14-2/piper_windows_amd64.zip';
const VOICES_URL = 'https://huggingface.co/rhasspy/piper-voices/resolve/main';
const SHERPA_VERSION = '1.13.8';
const KOKORO_MODEL = 'https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/kokoro-multi-lang-v1_0.tar.bz2';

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

// o tar do Windows extrai zip, tgz e tar.bz2; caminho completo porque o tar do Git Bash não entende C:\
const TAR = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'tar.exe');
const untar = (args) => new Promise((resolve, reject) => execFile(TAR, args, (e) => (e ? reject(e) : resolve())));

async function ensurePiper(storage, report) {
  const exe = path.join(storage, 'piper', 'piper.exe');
  if (fs.existsSync(exe)) return exe;

  fs.mkdirSync(storage, { recursive: true });
  const zip = path.join(storage, 'piper.zip');
  await download(PIPER_ZIP, zip, (p) => report('Baixando o motor de voz', p));
  report('Extraindo o motor de voz');
  await untar(['-xf', zip, '-C', storage]);
  fs.rmSync(zip, { force: true });
  return exe;
}

// Kokoro roda pelo sherpa-onnx (addon do Node) e um modelo de uns 350 MB com todas as vozes
async function ensureKokoro(storage, report) {
  const dir = path.join(storage, 'kokoro');
  const modules = path.join(dir, 'node_modules');
  const model = path.join(dir, 'model');
  fs.mkdirSync(modules, { recursive: true });

  for (const pkg of ['sherpa-onnx-node', 'sherpa-onnx-win-x64']) {
    const target = path.join(modules, pkg);
    if (fs.existsSync(path.join(target, 'package.json'))) continue;
    const tgz = path.join(dir, `${pkg}.tgz`);
    await download(`https://registry.npmjs.org/${pkg}/-/${pkg}-${SHERPA_VERSION}.tgz`, tgz, (p) => report('Baixando o motor do Kokoro', p));
    fs.mkdirSync(target, { recursive: true });
    await untar(['-xzf', tgz, '-C', target, '--strip-components=1']);
    fs.rmSync(tgz, { force: true });
  }

  if (!fs.existsSync(path.join(model, 'model.onnx'))) {
    const archive = path.join(dir, 'model.tar.bz2');
    await download(KOKORO_MODEL, archive, (p) => report('Baixando as vozes do Kokoro', p));
    report('Extraindo as vozes do Kokoro');
    await untar(['-xf', archive, '-C', dir]);
    fs.rmSync(model, { recursive: true, force: true });
    fs.renameSync(path.join(dir, 'kokoro-multi-lang-v1_0'), model);
    fs.rmSync(archive, { force: true });
  }
  return { modules, model };
}

function kokoroInstalled(storage) {
  return fs.existsSync(path.join(storage, 'kokoro', 'model', 'model.onnx'));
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

module.exports = { ensurePiper, ensureKokoro, kokoroInstalled, downloadVoice, voiceIdFromPath };
