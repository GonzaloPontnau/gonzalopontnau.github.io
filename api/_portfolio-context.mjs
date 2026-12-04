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

function publicText(root) {
  function render(node) {
    if (hidden(node) || (node !== root && marked(node, 'data-gonzai-section'))) return '';
    if (node.nodeName === '#text') return node.value.replace(/\s+/g, ' ');
    // Links are represented once in the action catalog. Keep the separate public LinkedIn badge text.
    if (node.tagName === 'a' && !hasClass(node, 'linkedin-badge-custom')) return '';
    if (node.tagName === 'video') return '\nVideo en la tarjeta: ' + (attr(node, 'title') || 'demo') + '\n';

    const value = (node.childNodes || []).map(render).join('');
    const annotation = Object.keys(ANNOTATIONS).find((key) => marked(node, key));
    if (annotation) return '\n[' + ANNOTATIONS[annotation] + '] ' + value.trim() + '\n';
    if (BLOCK.has(node.tagName)) return '\n' + value + '\n';
    return value;
  }
  return render(root).split('\n').map((line) => line.replace(/\s+/g, ' ').trim()).filter(Boolean).join('\n');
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
    if (isSection) sections.set(action.id, publicText(node));
  }
  const badge = nodes.find((node) => hasClass(node, 'linkedin-more-container'));
  const name = nodes.find((node) => node.tagName === 'h1');

  const text = [
    name && 'Perfil: ' + publicText(name).replace(/\n/g, ' '),
    ...Array.from(sections, ([id, content]) => {
      return '### ' + actions.get(id).names.es + ' #' + id + '\n' + content;
    }),
    badge && '### Tarjeta pública de LinkedIn\n' + publicText(badge)
  ].filter(Boolean).join('\n\n');
  const actionList = [...actions.values()].map(({ id, names, kind, href }) => {
    // Sections are named in the text below. Only social profile URLs add meaning beyond the link label.
    if (kind === 'section') return id + ' [section]';
    const profileUrl = id === 'linkedin' || id === 'github' ? ' ' + href : '';
    return id + ' = ' + names.es + profileUrl;
  }).join('\n');
  return { text, actions, actionList };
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
