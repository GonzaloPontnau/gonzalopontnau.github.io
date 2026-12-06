import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import test from 'node:test';
import { parse } from 'parse5';
import { detailsFor, readPortfolio } from '../api/_portfolio-context.mjs';
import { createPortfolioChat } from '../api/_chat-handler.mjs';
import { buildPortfolioPrompt } from '../api/_chat-prompt.mjs';
import { publicAction } from '../assets/js/portfolio-chat-actions.mjs';
import route from '../api/portfolio-chat.mjs';

const url = 'https://gonzalopontnau.vercel.app/api/portfolio-chat';
const vercelOrigin = new URL(url).origin;
const githubOrigin = 'https://gonzalopontnau.github.io';
const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const facts = readPortfolio(html);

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
const groqReply = (answer, plan = {}) => Response.json({
  choices: [{ message: { content: JSON.stringify({
    answer, mode: 'answer', language: 'es', actions: [], scrollTo: 'none', readMore: [], ...plan
  }), reasoning: 'not returned' } }]
});

test('packages index.html with the Vercel route and keeps the site fallback outside /api', () => {
  assert.equal(typeof route.fetch, 'function');
  const config = JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url)));
  assert.equal(config.functions['api/portfolio-chat.mjs'].includeFiles, 'index.html');
  const fallback = new RegExp('^' + config.rewrites[0].source + '$');
  assert(fallback.test('/'));
  assert(!fallback.test('/api/portfolio-chat'));
});

