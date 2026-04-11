'use strict';

const fs = require('fs');
const path = require('path');
const Anthropic = require('@anthropic-ai/sdk');

const DATA_FILE = path.join(__dirname, '../data/thoughts.json');

// ── Storage helpers ──────────────────────────────────────────────────────────

function readThoughts() {
  try {
    if (!fs.existsSync(DATA_FILE)) return [];
    return JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
  } catch (_) {
    return [];
  }
}

function writeThoughts(thoughts) {
  const dir = path.dirname(DATA_FILE);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(DATA_FILE, JSON.stringify(thoughts, null, 2));
}

function generateId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 11);
}

// ── Route: serve the SPA page ────────────────────────────────────────────────

exports.page = function (req, res) {
  res.sendfile(path.join(__dirname, '../public/thoughts.html'));
};

// ── Route: list thoughts ─────────────────────────────────────────────────────

exports.list = function (req, res) {
  res.json(readThoughts());
};

// ── Route: create thought ────────────────────────────────────────────────────

exports.create = function (req, res) {
  const content = ((req.body && req.body.content) || '').trim();
  if (!content) return res.json({ error: 'Content required' });

  const thoughts = readThoughts();
  const thought = { id: generateId(), content, createdAt: new Date().toISOString() };
  thoughts.unshift(thought);
  writeThoughts(thoughts);
  res.json(thought);
};

// ── Route: delete thought ────────────────────────────────────────────────────

exports.remove = function (req, res) {
  const thoughts = readThoughts();
  const filtered = thoughts.filter(t => t.id !== req.params.id);
  if (filtered.length === thoughts.length) return res.json({ error: 'Not found' });
  writeThoughts(filtered);
  res.json({ ok: true });
};

// ── Shared Anthropic client ──────────────────────────────────────────────────

function getClient() {
  return new Anthropic(); // reads ANTHROPIC_API_KEY from env
}

// ── Route: find connections (AI) ─────────────────────────────────────────────

exports.connect = function (req, res) {
  const thoughts = readThoughts();

  if (thoughts.length < 2) {
    return res.json({ connections: [], message: 'Need at least 2 thoughts' });
  }

  const client = getClient();
  const subset = thoughts.slice(0, 30);
  const numbered = subset.map((t, i) => `[${i + 1}] ${t.content}`).join('\n');

  client.messages.create({
    model: 'claude-opus-4-6',
    max_tokens: 1500,
    system: [
      {
        type: 'text',
        text: [
          'You are an insightful analyst who finds non-obvious, thought-provoking connections between ideas.',
          'You look for deep conceptual links, structural similarities, unexpected patterns, and generative',
          'tensions — not surface-level thematic overlap. Your connections should surprise and illuminate.',
          'Always respond with valid JSON only, no prose before or after.',
        ].join(' '),
        cache_control: { type: 'ephemeral' },
      },
    ],
    messages: [
      {
        role: 'user',
        content:
          `Here are my thoughts:\n\n${numbered}\n\n` +
          'Find 3–5 of the most interesting and non-obvious connections between these thoughts. ' +
          'Focus on links that reveal something new or could lead somewhere generative. ' +
          'Return ONLY a JSON array:\n' +
          '[{"thought_ids": [1, 3], "connection": "explanation of the conceptual link", ' +
          '"insight": "why this matters or where it could lead"}]',
      },
    ],
  })
    .then(message => {
      try {
        const text = message.content[0].text;
        const m = text.match(/\[[\s\S]*\]/);
        const connections = m ? JSON.parse(m[0]) : [];
        res.json({ connections });
      } catch (_) {
        res.json({ connections: [], error: 'Parse error' });
      }
    })
    .catch(err => {
      console.error('thoughts/connect error:', err.message);
      res.json({ error: err.message });
    });
};

// ── Route: inspire (AI) ──────────────────────────────────────────────────────

exports.inspire = function (req, res) {
  const thoughts = readThoughts();

  if (thoughts.length === 0) {
    return res.json({ sparks: ['Start by capturing your first thought!'] });
  }

  const client = getClient();
  const subset = thoughts.slice(0, 20);
  const bullets = subset.map(t => `• ${t.content}`).join('\n');

  client.messages.create({
    model: 'claude-opus-4-6',
    max_tokens: 1000,
    system: [
      {
        type: 'text',
        text: [
          'You are a creative intellectual muse who generates surprising, generative ideas that build on',
          'existing thinking. You notice gaps, latent patterns, productive contradictions, and unnamed',
          'themes. Your sparks are specific to what the person actually wrote — never generic.',
          'Always respond with valid JSON only, no prose before or after.',
        ].join(' '),
        cache_control: { type: 'ephemeral' },
      },
    ],
    messages: [
      {
        role: 'user',
        content:
          `Here are my thoughts:\n\n${bullets}\n\n` +
          'Based on the patterns, themes, and gaps you notice, generate 4 ideas, questions, or ' +
          'provocations that could take my thinking somewhere new. Reference actual themes from my notes. ' +
          'Return ONLY a JSON array of strings.',
      },
    ],
  })
    .then(message => {
      try {
        const text = message.content[0].text;
        const m = text.match(/\[[\s\S]*\]/);
        const sparks = m ? JSON.parse(m[0]) : [];
        res.json({ sparks });
      } catch (_) {
        res.json({ sparks: [], error: 'Parse error' });
      }
    })
    .catch(err => {
      console.error('thoughts/inspire error:', err.message);
      res.json({ error: err.message });
    });
};
