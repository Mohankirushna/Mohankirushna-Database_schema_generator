// Ollama adapter (default live provider). Talks to a local Ollama server.
// Default endpoint http://localhost:11434. Ollama permits localhost browser origins.

export async function ollamaChat({ baseUrl, model, system, user }) {
  const url = (baseUrl || 'http://localhost:11434').replace(/\/$/, '') + '/api/chat';
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: model || 'llama3.1',
      stream: false,
      options: { temperature: 0.2 },
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: user },
      ],
    }),
  });
  if (!res.ok) throw new Error(`Ollama ${res.status}: ${await res.text()}`);
  const data = await res.json();
  return data.message?.content || '';
}

export async function ollamaPing(baseUrl) {
  const url = (baseUrl || 'http://localhost:11434').replace(/\/$/, '') + '/api/tags';
  const res = await fetch(url);
  return res.ok;
}
