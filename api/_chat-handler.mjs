import { isIP } from 'node:net';
import { detailsFor, loadPortfolio } from './_portfolio-context.mjs';
import { buildPortfolioPrompt, localeHint, portfolioAnswerSchema } from './_chat-prompt.mjs';
import { renderPortfolioReply } from './_chat-voice.mjs';
import {
  HISTORY_ACTION_LIMIT, HISTORY_SNIPPET_LIMIT, HISTORY_TURNS, resolvePortfolioActions
} from '../assets/js/portfolio-chat-actions.mjs';

const GROQ_ENDPOINT = 'https://api.groq.com/openai/v1/chat/completions';
const MODEL = 'openai/gpt-oss-20b';
const GITHUB_PAGES = 'https://gonzalopontnau.github.io';
const BODY_LIMIT = 8192;
const QUESTION_LIMIT = 600;
const WINDOW_MS = 60_000;

class BodyTooLarge extends Error {}

async function readPayload(request) {
  if (Number(request.headers.get('content-length')) > BODY_LIMIT) throw new BodyTooLarge();
  if (!request.body) throw new SyntaxError('Missing body');

  const reader = request.body.getReader();
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let length = 0;
  let json = '';
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > BODY_LIMIT) {
        await reader.cancel().catch(() => {});
        throw new BodyTooLarge();
      }
      json += decoder.decode(value, { stream: true });
    }
    return JSON.parse(json + decoder.decode());
  } finally {
    reader.releaseLock();
  }
}

function validate(body) {
  const text = (value) => typeof value === 'string' && value.trim() && value.length <= QUESTION_LIMIT;
  if (!body || typeof body !== 'object' || Array.isArray(body) || !text(body.question)) return null;
  const { language = 'es' } = body;
  if (!['en', 'es'].includes(language)) return null;
  let history = body.history;
  if (history === undefined) {
    // Older site versions may send only previous questions (GitHub Pages deploys separately).
    const { previousQuestions = [] } = body;
    if (!Array.isArray(previousQuestions) || previousQuestions.length > HISTORY_TURNS || !previousQuestions.every(text)) return null;
    history = previousQuestions.map((question) => ({ question, answer: '', actions: [], language }));
  }
  if (!Array.isArray(history) || history.length > HISTORY_TURNS || !history.every((turn) =>
    text(turn?.question) && typeof turn.answer === 'string' && turn.answer.length <= HISTORY_SNIPPET_LIMIT &&
    ['en', 'es'].includes(turn.language) && Array.isArray(turn.actions) && turn.actions.length <= HISTORY_ACTION_LIMIT &&
    turn.actions.every((id) => typeof id === 'string' && id.length <= 48)
  )) return null;
  return {
    question: body.question.trim(),
    history: history.map((turn) => ({
      question: turn.question.trim(), answer: turn.answer.trim(), actions: turn.actions, language: turn.language
    })),
    language
  };
}

function readPlan(message) {
  if (typeof message !== 'string' || !message.trim()) return null;
  try {
    const plan = JSON.parse(message);
    return typeof plan?.answer === 'string' && ['delivery', 'answer', 'lookup'].includes(plan.mode) &&
      ['es', 'en'].includes(plan.language) && Array.isArray(plan.actions) && typeof plan.scrollTo === 'string' &&
      Array.isArray(plan.readMore)
      ? plan : null;
  } catch {
    return null;
  }
}

function makeLimiter(now) {
  const clients = new Map();
  let resetAt = 0;
  let total = 0;
  return (request) => {
    const time = now();
    if (time >= resetAt) {
      resetAt = time + WINDOW_MS;
      clients.clear();
      total = 0;
    }
    // Vercel sets this header; group local requests or missing addresses together.
    const address = request.headers.get('x-vercel-forwarded-for')?.split(',')[0].trim() || '';
    const client = isIP(address) ? address : 'unknown';
    const count = clients.get(client) || 0;
    if (count >= 4 || total >= 12) return Math.max(1, Math.ceil((resetAt - time) / 1000));
    clients.set(client, count + 1);
    total++;
    return 0;
  };
}

function retrySeconds(value) {
  if (!value || !/^\d+$/.test(value)) return 60;
  return Math.max(1, Math.min(300, Number(value)));
}

