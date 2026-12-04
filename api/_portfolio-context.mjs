import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse } from 'parse5';
import { publicAction } from '../assets/js/portfolio-chat-actions.mjs';

const NON_CONTENT = new Set(['script', 'style', 'svg', 'noscript', 'template']);
const BLOCK = new Set(['section', 'div', 'p', 'br', 'form', 'h1', 'h2', 'h3', 'h4', 'h5', 'li']);
const ANNOTATIONS = {
  'data-production-evidence': 'Evidencia confirmada de producción',
  'data-prototype-scope': 'Alcance del prototipo; no demuestra producción',
  'data-methodology': 'Metodología general; no atribuir a Gonzalo ni al pipeline de la empresa'
};
const attr = (node, key) => node?.attrs?.find(({ name }) => name === key)?.value;
const marked = (node, key) => attr(node, key) !== undefined;
const hidden = (node) => NON_CONTENT.has(node.tagName) || marked(node, 'hidden') || attr(node, 'aria-hidden') === 'true';
const hasClass = (node, name) => (attr(node, 'class') || '').split(/\s+/).includes(name);

function* descendants(node) {
  for (const child of node.childNodes || []) {
    if (hidden(child)) continue;
    yield child;
    yield* descendants(child);
  }
}

function publicText(root, language = 'es') {
  function render(node) {
    if (hidden(node) || (node !== root && marked(node, 'data-gonzai-section'))) return '';
    if (node.nodeName === '#text') return node.value.replace(/\s+/g, ' ');
    // Links are represented once in the action catalog. Keep the separate public LinkedIn badge text.
    if (node.tagName === 'a' && !hasClass(node, 'linkedin-badge-custom')) return '';
    if (node.tagName === 'video') return '\nVideo en la tarjeta: ' + (attr(node, 'title') || 'demo') + '\n';

    const localized = language === 'en' ? attr(node, 'data-en') : undefined;
    const value = localized && !localized.includes('<') ? localized : (node.childNodes || []).map(render).join('');
    const annotation = Object.keys(ANNOTATIONS).find((key) => marked(node, key));
    if (annotation) return '\n[' + ANNOTATIONS[annotation] + '] ' + value.trim() + '\n';
    if (BLOCK.has(node.tagName)) return '\n' + value + '\n';
    return value;
  }
  return render(root).split('\n').map((line) => line.replace(/\s+/g, ' ').trim()).filter(Boolean).join('\n');
}

const stop = new Set(('que tal cual cuales como donde quien cuando cuanto por para con los las una unos ' +
  'sin sobre acerca este esta esto esos ese tiene pudo hizo hacer hace nada todo puede link gonzalo pontnau pasa ' +
  'the this that were with which what when where whom who can could should would about like please ' +
  'did does doing and has have his her their you your some more only other give').split(' '));
const words = (value) => new Set((value.toLowerCase().normalize('NFKD').replace(/\p{M}/gu, '')
  .match(/[\p{L}\p{N}]+/gu) || []).filter(word => word.length > 2 && !stop.has(word)));
const prefix = (word) => word.length > 6 ? word.slice(0, 6) : word;
const vocabulary = (value) => {
  const exact = words(value);
  return { exact, prefixes: new Set([...exact].map(prefix)) };
};

function clipAtWord(value, limit) {
  if (value.length <= limit) return value;
  return value.slice(0, limit).replace(/\s+\S*$/, '').trimEnd() + '…';
}

function topicSummary({ es }) {
  const lines = es.split('\n');
  const index = lines.findIndex(line => line.length >= 100);
  if (index < 0) return clipAtWord(lines.join(' · '), 175);
  const lead = lines[index].split(/(?<=[.!?])\s/)[0];
  return [clipAtWord(lines.slice(0, index).join(' · '), 125), clipAtWord(lead, 135)].filter(Boolean).join(' — ');
}

