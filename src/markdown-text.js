'use strict';

// Tamanho máximo de cada trecho enviado ao Piper; trechos curtos fazem o áudio começar mais rápido
const MAX_CHUNK_LENGTH = 350;

/**
 * Converte markdown em frases faladas, sem a sintaxe (títulos, links, código, tabelas).
 * @param {string} markdown texto markdown bruto
 * @returns {string[]} trechos prontos para o Piper, um por linha
 */
function markdownToChunks(markdown) {
  const lines = markdown.replace(/\r\n?/g, '\n').split('\n');
  const paragraphs = [];
  let current = [];
  let inCodeBlock = false;
  let inTable = false;

  // Fecha o parágrafo atual e guarda o texto limpo
  const flush = () => {
    const text = current.join(' ').trim();
    if (text) paragraphs.push(text);
    current = [];
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();

    // Bloco de código: anuncia uma vez e pula o conteúdo
    if (/^(```|~~~)/.test(line)) {
      flush();
      if (!inCodeBlock) paragraphs.push('Bloco de código omitido.');
      inCodeBlock = !inCodeBlock;
      continue;
    }
    if (inCodeBlock) continue;

    // Tabela: anuncia uma vez e pula as linhas
    if (/^\|.*\|$/.test(line)) {
      if (!inTable) {
        flush();
        paragraphs.push('Tabela omitida.');
        inTable = true;
      }
      continue;
    }
    inTable = false;

    // Linha vazia ou separador fecha o parágrafo
    if (!line || /^(-{3,}|\*{3,}|_{3,})$/.test(line)) {
      flush();
      continue;
    }

    // Título e item de lista viram parágrafo próprio
    if (/^#{1,6}\s/.test(line) || /^([-*+]|\d+[.)])\s/.test(line)) {
      flush();
      current.push(cleanInline(line));
      flush();
      continue;
    }

    current.push(cleanInline(line));
  }
  flush();

  return paragraphs.flatMap(splitLongText).map(ensureEnding);
}

/**
 * Remove a marcação dentro da linha e troca símbolos por palavras.
 * @param {string} line linha markdown
 * @returns {string} texto limpo
 */
function cleanInline(line) {
  // Código entre crases é protegido antes, para não perder <id> nem os sublinhados dos nomes
  const codes = [];
  const protectedLine = line.replace(/`([^`]*)`/g, (_, code) => {
    codes.push(code.replace(/_/g, ' ').replace(/[<>]/g, ''));
    return `\u0000${codes.length - 1}\u0000`;
  });
  return protectedLine
    .replace(/^#{1,6}\s+/, '')
    .replace(/^>\s?/, '')
    .replace(/^([-*+]|\d+[.)])\s+/, '')
    .replace(/<!--.*?-->/g, '')
    .replace(/<[^>]+>/g, '')
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/https?:\/\/\S+/g, 'link')
    .replace(/(\*\*|__|\*|_|~~)(?=\S)(.+?)(?<=\S)\1/g, '$2')
    .replace(/\u0000(\d+)\u0000/g, (_, index) => codes[Number(index)])
    .replace(/[⚠️✅❌🔴🟢🟡]/gu, '')
    .replace(/\s*→\s*/g, ' para ')
    .replace(/\s*[—–]\s*/g, ', ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Quebra texto longo em frases, respeitando o limite de tamanho.
 * @param {string} text parágrafo limpo
 * @returns {string[]} trechos
 */
function splitLongText(text) {
  if (text.length <= MAX_CHUNK_LENGTH) return [text];
  const sentences = text.match(/.+?(?:[.!?;:](?=\s)|$)\s*/g) || [text];
  const chunks = [];
  let buffer = '';
  for (const sentence of sentences) {
    if ((buffer + sentence).length > MAX_CHUNK_LENGTH && buffer) {
      chunks.push(buffer.trim());
      buffer = '';
    }
    buffer += sentence;
  }
  if (buffer.trim()) chunks.push(buffer.trim());
  return chunks;
}

// Garante pontuação final, para a voz fazer a pausa entre trechos
function ensureEnding(text) {
  return /[.!?;:]$/.test(text) ? text : `${text}.`;
}

module.exports = { markdownToChunks, cleanInline };
