'use strict';

const fs = require('fs');
const https = require('https');
const path = require('path');
const { execFile } = require('child_process');

const PIPER_RELEASE_URL = 'https://github.com/rhasspy/piper/releases/download/2023.11.14-2/piper_windows_amd64.zip';
const VOICES_BASE_URL = 'https://huggingface.co/rhasspy/piper-voices/resolve/main';

/**
 * Baixa um arquivo seguindo redirecionamentos (GitHub e Hugging Face redirecionam para a CDN).
 * Grava num .part e só renomeia no fim, para um download interrompido não parecer completo.
 * @param {string} url endereço do arquivo
 * @param {string} target caminho final
 * @param {(received: number, total: number) => void} [onProgress]
 * @returns {Promise<void>}
 */
function downloadFile(url, target, onProgress) {
  return new Promise((resolve, reject) => {
    const request = (currentUrl, redirects) => {
      https
        .get(currentUrl, { headers: { 'User-Agent': 'md-narrator' } }, (response) => {
          const { statusCode, headers } = response;
          if (statusCode >= 300 && statusCode < 400 && headers.location) {
            response.resume();
            if (redirects > 10) return reject(new Error('Redirecionamentos demais.'));
            return request(new URL(headers.location, currentUrl).toString(), redirects + 1);
          }
          if (statusCode !== 200) {
            response.resume();
            return reject(new Error(`Falha no download (${statusCode}): ${url}`));
          }
          const total = Number(headers['content-length']) || 0;
          let received = 0;
          const partial = `${target}.part`;
          const file = fs.createWriteStream(partial);
          response.on('data', (chunk) => {
            received += chunk.length;
            if (onProgress) onProgress(received, total);
          });
          response.pipe(file);
          file.on('finish', () => file.close(() => fs.rename(partial, target, (error) => (error ? reject(error) : resolve()))));
          file.on('error', reject);
        })
        .on('error', reject);
    };
    request(url, 0);
  });
}

/**
 * Garante o piper.exe na pasta de dados da extensão, baixando e extraindo o zip se faltar.
 * @param {string} storageFolder pasta de dados da extensão
 * @param {(message: string, percent?: number) => void} report progresso para a notificação
 * @returns {Promise<string>} caminho do piper.exe
 */
async function ensurePiper(storageFolder, report) {
  const piperPath = path.join(storageFolder, 'piper', 'piper.exe');
  if (fs.existsSync(piperPath)) return piperPath;

  fs.mkdirSync(storageFolder, { recursive: true });
  const zipPath = path.join(storageFolder, 'piper.zip');
  await downloadFile(PIPER_RELEASE_URL, zipPath, (received, total) =>
    report('Baixando o motor de voz', total ? (received / total) * 100 : undefined)
  );
  report('Extraindo o motor de voz');
  // O tar do Windows 10+ extrai .zip; caminho completo para não pegar o tar do Git Bash, que não entende C:\
  await new Promise((resolve, reject) =>
    execFile(path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'tar.exe'), ['-xf', zipPath, '-C', storageFolder], { windowsHide: true }, (error) => (error ? reject(error) : resolve()))
  );
  fs.rmSync(zipPath, { force: true });
  if (!fs.existsSync(piperPath)) throw new Error('O piper.exe não foi encontrado depois da extração.');
  return piperPath;
}

/**
 * Baixa uma voz do catálogo do Piper (modelo e configuração).
 * @param {string} voicePath caminho no catálogo, ex.: pt/pt_BR/faber/medium
 * @param {string} voicesFolder pasta de destino
 * @param {(message: string, percent?: number) => void} report progresso
 * @returns {Promise<string>} id da voz, ex.: pt_BR-faber-medium
 */
async function downloadVoice(voicePath, voicesFolder, report) {
  const [, locale, name, quality] = voicePath.split('/');
  const id = `${locale}-${name}-${quality}`;
  fs.mkdirSync(voicesFolder, { recursive: true });
  const configTarget = path.join(voicesFolder, `${id}.onnx.json`);
  const modelTarget = path.join(voicesFolder, `${id}.onnx`);

  // O modelo vem primeiro: a voz só aparece como instalada quando os dois arquivos existem
  if (!fs.existsSync(modelTarget)) {
    await downloadFile(`${VOICES_BASE_URL}/${voicePath}/${id}.onnx`, modelTarget, (received, total) =>
      report(`Baixando a voz ${name}`, total ? (received / total) * 100 : undefined)
    );
  }
  if (!fs.existsSync(configTarget)) {
    await downloadFile(`${VOICES_BASE_URL}/${voicePath}/${id}.onnx.json`, configTarget);
  }
  return id;
}

/**
 * Converte o caminho do catálogo no id da voz.
 * @param {string} voicePath ex.: pt/pt_BR/faber/medium
 * @returns {string} ex.: pt_BR-faber-medium
 */
function voiceIdFromPath(voicePath) {
  const [, locale, name, quality] = voicePath.split('/');
  return `${locale}-${name}-${quality}`;
}

module.exports = { ensurePiper, downloadVoice, voiceIdFromPath };