export function createPortfolioChat({
  fetcher = globalThis.fetch,
  getKey = () => process.env.GROQ_API_KEY?.trim(),
  getPortfolio = loadPortfolio,
  now = Date.now,
  logError = (message) => console.error(message)
} = {}) {
  const checkLimit = makeLimiter(now);

  return async (request) => {
    const headers = new Headers({ 'Cache-Control': 'no-store', Vary: 'Origin' });
    const json = (status, data) => Response.json(data, { status, headers });
    const fail = (status, error) => json(status, { error });

    const origin = request.headers.get('Origin');
    if (!origin || (origin !== GITHUB_PAGES && origin !== new URL(request.url).origin)) {
      return fail(403, 'origin_not_allowed');
    }
    headers.set('Access-Control-Allow-Origin', origin);
    if (request.method === 'OPTIONS') {
      headers.set('Access-Control-Allow-Methods', 'POST, OPTIONS');
      headers.set('Access-Control-Allow-Headers', 'Content-Type');
      headers.set('Access-Control-Max-Age', '600');
      return new Response(null, { status: 204, headers });
    }
    if (request.method !== 'POST') {
      headers.set('Allow', 'POST, OPTIONS');
      return fail(405, 'method_not_allowed');
    }
    if (request.headers.get('Content-Type')?.split(';')[0].trim().toLowerCase() !== 'application/json') {
      return fail(415, 'content_type_not_supported');
    }

    let input;
    try {
      input = validate(await readPayload(request));
    } catch (error) {
      return error instanceof BodyTooLarge ? fail(413, 'body_too_large') : fail(400, 'invalid_question');
    }
    if (!input) return fail(400, 'invalid_question');

    const apiKey = getKey();
    if (!apiKey) return fail(503, 'chat_not_configured');

    const wait = checkLimit(request);
    if (wait) {
      headers.set('Retry-After', String(wait));
      return fail(429, 'rate_limited');
    }

    const { question, history, language } = input;
    let portfolio;
    let systemMessage;
    let responseFormat;
    try {
      portfolio = getPortfolio();
      systemMessage = buildPortfolioPrompt(portfolio);
      responseFormat = portfolioAnswerSchema(portfolio.actions);
    } catch {
      logError('portfolio-chat: context unavailable');
      return fail(503, 'context_unavailable');
    }

    const timeout = AbortSignal.timeout(10_000);
    const signal = AbortSignal.any([request.signal, timeout]);
    try {
      const replyLocale = localeHint(question, history.at(-1)?.language || language);
      const userMessage = {
        question,
        pageLanguage: language,
        replyLocale,
        history: history.map((turn) => ({
          ...turn, actions: resolvePortfolioActions(turn, portfolio.actions).actions
        }))
      };
      const getPlan = async (readMore = []) => {
        const readingAgain = readMore.length > 0;
        const upstream = await fetcher(GROQ_ENDPOINT, {
          method: 'POST',
          redirect: 'error',
          headers: { Authorization: 'Bearer ' + apiKey, 'Content-Type': 'application/json' },
          signal,
          body: JSON.stringify({
            model: MODEL,
            messages: [
              { role: 'system', content: systemMessage },
              { role: 'user', content: JSON.stringify({
                ...userMessage, evidence: detailsFor(portfolio, { question, history, readMore }), readingAgain
              }) }
            ],
            response_format: responseFormat,
            reasoning_effort: 'low',
            include_reasoning: false,
            max_completion_tokens: 820,
            temperature: 0.15,
            stream: false
          })
        });

        if (upstream.status === 429) {
          headers.set('Retry-After', String(retrySeconds(upstream.headers.get('Retry-After'))));
          return { failure: fail(429, 'groq_limit') };
        }
        if (!upstream.ok) {
          // Log status only, never the key, questions, prompts or upstream error bodies.
          logError('portfolio-chat: provider returned ' + upstream.status);
          return { failure: [401, 403].includes(upstream.status)
            ? fail(503, 'chat_unavailable') : fail(502, 'provider_unavailable') };
        }
        const data = await upstream.json();
        const choice = data.choices?.[0];
        const plan = choice?.finish_reason === 'length' ? null : readPlan(choice?.message?.content);
        return plan ? { plan } : { failure: fail(502, 'invalid_agent_reply') };
      };

      let result = await getPlan();
      if (result.failure) return result.failure;
      if (result.plan.mode === 'lookup') {
        const ids = [...new Set(result.plan.readMore)].filter(id => portfolio.topics.has(id)).slice(0, 2);
        if (ids.length) result = await getPlan(ids);
        if (result.failure) return result.failure;
      }
      const { plan } = result;
      if (plan.mode === 'lookup') {
        const answer = replyLocale === 'es' ? 'No encontré ese dato en el portfolio.' : 'I couldn’t find that in the portfolio.';
        return json(200, { answer, language: replyLocale, actions: [], scrollTo: null });
      }
      const delivery = plan.mode === 'delivery';
      // A resolved email-only request is a Contact action; a mixed delivery stays in the chat.
      const visible = resolvePortfolioActions({ actions: plan.actions }, portfolio.actions).actions;
      const contactOnly = visible.includes('email') &&
        visible.every(id => ['email', 'contact', 'contact-form'].includes(id));
      let scrollTo = delivery ? null : plan.scrollTo;
      if (plan.scrollTo === 'stay') scrollTo = null;
      else if (contactOnly && (!scrollTo || scrollTo === 'none')) scrollTo = 'contact';
      const actions = resolvePortfolioActions({ actions: visible, scrollTo }, portfolio.actions);
      const locale = delivery ? replyLocale : localeHint(plan.answer, plan.language);
      const answer = delivery && actions.actions.length
        ? (locale === 'es' ? 'Acá tenés.' : 'Here you go.')
        : renderPortfolioReply(plan.answer, question, locale);
      return answer ? json(200, { answer, language: locale, ...actions }) : fail(502, 'empty_reply');
    } catch {
      logError(timeout.aborted ? 'portfolio-chat: provider timeout' : 'portfolio-chat: provider response failed');
      return timeout.aborted ? fail(504, 'provider_timeout') : fail(502, 'provider_unavailable');
    }
  };
}