test('uses all public topics without mixing production evidence, company work, and methodology', () => {
  const { text, actions } = facts;
  for (const marker of [
    'Applied AI Engineer', 'entender el problema del cliente', 'coordinar equipos', 'Supervisión humana',
    'Forward Deployed Engineer', 'AI Engineer Intern', 'Outlier', 'Claude Cowork y Artifacts',
    'prácticas de PMI/PMBOK', 'Proxmox VE', 'calidad de respuesta', 'TenderCortex', 'GymAI',
    'Money Manager', 'Visualizador de Precios de Criptomonedas', 'Notes App', 'Sistema Operativo Distribuido en Go',
    'Universidad Tecnológica Nacional', 'Model Context Protocol: Advanced Topics', 'Introduction to Agent Skills',
    'Digital House', 'Gonzalo Martín Pontnau', 'Buenos Aires, Argentina', 'Enviar mensaje'
  ]) assert(text.includes(marker), marker);
  const abb = text.match(/### ABB #[^\n]+\n([\s\S]+?)(?=\n### )/)[1];
  assert.match(abb, /\[Evidencia confirmada de producción\].*código que llega a producción/);
  assert.match(abb, /\[Alcance del prototipo; no demuestra producción\].*FastAPI.*Docker Compose.*datos e inferencia simulados.*Proxmox VE.*vLLM.*diseño de despliegue/);
  assert.doesNotMatch(abb, /\[Evidencia confirmada de producción\].*(?:Proxmox|vLLM)|máquinas virtuales/i);
  assert.doesNotMatch(abb, /Claude Cowork|modelo de recompensa|NVIDIA|\b(?:RTX|RX)\s*\d{4}/i);
  assert.doesNotMatch(text, /mailto:|@gmail\.com|EmailJS|GROQ_API_KEY|Preguntá por Gonzalo/);
  assert.equal(actions.get('contact-form').kind, 'section');
  assert.equal(actions.get('email').kind, 'email');
});

test('indexes public additions and reads changed destinations from the original markup, excluding hidden content and scripts', () => {
  const fixture = '<section id="nuevo" data-gonzai-section data-gonzai-label="Nuevo" data-gonzai-label-en="New">' +
    '<p>Nota pública<span hidden> texto oculto</span><script>Do Not Include</script></p>' +
    '<a data-gonzai-link="nuevo-perfil" data-gonzai-label="Ver perfil" data-gonzai-label-en="View profile" ' +
    'href="https://example.invalid/perfil">Perfil</a>' +
    '<a data-gonzai-link="old" data-gonzai-label="Anterior" data-gonzai-label-en="Old" ' +
    'href="https://example.invalid/old" hidden>Hidden link</a></section>';
  const parsed = readPortfolio(fixture);
  assert.match(parsed.text, /### Nuevo #nuevo\nNota pública/);
  assert.doesNotMatch(parsed.text, /Do Not Include|texto oculto|Hidden link/);
  assert.equal(parsed.actions.get('nuevo-perfil').href, 'https://example.invalid/perfil');
  assert(!parsed.actions.has('old'));
  assert.equal(readPortfolio(fixture.replace('/perfil', '/nuevo')).actions.get('nuevo-perfil').href,
    'https://example.invalid/nuevo');
});

test('catalog covers every published actionable href, excluding duplicates and the CV menu toggle', () => {
  const key = (href) => href?.replace('://www.linkedin.com/', '://linkedin.com/').replace(/\/$/, '');
  const known = new Set([...facts.actions.values()].map((action) => key(action.href)));
  function* anchors(node) {
    if (node.tagName === 'a') yield node.attrs.find((attr) => attr.name === 'href')?.value;
    for (const child of node.childNodes || []) yield* anchors(child);
  }
  for (const href of anchors(parse(html))) {
    if (!href || href === '#') continue;
    const comparable = href.startsWith('./assets/') ? new URL(href, vercelOrigin).pathname :
      href.startsWith('https://') ? new URL(href).href : href;
    assert(known.has(key(comparable)), href);
  }
  for (const action of facts.actions.values()) {
    if (action.kind !== 'download') continue;
    const bytes = readFileSync(new URL('..' + action.href, import.meta.url));
    assert.equal(bytes.subarray(0, 5).toString(), '%PDF-', action.href);
  }
});

test('only normalizes destinations from supported public types', () => {
  const base = { id: 'documento', es: 'Ver documento', en: 'View document' };
  assert.equal(publicAction({ ...base, href: './assets/images/un documento.pdf' }).href,
    '/assets/images/un%20documento.pdf');
  assert.equal(publicAction({ ...base }).href, '#documento');
  for (const href of [
    '//example.invalid/path', 'http://example.invalid', 'data:text/plain,example', './assets/images/example.txt',
    './assets/images/../example.pdf', 'mailto:hello@example.invalid?subject=Extra'
  ]) assert.equal(publicAction({ ...base, href }), null, href);
});

test('calls GPT-OSS once per question with a stable shared prompt and forwards only known history IDs', async () => {
  const cases = [
    { question: 'Cual es el perfil de linkedin', expected: 'linkedin' },
    { question: 'Could you send me the English version for a recruiter?', expected: 'cv-en' }
  ];
  let calls = 0;
  const chat = makeChat({
    fetcher: async (target, options) => {
      const testCase = cases[calls++];
      assert.equal(target, 'https://api.groq.com/openai/v1/chat/completions');
      assert.equal(options.headers.Authorization, 'Bearer unit-test-secret');
      assert.doesNotMatch(options.body, /unit-test-secret|GROQ_API_KEY/);
      const body = JSON.parse(options.body);
      assert.equal(body.model, 'openai/gpt-oss-20b');
      assert.equal(body.include_reasoning, false);
      assert(body.max_completion_tokens <= 1000);
      assert.deepEqual(body.messages.map((message) => message.role), ['system', 'user']);
      assert.equal(body.messages[0].content, buildPortfolioPrompt(facts));
      assert.match(body.messages[0].content, /distinguí el prototipo simulado/);
      assert(body.messages[0].content.length < facts.text.length, 'Catalog and summaries should not repeat every full card');
      const visitorInput = JSON.parse(body.messages[1].content);
      assert.equal(visitorInput.question, testCase.question);
      assert.equal(visitorInput.pageLanguage, 'es');
      assert.equal(visitorInput.readingAgain, false);
      assert.deepEqual(visitorInput.history[0], {
        question: '¿Dónde está su perfil completo?', answer: 'Acá tenés el perfil y ambos PDF.',
        language: 'es', actions: ['cv-es', 'cv-en', 'linkedin']
      });
      const { strict, schema } = body.response_format.json_schema;
      assert.equal(strict, true);
      assert.equal(schema.additionalProperties, false);
      assert(facts.actions.size > 30);
      assert.deepEqual(schema.properties.actions.items.enum, [...facts.actions.keys()]);
      assert(schema.properties.scrollTo.enum.includes('contact'));
      assert(!schema.properties.scrollTo.enum.includes('linkedin'));
      return groqReply('', {
        mode: 'delivery', actions: [testCase.expected], language: 'es'
      });
    }
  });
  for (const entry of cases) {
    const response = await chat(request({
      question: entry.question, language: 'es', history: [{
        question: '¿Dónde está su perfil completo?', answer: 'Acá tenés el perfil y ambos PDF.',
        language: 'es', actions: ['cv-es', 'cv-en', 'linkedin', 'no-publicado']
      }]
    }));
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('Cache-Control'), 'no-store');
    const data = await response.json();
    assert.deepEqual(data.actions, [entry.expected]);
    assert.equal(data.language, entry.expected === 'cv-en' ? 'en' : 'es');
    assert.equal(data.scrollTo, null);
  }
  assert.equal(calls, cases.length);
});

test('looks up details anywhere in the full corpus without dropping topics or turning ranking into intent rules', () => {
  assert.equal(facts.topics.size, [...facts.actions.values()].filter(action => action.kind === 'section').length);
  for (const id of facts.topics.keys()) assert(facts.directory.includes(id), id);
  const registry = buildPortfolioPrompt(facts);
  assert.match(registry, /Introduc|Agent Skills/);
  assert.match(registry, /certificado de Agent Skills/);
  assert.match(registry, /Visualizador de criptomonedas/);
  assert.match(detailsFor(facts, { question: 'What did Gonzalo use Proxmox VE for at ABB?' }), /Proxmox VE, GPU y vLLM quedaron como parte del diseño de despliegue/);
  assert.match(detailsFor(facts, { question: 'detalle del curso de Go', readMore: ['digital-house-go'] }), /Panic\/Recover/);
  const cowork = detailsFor(facts, { question: '¿Qué hace Gonzalo con prototipos en Claude Cowork y qué pasa si funcionan?' });
  assert.match(cowork, /^### spinlab-engineer/);
  assert.match(cowork, /Uso Claude Cowork y Artifacts.*llevo la solución a producción/);
  assert.doesNotMatch(cowork, /### notes-app|### agent-skills-certificate/);
});

test('lets the model read exact public cards once, without accepting additional or unregistered lookups', async () => {
  const sent = [];
  const chat = makeChat({ fetcher: async (target, options) => {
    const { messages } = JSON.parse(options.body);
    const input = JSON.parse(messages[1].content);
    sent.push(input);
    if (!input.readingAgain) return groqReply('', {
      mode: 'lookup', readMore: ['not-registered', 'digital-house-go', 'mcp-certificate', 'gym-ai']
    });
    return groqReply('[[SERIO]] Vio recuperación de errores en Go.', { scrollTo: 'digital-house-go' });
  } });
  const response = await chat(request({ question: 'Me interesa entender qué vio sobre recuperación' }));
  assert.equal(response.status, 200);
  assert.equal(sent.length, 2);
  assert.match(sent[1].evidence, /Panic\/Recover/);
  assert.match(sent[1].evidence, /mcp-certificate/);
  assert.doesNotMatch(sent[1].evidence, /not-registered|gym-ai/);
  assert.equal((await response.json()).scrollTo, 'digital-house-go');
});

test('localizes a link delivery to the conversation, not the language of the requested PDF', async () => {
  const chat = makeChat({ fetcher: async () => groqReply('', {
    mode: 'delivery', language: 'en', actions: ['cv-en'], scrollTo: 'portfolio-top'
  }) });
  const first = await chat(request({
    question: 'Solo el que puedo pasar a un recruiter que no entiende español',
    history: [{ question: '¿Dónde descargo el perfil completo?', answer: 'Acá tenés.', actions: ['cv-es','cv-en','linkedin'], language: 'es' }]
  }));
  assert.deepEqual(await first.json(), { answer: 'Acá tenés.', language: 'es', actions: ['cv-en'], scrollTo: null });
  const second = await chat(request({ question: 'Can you send me the English résumé?' }));
  assert.deepEqual(await second.json(), { answer: 'Here you go.', language: 'en', actions: ['cv-en'], scrollTo: null });
});

test('visits Contact after the model resolves an email-only request, unless the visitor wants to stay', async () => {
  for (const position of ['none', 'stay']) {
    const chat = makeChat({ fetcher: async () => groqReply('', {
      mode: 'delivery', actions: ['email'], scrollTo: position
    }) });
    const response = await chat(request({ question: '¿Por qué medio le puedo escribir a Gonzalo por una propuesta?' }));
    const result = await response.json();
    assert.deepEqual(result.actions, position === 'stay' ? ['email'] : ['email', 'contact']);
    assert.equal(result.scrollTo, position === 'stay' ? null : 'contact');
  }
  const guided = makeChat({ fetcher: async () => groqReply('', {
    mode: 'delivery', actions: ['email', 'contact'], scrollTo: 'stay'
  }) });
  const contact = await guided(request({ question: '¿Por qué medio le puedo escribir a Gonzalo por una propuesta?' }));
  assert.deepEqual(await contact.json(), {
    answer: 'Acá tenés el correo de Gonzalo.', language: 'es', actions: ['email', 'contact'], scrollTo: 'contact'
  });
});

test('adds a repeatable link to the chosen section and rejects unknown or external automatic destinations', async () => {
  const chat = makeChat({ fetcher: async () => groqReply('[[SERIO]] Acá está.', {
    actions: ['email', 'email', 'outside-the-portfolio'], scrollTo: 'contact'
  }) });
  const response = await chat(request({ question: '¿Por dónde puedo hablar con él?' }));
  assert.deepEqual(await response.json(), {
    answer: 'Acá está.', language: 'es', actions: ['email', 'contact'], scrollTo: 'contact'
  });
  const external = makeChat({ fetcher: async () => groqReply('[[SERIO]] Acá está: https://example.invalid/example', {
    actions: ['linkedin'], scrollTo: 'linkedin'
  }) });
  const result = await external(request({ question: '¿Hay un link directo al perfil?' }));
  assert.deepEqual(await result.json(), {
    answer: 'Acá está:', language: 'es', actions: ['linkedin'], scrollTo: null
  });
});

test('filters absent action IDs, rejects malformed or truncated model replies, and never executes model text', async () => {
  const chat = makeChat({ fetcher: async () => groqReply('[[SERIO]] Está en [el portfolio](https://example.invalid).', {
    actions: ['not-in-catalog'], scrollTo: 'another-page'
  }) });
  const response = await chat(request({ question: '¿Dónde está?' }));
  assert.deepEqual(await response.json(), { answer: 'Está en el portfolio.', language: 'es', actions: [], scrollTo: null });
  for (const choice of [
    { message: { content: 'Not a JSON object' } },
    { finish_reason: 'length', message: { content: '{"answer":"incomplete"}' } }
  ]) {
    const unavailable = makeChat({ fetcher: async () => Response.json({ choices: [choice] }) });
    const result = await unavailable(request());
    assert.equal(result.status, 502);
    assert.deepEqual(await result.json(), { error: 'invalid_agent_reply' });
  }
});

test('keeps the old clients working while retaining two bounded conversation turns', async () => {
  const chat = makeChat({ fetcher: async (target, options) => {
    const { messages } = JSON.parse(options.body);
    assert.deepEqual(JSON.parse(messages[1].content).history, [{
      question: '¿Qué hizo Gonzalo en ABB?', answer: '', language: 'es', actions: []
    }]);
    return groqReply('Trabajó con modelos locales.');
  } });
  const result = await chat(request({ question: '¿Y cómo evaluó modelos?', previousQuestions: ['¿Qué hizo Gonzalo en ABB?'] }));
  assert.equal(result.status, 200);
});

test('interleaves a single GonzAI aside after the direct answer', async () => {
  const first = 'Gonzalo comparó modelos con los mismos casos de negocio.';
  const detail = 'Observó su calidad de respuesta, latencia y uso de memoria de GPU.';
  const chat = makeChat({ fetcher: async () => groqReply(first + ' ' + detail) });
  const response = await chat(request({ question: '¿Cómo hacía benchmarks en ABB?' }));
  const { answer } = await response.json();
  assert.equal(response.status, 200);
  assert(answer.startsWith(first + ' '));
  assert(answer.endsWith(' ' + detail));
  const aside = answer.slice(first.length, -detail.length).trim();
  assert.match(aside, /oficina de prensa/);
  assert.match(aside, /mejor nombre|flecha para arriba/);
  assert.doesNotMatch(aside, /\[\[|Gonzalo comparó/);
});

test('keeps complete Markdown tables, emphasis and lists before appending the aside', async () => {
  const markdown = '### **Comparación**\n\n| Empresa | Enfoque |\n| --- | --- |\n| ABB | Inferencia |\n| Spinlab | Agentes |\n\n- *Pruebas* en ambos casos.';
  const chat = makeChat({ fetcher: async (target, options) => {
    const { messages } = JSON.parse(options.body);
    assert.match(messages[0].content, /tablas Markdown con encabezado/);
    assert.match(messages[0].content, /CVs no es CSV/);
    return groqReply(markdown);
  } });
  const result = await chat(request({ question: 'Compará ABB y Spinlab en una tabla' }));
  assert.equal(result.status, 200);
  const { answer } = await result.json();
  assert(answer.startsWith(markdown + '\n\n'));
  assert.match(answer.slice(markdown.length), /sinergia|demo/);
});

test('keeps sensitive and link-only responses free of jokes', async () => {
  const salaryAnswer = 'Gonzalo no publica su expectativa salarial en el portfolio.';
  const salary = makeChat({ fetcher: async () => groqReply(salaryAnswer) });
  const result = await salary(request({ question: '¿Cuánto sueldo espera Gonzalo?' }));
  assert.equal((await result.json()).answer, salaryAnswer);

  const seriousAnswer = 'Here is the English résumé.';
  const serious = makeChat({ fetcher: async () => groqReply('[[SERIO]] ' + seriousAnswer, {
    language: 'en', actions: ['cv-en']
  }) });
  const response = await serious(request({ question: 'Could I have the English PDF?' }));
  assert.deepEqual(await response.json(), {
    answer: seriousAnswer, language: 'en', actions: ['cv-en'], scrollTo: null
  });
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

test('rejects invalid methods, oversized or invalid bodies, and unbounded history before calling Groq', async () => {
  const chat = makeChat();
  assert.equal((await chat(request(undefined, { method: 'GET' }))).status, 405);
  assert.equal((await chat(request(undefined, { contentType: 'text/plain' }))).status, 415);
  for (const data of [
    { question: ' ' }, { question: 'a'.repeat(601) }, { question: 'Hola', previousQuestions: ['a', 'b', 'c'] },
    { question: 'Hola', history: [null] }, { question: 'Hola', language: 'fr' },
    { question: 'Hola', history: [{ question: 'Previo', answer: 'a'.repeat(241), actions: [], language: 'es' }] }
  ]) assert.equal((await chat(request(data))).status, 400, JSON.stringify(data).slice(0, 64));
  assert.equal((await chat(request({ question: 'a'.repeat(9000) }))).status, 413);
});

test('reports missing configuration and provider saturation without trying another model', async () => {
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
  assert.deepEqual(await limited.json(), { error: 'groq_limit' });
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

test('passes repeated questions from the same visitor to the provider without an app quota', async () => {
  let providerCalls = 0;
  const chat = makeChat({
    fetcher: async () => {
      providerCalls++;
      return groqReply('Hola');
    }
  });
  for (let index = 0; index < 15; index++) {
    const response = await chat(request(undefined, { ip: '192.0.2.1' }));
    assert.equal(response.status, 200, 'question ' + (index + 1));
    assert.equal(response.headers.has('Retry-After'), false);
  }
  assert.equal(providerCalls, 15);
});
