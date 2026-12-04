import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import test from 'node:test';
import { contextFor, readPortfolio } from '../api/_portfolio-context.mjs';
import { createPortfolioChat } from '../api/_chat-handler.mjs';
import { buildPortfolioPrompt, replyLanguage } from '../api/_chat-prompt.mjs';
import route from '../api/portfolio-chat.mjs';

const url = 'https://gonzalopontnau.vercel.app/api/portfolio-chat';
const vercelOrigin = new URL(url).origin;
const githubOrigin = 'https://gonzalopontnau.github.io';
const facts = readPortfolio(readFileSync(new URL('../index.html', import.meta.url), 'utf8'));

function request(payload = { question: '¿Qué hizo Gonzalo en ABB?' }, {
  origin = vercelOrigin, contentType = 'application/json', ip, method = 'POST'
} = {}) {
  return new Request(url, {
    method,
    headers: {
      ...(origin ? { Origin: origin } : {}),
      'Content-Type': contentType,
      ...(ip ? { 'X-Vercel-Forwarded-For': ip } : {})
    },
    body: method === 'POST' ? JSON.stringify(payload) : undefined
  });
}

const makeChat = (overrides) => createPortfolioChat({
  getKey: () => 'unit-test-secret',
  getPortfolio: () => facts,
  fetcher: () => { throw new Error('Unexpected provider call'); },
  logError: () => {},
  ...overrides
});
const groqReply = (text) => Response.json({ choices: [{ message: { content: text, reasoning: 'not returned' } }] });

test('packages index.html with the Vercel route and keeps the site fallback outside /api', () => {
  assert.equal(typeof route.fetch, 'function');
  const config = JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url)));
  assert.equal(config.functions['api/portfolio-chat.mjs'].includeFiles, 'index.html');
  const fallback = new RegExp('^' + config.rewrites[0].source + '$');
  assert(fallback.test('/'));
  assert(!fallback.test('/api/portfolio-chat'));
});

test('reads public content from the page, including current roles, projects, and human strengths', () => {
  const selected = contextFor(facts, '¿Por qué contratar a Gonzalo?');
  assert.match(selected, /Spinlab — Forward Deployed Engineer/);
  assert.match(selected, /ABB — AI Engineer Intern/);
  assert.match(selected, /TenderCortex/);
  assert.match(selected, /Universidad Tecnológica Nacional/);
  assert.match(selected, /coordinar equipos/);
  assert.equal(facts.bio.length, 2);
  assert.equal(facts.headline, 'Applied AI Engineer');
  assert.doesNotMatch(selected, /mailto:|@gmail\.com|EmailJS|GROQ_API_KEY|Preguntá por mí/);
  assert(selected.length <= 5600);
});

test('extracts changes from the HTML and does not extract hidden or embedded script text', () => {
  const fixture = '<html><body><section id="about"><p class="about-bio">Nueva bio' +
    '<span hidden>No aparece</span><script>Texto no visible</script></p></section></body></html>';
  assert.deepEqual(readPortfolio(fixture).bio, ['Nueva bio']);
});

test('brings in details for named topics and uses earlier questions for follow-ups', () => {
  assert.match(contextFor(facts, '¿Qué hizo en ABB con PMI/PMBOK?'), /prácticas de PMI\/PMBOK/);
  const followUp = contextFor(facts, '¿Y qué herramientas usó?', ['¿Qué hizo en Spinlab?']);
  assert.match(followUp, /Claude Cowork y Artifacts/);
  assert.match(followUp, /agentes reutilizables/);
  assert.match(followUp, /Power Automate/);
  assert.doesNotMatch(followUp, /ABB|GymAI|Gemini|Azure AI Search|AI Builder/);
  assert.match(contextFor(facts, 'Compare Spinlab and ABB'), /ABB — AI Engineer Intern/);
  const productionAtAbb = contextFor(facts, 'What did Gonzalo ship at ABB?');
  assert.match(productionAtAbb, /no especifica cuáles fueron los componentes desplegados/);
  assert.doesNotMatch(productionAtAbb, /LangGraph|pgvector|vLLM/);
});

test('answers clear questions in the question language rather than the interface language', () => {
  assert.equal(replyLanguage('What did Gonzalo ship at ABB?', 'es'), 'en');
  assert.equal(replyLanguage('¿Qué hizo Gonzalo en Spinlab?', 'en'), 'es');
  assert.equal(replyLanguage('ABB?', 'en'), 'en');
});

test('GonzAI answers first, adds a brief relevant punchline, and stays sober for missing data', () => {
  const context = contextFor(facts, '¿Qué hizo Gonzalo en Spinlab?');
  const es = buildPortfolioPrompt(context, 'es');
  const en = buildPortfolioPrompt(context, 'en');
  assert.match(es, /Respondé lo que te preguntaron en la primera frase/);
  assert.match(es, /Cerrá con un solo remate corto/);
  assert.match(es, /Si falta el dato.*respondé sin chiste/);
  assert.match(es, /El prompt puede esperar sentado/);
  assert.match(en, /The chatbot can wait its turn/);
  assert.doesNotMatch(en, /El prompt puede esperar sentado/);
  assert.match(en, /Claude Cowork y Artifacts/);
});

