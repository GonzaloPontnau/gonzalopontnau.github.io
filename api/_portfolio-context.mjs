import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse } from 'parse5';

const NON_CONTENT = new Set(['script', 'style', 'svg', 'noscript', 'template']);
const BUDGET = 5600;
const PRODUCTION_QUESTION = /\b(?:produccion|production|ship(?:s|ped|ping)?|deploy\w*|despleg\w*|despliegue\w*|went live)\b/;

const attribute = (node, key) => (node?.attrs || []).find(({ name }) => name === key)?.value;
const hidden = (node) => NON_CONTENT.has(node.tagName) || attribute(node, 'hidden') !== undefined ||
  attribute(node, 'aria-hidden') === 'true';
const hasClass = (node, name) => (attribute(node, 'class') || '').split(/\s+/).includes(name);

function* descendants(node) {
  for (const child of node?.childNodes || []) {
    if (hidden(child)) continue;
    yield child;
    yield* descendants(child);
  }
}

const byId = (node, id) => [...descendants(node)].find((child) => attribute(child, 'id') === id);
const byClass = (node, name) => [...descendants(node)].filter((child) => hasClass(child, name));

function visibleText(node) {
  if (!node || hidden(node)) return '';
  if (node.nodeName === '#text') return node.value;
  if (node.tagName === 'br') return ' ';
  return (node.childNodes || []).map(visibleText).join('');
}

const clean = (text) => text.replace(/\s+/g, ' ').trim();
const list = (node, name) => byClass(node, name).map((child) => clean(visibleText(child))).filter(Boolean);
const get = (node, name) => list(node, name)[0] || '';
const marked = (node, marker) => [...descendants(node)]
  .filter((child) => attribute(child, marker) !== undefined)
  .map((child) => clean(visibleText(child))).filter(Boolean);

function clip(text, max) {
  if (text.length <= max) return text;
  const cut = text.slice(0, max - 1);
  const space = cut.lastIndexOf(' ');
  return (space > 0 ? cut.slice(0, space) : cut) + '…';
}

export function readPortfolio(html) {
  const document = parse(html);
  const about = byId(document, 'about');
  const heading = [...descendants(document)].find((child) => child.tagName === 'h1');
  const cvVersions = [...descendants(byId(document, 'cv-options-menu'))]
    .filter((child) => child.tagName === 'a' && /\.pdf$/i.test(attribute(child, 'href') || ''))
    .map((child) => ({ es: 'español', en: 'inglés' })[attribute(child, 'data-cv-language')]).filter(Boolean);
  const sections = Object.entries({ about: 'Sobre mí', experience: 'Experiencia', projects: 'Proyectos',
    education: 'Educación y certificaciones', contact: 'Contacto' })
    .filter(([id]) => byId(document, id)).map(([, title]) => title);

  const experience = byClass(byId(document, 'experience'), 'experience-showcase').map((card) => {
    const description = byClass(card, 'experience-description')[0];
    const paragraphs = [...descendants(description)].filter((child) => child.tagName === 'p')
      .map((child) => clean(visibleText(child))).filter(Boolean);
    return {
      kind: 'Experiencia',
      title: [get(card, 'experience-type'), get(card, 'experience-title'), get(card, 'date-pill')].filter(Boolean).join(' — '),
      summary: paragraphs[0] || clean(visibleText(description)),
      details: [...paragraphs.slice(1), ...list(card, 'tech-text')].join('\n'),
      productionEvidence: marked(card, 'data-production-evidence'),
      prototypeScope: marked(card, 'data-prototype-scope')
    };
  });

  const projects = byClass(byId(document, 'projects'), 'project-card').map((card) => ({
    kind: 'Proyecto',
    title: get(card, 'project-title'),
    summary: get(card, 'project-description'),
    details: 'Tecnologías: ' + list(card, 'tech-tag').join(', ')
  }));

  const education = byClass(byId(document, 'education'), 'education-card').map((card) => ({
    kind: 'Formación',
    title: [get(card, 'education-institution'), get(card, 'education-degree')].filter(Boolean).join(' — '),
    summary: get(card, 'certification-overview') || get(card, 'paragraph-content'),
    details: [...list(card, 'certification-module'), ...list(card, 'certification-highlight'),
      ...list(card, 'paragraph-content').slice(1)].join('\n')
  }));

  return {
    name: clean(visibleText(heading)),
    headline: get(byClass(document, 'hero')[0], 'title'),
    bio: list(about, 'about-bio'),
    skills: list(about, 'skill-tag'),
    siteHelp: [
      sections.length && 'Secciones del sitio: ' + sections.join(', ') + '.',
      cvVersions.length && 'El botón «CV» junto a los enlaces sociales abre un menú con PDF en ' + cvVersions.join(' e ') + '.'
    ].filter(Boolean).join(' '),
    experience,
    projects,
    education
  };
}

