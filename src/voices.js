'use strict';

const fs = require('fs');
const path = require('path');

/**
 * @typedef {object} Voice
 * @property {string} id nome do arquivo .onnx sem extensão (ex.: pt_BR-faber-medium)
 * @property {string} label nome exibido (ex.: Faber)
 * @property {string} detail idioma e qualidade (ex.: pt_BR · medium)
 * @property {string} modelPath caminho do .onnx
 * @property {string} configPath caminho do .onnx.json
 */

/**
 * Procura as vozes nas pastas informadas. Qualquer par .onnx + .onnx.json vira uma voz,
 * então basta copiar arquivos novos para a pasta para aparecerem no seletor.
 * @param {string[]} folders pastas onde procurar
 * @returns {Voice[]} vozes encontradas, em ordem alfabética
 */
function findVoices(folders) {
  const voices = new Map();
  for (const folder of folders) {
    if (!folder || !fs.existsSync(folder)) continue;
    for (const file of fs.readdirSync(folder)) {
      if (!file.endsWith('.onnx')) continue;
      const modelPath = path.join(folder, file);
      const configPath = `${modelPath}.json`;
      if (!fs.existsSync(configPath)) continue;
      const id = file.slice(0, -'.onnx'.length);
      voices.set(id, { id, ...describeVoice(id), modelPath, configPath });
    }
  }
  return [...voices.values()].sort((a, b) => a.label.localeCompare(b.label));
}

/**
 * Monta o nome exibido a partir do padrão de nomes do Piper: <idioma>-<nome>-<qualidade>.
 * @param {string} id nome do arquivo sem extensão
 * @returns {{label: string, detail: string}}
 */
function describeVoice(id) {
  const match = id.match(/^([a-z]{2}_[A-Z]{2})-(.+)-(x_low|low|medium|high)$/);
  if (!match) return { label: id, detail: '' };
  const [, language, name, quality] = match;
  const label = name
    .split(/[_-]/)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
  return { label, detail: `${language} · ${quality}` };
}

/**
 * O piper.exe de Windows (2023.11.14-2) recusa vozes treinadas no Piper 1.5, cujo mapa de fonemas
 * tem chaves com mais de um caractere ("aɪ"). Gera uma cópia da configuração sem essas chaves,
 * que o fonemizador antigo nunca usa.
 * @param {Voice} voice voz escolhida
 * @param {string} cacheFolder pasta onde guardar a cópia
 * @returns {string} caminho da configuração compatível
 */
function compatibleConfigPath(voice, cacheFolder) {
  const config = JSON.parse(fs.readFileSync(voice.configPath, 'utf8'));
  const map = config.phoneme_id_map || {};
  const invalidKeys = Object.keys(map).filter((key) => [...key].length > 1);
  if (invalidKeys.length === 0) return voice.configPath;

  for (const key of invalidKeys) delete map[key];
  fs.mkdirSync(cacheFolder, { recursive: true });
  const target = path.join(cacheFolder, `${voice.id}.onnx.json`);
  fs.writeFileSync(target, JSON.stringify(config));
  return target;
}

module.exports = { findVoices, compatibleConfigPath };
