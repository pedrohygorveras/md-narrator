'use strict';

const fs = require('fs');
const path = require('path');

// Qualquer par .onnx + .onnx.json nas pastas vira uma voz
function findVoices(folders) {
  const voices = new Map();
  for (const folder of folders) {
    if (!folder || !fs.existsSync(folder)) continue;
    for (const file of fs.readdirSync(folder)) {
      const modelPath = path.join(folder, file);
      if (!file.endsWith('.onnx') || !fs.existsSync(`${modelPath}.json`)) continue;
      const id = file.slice(0, -5);
      voices.set(id, { id, label: voiceLabel(id), detail: voiceDetail(id), modelPath, configPath: `${modelPath}.json` });
    }
  }
  return [...voices.values()];
}

// pt_BR-faber-medium -> Faber
function voiceLabel(id) {
  const name = id.split('-')[1] || id;
  return name.charAt(0).toUpperCase() + name.slice(1).replace(/_/g, ' ');
}

// pt_BR-faber-medium -> pt_BR · medium
function voiceDetail(id) {
  const [locale, , ...quality] = id.split('-');
  return quality.length ? `${locale} · ${quality.join('-')}` : '';
}

// O piper.exe de Windows é de 2023 e falha com "is not a single codepoint" nas vozes publicadas
// depois, que têm fonemas de dois caracteres ("aɪ") no mapa. Ele nunca usa esses fonemas,
// então gravo uma cópia da configuração sem eles.
function compatibleConfigPath(voice, cacheFolder) {
  const config = JSON.parse(fs.readFileSync(voice.configPath, 'utf8'));
  const map = config.phoneme_id_map || {};
  const invalid = Object.keys(map).filter((key) => [...key].length > 1);
  if (!invalid.length) return voice.configPath;

  invalid.forEach((key) => delete map[key]);
  fs.mkdirSync(cacheFolder, { recursive: true });
  const target = path.join(cacheFolder, `${voice.id}.onnx.json`);
  fs.writeFileSync(target, JSON.stringify(config));
  return target;
}

module.exports = { findVoices, voiceLabel, compatibleConfigPath };