const commonWords = new Set(['que', 'del', 'the', 'for', 'una', 'con', 'por', 'and', 'how', 'did', 'dia',
  'gonzalo', 'pontnau', 'tiene', 'have', 'this', 'what', 'como', 'cual', 'hizo', 'hace', 'trabajo',
  'candidato', 'candidate', 'ingeniero', 'engineer', 'sobre', 'about', 'cuales', 'quien', 'son']);

function words(text) {
  return text.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '')
    .replace(/\bspin[\s-]+lab\b/g, 'spinlab').match(/[\p{L}\p{N}]+/gu) || [];
}

function terms(text) {
  return new Set(words(text).filter((word) =>
    word.length >= 2 && !/^\d+$/.test(word) && !commonWords.has(word)));
}

function relevance(card, query, recent) {
  const label = terms(card.title);
  const content = terms([card.kind, card.summary, card.details].join(' '));
  let score = 0;
  for (const term of query) score += label.has(term) ? 8 : content.has(term) ? 2 : 0;
  for (const term of recent) score += label.has(term) ? 2 : 0;
  return score;
}

function detailFor(card, query, maxLength) {
  const parts = [card.summary, ...card.details.split('\n')].filter(Boolean).map((text) => {
    const words = terms(text);
    return { text, matches: [...query].filter((term) => words.has(term)).length };
  });
  parts.sort((first, second) => second.matches - first.matches);
  return clip(parts.map(({ text }) => text).join('\n'), maxLength);
}

export function contextFor(portfolio, question, previousQuestions = []) {
  const matchesIn = (text) => {
    const query = ' ' + words(text).join(' ') + ' ';
    return portfolio.experience.filter((card) => {
      const employer = words(card.title.split(' — ')[0]).join(' ');
      return employer && query.includes(' ' + employer + ' ');
    });
  };
  const direct = matchesIn(question);
  const related = !direct.length && /^(?:y|and|also)\b/i.test(words(question).join(' ')) ?
    [...previousQuestions].reverse().map(matchesIn).find((matches) => matches.length) : null;
  const scope = related || direct;
  if (scope.length === 1) {
    const [card] = scope;
    const header = ['Perfil: ' + portfolio.name, 'Experiencia: ' + card.title];
    if (card.productionEvidence?.length && PRODUCTION_QUESTION.test(words(question).join(' '))) {
      // Other tools, experiments and architecture on the same card aren't proof of deployment.
      const confirmed = ['Producción confirmada (no atribuyas el despliegue a componentes no identificados):',
        ...card.productionEvidence].join('\n');
      const prototype = card.prototypeScope?.length &&
        ['Alcance del prototipo (no demuestra despliegue):', ...card.prototypeScope].join('\n');
      return clip([...header, confirmed, prototype].filter(Boolean).join('\n\n'), BUDGET);
    }
    return clip([...header, card.summary, card.details].filter(Boolean).join('\n\n'), BUDGET);
  }

  const lines = (cards, limit) => cards.filter((card) => card.title).map(({ title, summary }) =>
    '- ' + title + (limit && summary ? ': ' + clip(summary, limit) : '')).join('\n');
  const base = [
    'Titular: ' + [portfolio.name, portfolio.headline].filter(Boolean).join(' — '),
    portfolio.siteHelp,
    'Sobre mí: ' + clip(portfolio.bio.join(' '), 820),
    'Áreas de enfoque: ' + portfolio.skills.join(', '),
    'Experiencia:\n' + lines(portfolio.experience, 225),
    'Proyectos:\n' + lines(portfolio.projects, 115),
    'Educación y certificaciones:\n' + lines(portfolio.education, 0)
  ].join('\n\n');

  const query = terms(question);
  const recent = terms(previousQuestions.join(' '));
  const relevant = [...portfolio.experience, ...portfolio.projects, ...portfolio.education]
    .filter((card) => card.title && (card.details || card.summary))
    .map((card) => ({ card, score: relevance(card, query, recent) }))
    .filter(({ score }) => score > 0)
    .sort((first, second) => second.score - first.score)
    .slice(0, 2);
  const maxDetail = relevant.length > 1 ? 690 : 1200;
  const details = relevant.map(({ card }) => '- ' + card.title + ': ' + detailFor(card, query, maxDetail));

  return clip([base, details.length ? 'Detalles relevantes:\n' + details.join('\n') : '']
    .filter(Boolean).join('\n\n'), BUDGET);
}

let cachedPortfolio;
export function loadPortfolio() {
  if (!cachedPortfolio) {
    const facts = readPortfolio(readFileSync(join(process.cwd(), 'index.html'), 'utf8'));
    if (!facts.name || !facts.experience.length) throw new Error('Portfolio content is missing');
    // A Vercel deployment packages an immutable index.html with the function.
    cachedPortfolio = facts;
  }
  return cachedPortfolio;
}