export function readPortfolio(html) {
  const document = parse(html);
  const nodes = [...descendants(document)];
  const actions = new Map();
  const sections = new Map();
  for (const node of nodes) {
    const isSection = marked(node, 'data-gonzai-section');
    const isLink = node.tagName === 'a' && marked(node, 'data-gonzai-link');
    if (!isSection && !isLink) continue;

    const action = publicAction({
      id: attr(node, isSection ? 'id' : 'data-gonzai-link'),
      es: attr(node, 'data-gonzai-label'),
      en: attr(node, 'data-gonzai-label-en'),
      href: isSection ? undefined : attr(node, 'href') ?? ''
    });
    if (!action) continue;
    if (actions.has(action.id)) throw new Error('Duplicate portfolio action ID');
    actions.set(action.id, action);
    if (isSection) sections.set(action.id, { es: publicText(node), en: publicText(node, 'en') });
  }
  const badge = nodes.find((node) => hasClass(node, 'linkedin-more-container'));
  const name = nodes.find((node) => node.tagName === 'h1');

  const text = [
    name && 'Perfil: ' + publicText(name).replace(/\n/g, ' '),
    ...Array.from(sections, ([id, content]) => {
      return '### ' + actions.get(id).names.es + ' #' + id + '\n' + content.es;
    }),
    badge && '### Tarjeta pública de LinkedIn\n' + publicText(badge)
  ].filter(Boolean).join('\n\n');
  const actionList = [...actions.values()].filter(action => action.kind !== 'section').map(({ id, names, href }) => {
    // Only social profile URLs add meaning beyond the link label. The browser resolves the other URLs.
    const profileUrl = id === 'linkedin' || id === 'github' ? ' ' + href : '';
    return id + ' = ' + names.es + profileUrl;
  }).join('\n');
  const topics = new Map(Array.from(sections, ([id, content]) => {
    const names = actions.get(id).names;
    const labels = vocabulary([id, names.es, names.en].join(' '));
    return [id, { ...content, title: names.es, labels, search: vocabulary(content.es + ' ' + content.en) }];
  }));
  const profile = badge ? publicText(badge) : '';
  const directory = [
    profile && clipAtWord(profile.replace(/\n/g, ' · '), 245),
    ...Array.from(topics, ([id, topic]) =>
      id + ' · ' + topic.title + (topic.es ? ' — ' + topicSummary(topic) : ''))
  ].filter(Boolean).join('\n');
  return { text, actions, actionList, topics, directory };
}

export function detailsFor(portfolio, { question, history = [], readMore = [] }) {
  // Every record remains available. This ranking only chooses initial evidence; it never decides an action.
  const requested = [...new Set(readMore)].filter(id => portfolio.topics.has(id)).slice(0, 2);
  if (requested.length) {
    return requested.map(id => '### ' + id + '\n' + portfolio.topics.get(id).es).join('\n\n');
  }
  const query = words(question);
  const context = words(history.at(-1)?.question || '');
  const collections = [...portfolio.topics];
  const importance = new Map([...query].map(term => [
    term, 1 + Math.log1p(collections.length / (1 + collections.filter(([, topic]) => topic.search.exact.has(term)).length))
  ]));
  const score = (terms, { exact, prefixes }) => [...terms].reduce((value, term) => value +
    (exact.has(term) ? 1 : prefixes.has(prefix(term)) ? 0.23 : 0) * (importance.get(term) ?? 1), 0);
  const ranked = collections
    .map(([id, topic]) => ({
      id, topic,
      score: score(query, topic.labels) * 2.5 + score(query, topic.search) +
        score(context, topic.labels) * 0.7
    }))
    .sort((a, b) => b.score - a.score);
  const minScore = Math.max(3.5, (ranked[0]?.score || 0) * 0.57);
  const selected = ranked.filter(item => item.score >= minScore).slice(0, 2);
  return selected.map(({ id, topic }) => {
    const lines = topic.es.split('\n');
    const translated = topic.en.split('\n');
    if (topic.es.length <= 900) return '### ' + id + '\n' + topic.es;
    const first = lines.findIndex(line => line.length >= 100);
    const prioritized = lines.map((line, index) => ({
      line, index, weight: score(query, vocabulary(line +
        (translated.length === lines.length ? ' ' + translated[index] : ''))) +
        (line.startsWith('[') ? 4 : 0) + (index === first ? 3 : 0)
    })).filter(item => item.weight > 0).sort((a, b) => b.weight - a.weight);
    let size = 0;
    const chosen = prioritized.filter(({ line }) => {
      if (size + line.length > 950) return false;
      size += line.length + 1;
      return true;
    }).sort((a, b) => a.index - b.index).map(({ line }) => line);
    return '### ' + id + '\n' + chosen.join('\n');
  }).join('\n\n');
}

let cachedPortfolio;
export function loadPortfolio() {
  if (!cachedPortfolio) {
    // Vercel packages the static page with the function; the prompt and action catalog share its release.
    const portfolio = readPortfolio(readFileSync(join(process.cwd(), 'index.html'), 'utf8'));
    if (!portfolio.actions.size || !portfolio.actions.has('experience')) throw new Error('Portfolio content is missing');
    cachedPortfolio = portfolio;
  }
  return cachedPortfolio;
}
