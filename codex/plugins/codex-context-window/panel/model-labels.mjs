// Model label helpers from the Antigravity Context Window sidecar v3.0.0 (main.mjs).
export function formatModelLabel(model) {
  if (!model) return 'Unknown';
  return String(model)
    .replace(/^models\//i, '')
    .split('-')
    .map((word) => (word ? word[0].toUpperCase() + word.slice(1) : word))
    .join(' ');
}

export function inferModelFamily(modelOrLabel) {
  const model = String(modelOrLabel || '').toLowerCase();
  if (model.includes('gemini')) return 'Gemini';
  if (model.includes('claude')) return 'Claude';
  if (model.includes('gpt') || /\bo[134]\b/.test(model)) return 'GPT';
  return 'Other';
}
