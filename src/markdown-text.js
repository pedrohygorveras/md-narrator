'use strict';

// Trechos curtos fazem o primeiro áudio sair mais rápido
const MAX_CHUNK = 350;

function markdownToChunks(markdown) {
  const paragraphs = [];
  let current = [];
  let inCode = false;
  let inTable = false;

  const flush = () => {
    const text = current.join(' ').trim();
    if (text) paragraphs.push(text);
    current = [];
  };

  for (const raw of markdown.split(/\r?\n/)) {
    const line = raw.trim();

    if (/^(```|~~~)/.test(line)) {
      flush();
      if (!inCode) paragraphs.push('Bloco de código omitido.');
      inCode = !inCode;
      continue;
    }
    if (inCode) continue;

    if (/^\|.*\|$/.test(line)) {
      if (!inTable) {
        flush();
        paragraphs.push('Tabela omitida.');
      }
      inTable = true;
      continue;
    }
    inTable = false;

    if (!line || /^(-{3,}|\*{3,}|_{3,})$/.test(line)) {
      flush();
      continue;
    }

    // título e item de lista ficam separados, para a voz pausar
    const standalone = /^(#{1,6}|[-*+]|\d+[.)])\s/.test(line);
    if (standalone) flush();
    current.push(cleanLine(line));
    if (standalone) flush();
  }
  flush();

  return paragraphs.flatMap(split).map((t) => (/[.!?;:]$/.test(t) ? t : `${t}.`));
}

function cleanLine(line) {
  // separo o código entre crases antes, senão "<id>" some como tag HTML e "_" vira itálico
  const codes = [];
  const text = line.replace(/`([^`]*)`/g, (_, code) => {
    codes.push(code.replace(/_/g, ' ').replace(/[<>]/g, ''));
    return `\u0000${codes.length - 1}\u0000`;
  });

  return text
    .replace(/^(#{1,6}|>|[-*+]|\d+[.)])\s+/, '')
    .replace(/<!--.*?-->|<[^>]+>/g, '')
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/https?:\/\/\S+/g, 'link')
    .replace(/(\*\*|__|\*|_|~~)(?=\S)(.+?)(?<=\S)\1/g, '$2')
    .replace(/\u0000(\d+)\u0000/g, (_, i) => codes[i])
    .replace(/\p{Extended_Pictographic}\uFE0F?/gu, '')
    .replace(/\s*→\s*/g, ' para ')
    .replace(/\s*[—–]\s*/g, ', ')
    .replace(/\s+/g, ' ')
    .trim();
}

// Quebra por frase quando o parágrafo passa do limite
function split(text) {
  if (text.length <= MAX_CHUNK) return [text];
  const chunks = [];
  let buffer = '';
  for (const sentence of text.match(/.+?(?:[.!?;:](?=\s)|$)\s*/g)) {
    if (buffer && (buffer + sentence).length > MAX_CHUNK) {
      chunks.push(buffer.trim());
      buffer = '';
    }
    buffer += sentence;
  }
  if (buffer.trim()) chunks.push(buffer.trim());
  return chunks;
}

module.exports = { markdownToChunks };