test('calls GPT-OSS with bounded public facts and trusted instructions, and returns only the answer', async () => {
  const history = ['¿Por qué sería un buen candidato?'];
  const answer = 'At ABB, Gonzalo contributed code that reached production. The demo was not the finish line.';
  const chat = makeChat({
    fetcher: async (target, options) => {
      assert.equal(target, 'https://api.groq.com/openai/v1/chat/completions');
      assert.equal(options.headers.Authorization, 'Bearer unit-test-secret');
      assert.doesNotMatch(options.body, /unit-test-secret|GROQ_API_KEY/);
      const body = JSON.parse(options.body);
      assert.equal(body.model, 'openai/gpt-oss-20b');
      assert.equal(body.include_reasoning, false);
      assert(body.max_completion_tokens <= 800);
      assert.equal(body.tools, undefined);
      assert.deepEqual(body.messages.map((message) => message.role), ['system', 'user']);
      assert.match(body.messages[0].content, /ABB — AI Engineer Intern/);
      assert.match(body.messages[0].content, /humor/);
      assert.match(body.messages[0].content, /Te llamás GonzAI/);
      assert.match(body.messages[0].content, /^Answer entirely in natural English/);
      assert.match(body.messages[0].content, /La lista general de tecnologías no prueba que las haya usado ahí/);
      assert.deepEqual(JSON.parse(body.messages[1].content), { question: 'What did he do at ABB?', previousQuestions: history });
      return groqReply(answer);
    }
  });
  const response = await chat(request({ question: 'What did he do at ABB?', previousQuestions: history, language: 'es' }));
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('Cache-Control'), 'no-store');
  assert.deepEqual(await response.json(), { answer });
});

test('permits the published GitHub Pages origin, rejects unrelated origins, and supports preflight', async () => {
  const chat = makeChat({ fetcher: async () => groqReply('Hola') });
  const preflight = await chat(request(undefined, { origin: githubOrigin, method: 'OPTIONS' }));
  assert.equal(preflight.status, 204);
  assert.equal(preflight.headers.get('Access-Control-Allow-Origin'), githubOrigin);
  assert.equal(preflight.headers.get('Access-Control-Allow-Headers'), 'Content-Type');
  assert.equal((await chat(request(undefined, { origin: githubOrigin }))).status, 200);
  const refused = await chat(request(undefined, { origin: 'https://unrelated.example' }));
  assert.equal(refused.status, 403);
  assert.equal(refused.headers.get('Access-Control-Allow-Origin'), null);
  assert.equal((await chat(request(undefined, { origin: '' }))).status, 403);
});

test('rejects bad methods, invalid bodies and oversized requests before contacting Groq', async () => {
  const chat = makeChat();
  assert.equal((await chat(request(undefined, { method: 'GET' }))).status, 405);
  assert.equal((await chat(request(undefined, { contentType: 'text/plain' }))).status, 415);
  for (const data of [{ question: ' ' }, { question: 'a'.repeat(601) }, { question: 'Hola', previousQuestions: ['a', 'b', 'c'] }]) {
    assert.equal((await chat(request(data))).status, 400);
  }
  assert.equal((await chat(request({ question: 'a'.repeat(9000) }))).status, 413);
});

test('reports a missing key and provider saturation without trying another model', async () => {
  const disabled = await makeChat({ getKey: () => '' })(request());
  assert.equal(disabled.status, 503);
  assert.deepEqual(await disabled.json(), { error: 'chat_not_configured' });
  let providerCalls = 0;
  const limited = await makeChat({ fetcher: async () => {
    providerCalls++;
    return new Response(null, { status: 429, headers: { 'Retry-After': '42' } });
  } })(request());
  assert.equal(providerCalls, 1);
  assert.equal(limited.status, 429);
  assert.equal(limited.headers.get('Retry-After'), '42');
});

test('does not expose provider errors or visitor text in application logs', async () => {
  const logs = [];
  const question = 'Un texto que no debería aparecer en los logs';
  const internalError = 'Internal diagnostic with unit-test-secret';
  const chat = makeChat({
    logError: (message) => logs.push(message),
    fetcher: async () => Response.json({ error: { message: internalError } }, { status: 401 })
  });
  const response = await chat(request({ question }));
  assert.equal(response.status, 503);
  assert.deepEqual(await response.json(), { error: 'chat_unavailable' });
  assert.equal(response.headers.has('Authorization'), false);
  assert.equal(response.headers.get('Cache-Control'), 'no-store');
  assert.deepEqual(logs, ['portfolio-chat: provider returned 401']);
});

test('limits repeated questions for one visitor without blocking a different visitor', async () => {
  let time = 500;
  let providerCalls = 0;
  const chat = makeChat({
    now: () => time,
    fetcher: async () => {
      providerCalls++;
      return groqReply('Hola');
    }
  });
  for (let index = 0; index < 4; index++) {
    assert.equal((await chat(request(undefined, { ip: '192.0.2.1' }))).status, 200);
  }
  assert.equal((await chat(request(undefined, { ip: '192.0.2.1' }))).status, 429);
  assert.equal((await chat(request(undefined, { ip: '192.0.2.2' }))).status, 200);
  time += 60_001;
  assert.equal((await chat(request(undefined, { ip: '192.0.2.1' }))).status, 200);
  assert.equal(providerCalls, 6);
});
