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
  assert.equal(facts.bio.length, 3);
  assert.match(selected, /entender el problema del cliente/);
  assert.match(selected, /Construyo aplicaciones y agentes/);
  assert.match(selected, /El botón «CV» junto a los enlaces sociales abre un menú con PDF en español e inglés/);
  assert.equal(facts.headline, 'Applied AI Engineer');
  assert.doesNotMatch(selected, /mailto:|@gmail\.com|EmailJS|GROQ_API_KEY|Preguntá por Gonzalo/);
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
  assert.match(followUp, /agentes reutilizables/i);
  assert.match(followUp, /Power Automate/);
  assert.doesNotMatch(followUp, /ABB|GymAI|Gemini|Azure AI Search|AI Builder/);
  const spinlab = contextFor(facts, 'What did Gonzalo do at Spin Lab?');
  assert.match(spinlab, /equipos de negocio/);
  assert.match(spinlab, /prevención de pérdida de datos \(DLP\)/);
  assert.match(spinlab, /adaptar agentes, flujos y componentes/);
  assert.doesNotMatch(spinlab, /ABB|Proxmox/);
  assert.match(contextFor(facts, 'Compare Spinlab and ABB'), /ABB — AI Engineer Intern/);
});

test('finds the Azure and on-premises AI work, model tuning and business benchmarks in the ABB profile', () => {
  const abb = contextFor(facts, '¿Qué experiencia tiene Gonzalo en ABB?');
  assert.match(abb, /Azure OpenAI.*Azure AI Search.*búsqueda vectorial/);
  assert.match(abb, /Proxmox VE/);
  assert.match(abb, /arquitecturas de inferencia con GPU/);
  assert.match(abb, /modelos de pesos abiertos.*fine-tuning.*GPU unlock/);
  assert.match(abb, /benchmarks con los mismos casos de negocio.*latencia.*memoria de GPU.*consultas concurrentes/);
  assert.doesNotMatch(abb, /Claude Cowork|Spinlab|NVIDIA|\b(?:RTX|RX)\s*\d{4}/i);
  const benchmarks = contextFor(facts, '¿Cómo evalúa modelos en LLMOps con benchmarks?');
  assert.match(benchmarks, /benchmarks con los mismos casos de negocio/);
  assert.match(benchmarks, /calidad de respuesta/);
});

test('grounds ABB deployment answers in shipped code and production VMs without implying the prototype was deployed', () => {
  const productionAtAbb = contextFor(facts, 'What did Gonzalo ship at ABB?');
  assert.match(productionAtAbb, /código que llega a producción/);
  assert.match(productionAtAbb, /Proxmox VE y las llevamos a producción/);
  assert.match(productionAtAbb, /prototipo usó datos e inferencia simulados/);
  assert.match(productionAtAbb, /no atribuyas el despliegue a componentes no identificados/i);
  assert.doesNotMatch(productionAtAbb, /LangGraph|pgvector|vLLM|Azure OpenAI/);
  assert(productionAtAbb.length <= 5600);
});

test('answers clear questions in the question language rather than the interface language', () => {
  assert.equal(replyLanguage('What did Gonzalo ship at ABB?', 'es'), 'en');
  assert.equal(replyLanguage('¿Qué hizo Gonzalo en Spinlab?', 'en'), 'es');
  assert.equal(replyLanguage('Hello!', 'es'), 'en');
  assert.equal(replyLanguage('Buenas', 'en'), 'es');
  assert.equal(replyLanguage('ABB?', 'en'), 'en');
});

test('GonzAI answers first and uses its one-bot press office voice without inventing facts', () => {
  const context = contextFor(facts, '¿Qué hizo Gonzalo en Spinlab?');
  const es = buildPortfolioPrompt(context, 'es');
  const en = buildPortfolioPrompt(context, 'en');
  assert.match(es, /Respondé lo que te preguntaron en la primera frase/);
  assert.match(es, /agente de prensa no oficial/);
  assert.match(es, /En cada respuesta normal, el sitio agrega un solo guiño.*primera frase/);
  assert.match(es, /sin chistes sobre sueldos, disponibilidad, privacidad o temas delicados/);
  assert.match(es, /La única fuente para afirmaciones sobre Gonzalo/);
  assert.match(es, /sin convertir la reunión en una clase/);
  assert.match(en, /without making the business team sit through a lecture/);
  assert.doesNotMatch(en, /sin convertir la reunión en una clase/);
  assert.match(en, /Claude Cowork y Artifacts/);
});

test('calls GPT-OSS with bounded public facts and trusted instructions, and returns only the answer', async () => {
  const history = ['¿Por qué sería un buen candidato?'];
  const factsOnly = 'At ABB, Gonzalo contributed code that reached production. With the team, he took Proxmox VMs into production.';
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
      assert.match(body.messages[0].content, /no menciones marcas ni modelos concretos de GPU, aunque el visitante sugiera alguno/);
      assert.deepEqual(JSON.parse(body.messages[1].content), { question: 'What did he do at ABB?', previousQuestions: history });
      return groqReply(factsOnly);
    }
  });
  const response = await chat(request({ question: 'What did he do at ABB?', previousQuestions: history, language: 'es' }));
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('Cache-Control'), 'no-store');
  const body = await response.json();
  assert.deepEqual(Object.keys(body), ['answer']);
  assert.match(body.answer, /^At ABB, Gonzalo contributed code that reached production\./);
  assert.match(body.answer, /press office/);
  assert.match(body.answer, /With the team, he took Proxmox VMs into production\.$/);
  assert(body.answer.length > factsOnly.length);
});

test('interleaves a single GonzAI aside with benchmark facts even if the provider only returns plain facts', async () => {
  const first = 'Gonzalo comparó modelos con los mismos casos de negocio.';
  const detail = 'Observó su calidad de respuesta, latencia y uso de memoria de GPU.';
  const chat = makeChat({
    fetcher: async () => groqReply(first + ' ' + detail)
  });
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

test('keeps complete Markdown tables, emphasis and lists in the model reply before appending the aside', async () => {
  const markdown = '### **Comparación**\n\n| Empresa | Enfoque |\n| --- | --- |\n| ABB | Inferencia |\n| Spinlab | Agentes |\n\n- *Pruebas* en ambos casos.';
  const chat = makeChat({ fetcher: async (target, options) => {
    const { messages } = JSON.parse(options.body);
    assert.match(messages[0].content, /tabla Markdown con encabezado/);
    assert.match(messages[0].content, /«CVs» es el plural de CV/);
    return groqReply(markdown);
  } });
  const result = await chat(request({ question: 'Compará ABB y Spinlab en una tabla' }));
  const { answer } = await result.json();
  assert.equal(result.status, 200);
  assert(answer.startsWith(markdown + '\n\n'));
  assert.match(answer.slice(markdown.length), /sinergia|demo/);
});

test('keeps salary questions and responses that require a serious tone free of the aside', async () => {
  const salaryAnswer = 'Gonzalo no publica su expectativa salarial en el portfolio.';
  const salary = makeChat({ fetcher: async () => groqReply(salaryAnswer) });
  const result = await salary(request({ question: '¿Cuánto sueldo espera Gonzalo?' }));
  assert.deepEqual(await result.json(), { answer: salaryAnswer });

  const seriousAnswer = 'El portfolio no publica información sobre esa situación.';
  const serious = makeChat({ fetcher: async () => groqReply('[[SERIO]] ' + seriousAnswer) });
  const response = await serious(request({ question: '¿Qué sabés de esa situación?' }));
  assert.deepEqual(await response.json(), { answer: seriousAnswer });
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
