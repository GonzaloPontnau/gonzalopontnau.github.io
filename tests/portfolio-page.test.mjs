import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { parse } from 'parse5';
import { readPortfolio } from '../api/_portfolio-context.mjs';

const base = new URL('../', import.meta.url);
const html = readFileSync(new URL('index.html', base), 'utf8');
const page = parse(html);

function* walk(node) {
  yield node;
  for (const child of node.childNodes || []) yield* walk(child);
}

const attribute = (node, name) => node.attrs?.find((attr) => attr.name === name)?.value;
const byId = (id) => [...walk(page)].find((node) => attribute(node, 'id') === id);
const byClass = (root, name) => [...walk(root)].filter((node) => attribute(node, 'class')?.split(/\s+/).includes(name));
const content = (root) => [...walk(root)].map((node) => node.value || '').join(' ').replace(/\s+/g, ' ').trim();
const english = (root) => [...walk(root)].map((node) => attribute(node, 'data-en')).filter(Boolean).join(' ');

test('enhanced navigation keeps native anchors aligned across desktop, sidebar and hero', () => {
  const nav = byClass(page, 'nav-links')[0];
  const sidebar = byId('mobile-sidebar');
  const hero = byClass(byId('portfolio-top'), 'button-container')[0];
  const anchors = (node) => [...walk(node)].filter((link) => link.tagName === 'a').map((link) => attribute(link, 'href'));
  const destinations = anchors(nav);
  assert.equal(destinations.length, 5);
  assert.deepEqual(anchors(sidebar), destinations);
  assert.deepEqual(anchors(hero), destinations.slice(1));
  for (const hash of destinations) {
    assert.match(hash, /^#[a-z-]+$/);
    const section = byId(hash.slice(1));
    assert.notEqual(attribute(section, 'data-gonzai-section'), undefined);
    assert.ok([...walk(section)].some((node) => node.tagName === 'h2'));
  }
  assert.equal(attribute(byId('mobile-menu-btn'), 'aria-controls'), 'mobile-sidebar');
  assert.equal(attribute(sidebar, 'aria-hidden'), 'true');
  assert.notEqual(attribute(sidebar, 'inert'), undefined);
  const entry = [...walk(page)].find((node) => attribute(node, 'src') === './assets/js/section-navigation.mjs');
  assert.equal(attribute(entry, 'type'), 'module');
});

test('section navigation presents neither a motion switch nor a separate fade layer', () => {
  assert.equal(byId('section-motion-toggle'), undefined);
  assert.equal(byId('section-transition-veil'), undefined);
  assert.equal(byId('language-toggle').tagName, 'button');
});

test('a single static background stays behind all sections without central lights', () => {
  const [ambient, ...extra] = byClass(page, 'portfolio-ambient');
  assert.ok(ambient);
  assert.equal(extra.length, 0);
  assert.equal(attribute(ambient, 'aria-hidden'), 'true');
  assert.equal(ambient.parentNode.tagName, 'body');
  assert.equal(byId('particle-canvas'), undefined);
  assert.doesNotMatch(html, /particles\.js|aria-label="Comparar fondos/);
  const entry = [...walk(page)].find((node) => attribute(node, 'src') === './assets/js/navbar-glass.js');
  assert.notEqual(attribute(entry, 'defer'), undefined);
  const css = readFileSync(new URL('assets/css/style.css', base), 'utf8');
  assert.match(css, /\.portfolio-ambient\s*\{[^}]*position:\s*fixed;[^}]*inset:\s*0;[^}]*pointer-events:\s*none;/);
  assert.doesNotMatch(css, /\.experience-section\s*\{[^}]*background-color:\s*var\(--bg-color\)/);
  assert.doesNotMatch(css, /\.portfolio-ambient[^{}]*::(?:before|after)|portfolio-(?:wide|cool)-light/i);
});

test('ABB shows its presentation photo alongside the description without changing the reading order', () => {
  const [layout] = byClass(byId('abb-trainee'), 'abb-experience-content');
  const [figure] = byClass(layout, 'abb-experience-photo');
  const [intro, photo, details] = layout.childNodes.filter((node) => node.tagName);
  assert.equal(photo, figure);
  assert.equal(figure.tagName, 'figure');
  assert.equal(attribute(intro, 'class'), 'experience-description');
  assert.equal(attribute(details, 'class'), 'tech-stack');
  const bullets = [...walk(details)].filter((node) => node.tagName === 'li');
  assert.equal(bullets.length, 5);
  for (const read of [content, english]) {
    assert.ok(read(details).trim().split(/\s+/).length < 175, 'Keep the description compact in both languages');
  }
  const [img, caption] = figure.childNodes.filter((node) => node.tagName);
  assert.equal(img.tagName, 'img');
  assert.equal(caption.tagName, 'figcaption');
  assert.equal(attribute(img, 'loading'), 'lazy');
  assert.equal(attribute(img, 'decoding'), 'async');
  assert.equal(attribute(img, 'width'), '1040');
  assert.equal(attribute(img, 'height'), '1280');
  assert.ok(attribute(img, 'alt'));
  assert.equal(content(caption), 'Capacitación sobre agentes de IA en ABB');
  assert.equal(attribute(caption, 'data-en'), 'Training session on AI agents at ABB');
  const bytes = readFileSync(new URL(attribute(img, 'src'), base));
  assert.equal(bytes.readUInt16BE(0), 0xffd8);
  assert.equal(bytes.includes(Buffer.from('Exif\0\0')), false, 'No camera metadata in the web copy');
  assert.equal(bytes.includes(Buffer.from('Photoshop 3.0\0')), false, 'No editor metadata in the web copy');
});

test('both GonzAI logos use the selected transparent image at their existing sizes', () => {
  const button = byId('portfolio-chat-toggle');
  const header = byClass(byId('portfolio-chat-panel'), 'portfolio-chat-header')[0];
  for (const [container, size] of [[button, '34'], [header, '40']]) {
    const [mark] = byClass(container, 'portfolio-chat-mark');
    assert.equal(mark.tagName, 'img');
    assert.equal(attribute(mark, 'width'), size);
    assert.equal(attribute(mark, 'height'), size);
    assert.equal(attribute(mark, 'alt'), '');
    assert.equal(attribute(mark, 'src'), './assets/images/gonzai-nexo.png');
    const png = readFileSync(new URL(attribute(mark, 'src'), base));
    assert.equal(png.subarray(1, 4).toString(), 'PNG');
    assert.equal(png[25], 6); // PNG color type RGBA, including transparency.
  }
});

test('the GonzAI launcher shows only its name and keeps the description inside the panel', () => {
  assert.equal(content(byId('portfolio-chat-toggle')), 'GonzAI');
  const [byline] = byClass(byId('portfolio-chat-panel'), 'portfolio-chat-byline');
  assert.equal(content(byline), 'Asistente del portfolio');
  assert.equal(attribute(byline, 'data-en'), 'Portfolio assistant');
});

const resumePaths = {
  es: '/assets/images/Gonzalo_Pontnau_CV_ES.pdf',
  en: '/assets/images/Gonzalo_Pontnau_Resume_EN.pdf'
};

test('the existing CV menu points to two actual PDF files and GonzAI offers the bilingual shortcut', () => {
  const links = [...walk(byId('cv-options-menu'))].filter((node) => node.tagName === 'a');
  const { actions } = readPortfolio(html);
  assert.deepEqual(links.map((link) => attribute(link, 'data-cv-language')), ['es', 'en']);
  for (const link of links) {
    const version = attribute(link, 'data-cv-language');
    const download = actions.get('cv-' + version);
    assert.equal(download.kind, 'download');
    const href = new URL(attribute(link, 'href'), 'https://example.invalid').pathname;
    assert.equal(download.href, href);
    assert.equal(href, resumePaths[version]);
    const pdf = readFileSync(new URL('.' + href, base));
    assert.equal(pdf.subarray(0, 5).toString(), '%PDF-');
  }
  const starters = [...walk(byId('portfolio-chat-intro'))].filter((node) => attribute(node, 'data-chat-starter') !== undefined);
  assert(starters.some((button) => content(button) === 'Descargar el CV' && attribute(button, 'data-en') === 'Download the résumé'));
});

test('old CV bookmarks redirect to the corresponding canonical PDF only', () => {
  const { redirects } = JSON.parse(readFileSync(new URL('vercel.json', base), 'utf8'));
  assert.equal(redirects.length, Object.keys(resumePaths).length);
  for (const [language, path] of Object.entries(resumePaths)) {
    const rule = redirects.find((entry) => entry.destination === path);
    assert.equal(rule.permanent, true);
    const match = new RegExp('^' + rule.source.replace(':file(', '(') + '$');
    const code = language.toUpperCase();
    for (const oldName of ['CV-2026 (' + code + ').pdf', 'CV-2026%20(' + code + ').pdf',
      'CV-2026%20%28' + code + '%29.pdf']) {
      assert.match('/assets/images/' + oldName, match);
    }
    for (const unrelated of [path, '/assets/images/CV-2026%20(FR).pdf',
      '/assets/images/certificate-model-context-protocol-advanced-topics.pdf', '/api/portfolio-chat']) {
      assert.doesNotMatch(unrelated, match);
    }
  }
});

test('the public page carries the expanded content for both languages in the same order', () => {
  const employers = byClass(byId('experience'), 'experience-showcase');
  assert.deepEqual(employers.slice(0, 2).map((node) => attribute(node, 'id')), ['spinlab-engineer', 'abb-trainee']);

  const about = byClass(byId('about'), 'about-bio');
  assert.equal(about.length, 3);
  assert.match(about.map(content).join(' '), /entender el problema del cliente.*Lidero.*coordinar equipos/);
  assert.match(about.map(english).join(' '), /understanding the client’s problem.*lead the development.*coordinating teams/);

  const spinlabEnglish = english(employers[0]);
  assert.match(spinlabEnglish, /business teams.*Claude Cowork and Artifacts.*Reusable agents.*Power Automate.*SharePoint.*DLP/);

  const abbEnglish = english(employers[1]);
  assert.match(abbEnglish, /LangGraph.*human review \(HITL\)/);
  assert.match(abbEnglish, /vector search.*Azure OpenAI.*Azure AI Search.*pgvector.*explore GraphRAG/);
  assert.match(abbEnglish, /Local prototype:.*FastAPI.*Docker Compose.*synthetic data and simulated inference.*Proxmox VE.*vLLM were part of the planned deployment/);
  assert.match(content(employers[1]), /Prototipo local:.*datos e inferencia simulados.*Proxmox VE.*vLLM quedaron como parte del diseño de despliegue/);
  assert.doesNotMatch(abbEnglish + content(employers[1]), /virtual machines|máquinas virtuales/i);
  assert.doesNotMatch(abbEnglish + content(employers[1]), /NVIDIA|\b(?:RTX|RX)\s*\d{4}/i);
  assert.match(abbEnglish, /LLMOps and model evaluation.*fine-tuning open-weight models.*latency.*concurrency/);
  assert.match(abbEnglish, /human approval of drafts with an audit trail/);
});

test('each project demo ships a real poster and a playable local video without starting at page load', () => {
  const videos = [...walk(byId('projects'))].filter((node) => node.tagName === 'video');
  assert.equal(videos.length, 6);
  for (const video of videos) {
    for (const attr of ['data-project-demo', 'loop', 'muted', 'playsinline']) {
      assert.notEqual(attribute(video, attr), undefined);
    }
    for (const attr of ['autoplay', 'src']) assert.equal(attribute(video, attr), undefined);
    assert.equal(attribute(video, 'preload'), 'none');
    assert.ok(attribute(video, 'title'));
    const poster = readFileSync(new URL(attribute(video, 'poster'), base));
    assert.equal(poster.subarray(8, 12).toString(), 'WEBP');
    const mp4 = readFileSync(new URL(attribute(video, 'data-src'), base));
    assert.equal(mp4.subarray(4, 8).toString(), 'ftyp');
  }
});

test('only the lightweight profile image is preloaded and its layout is reserved', () => {
  const image = byId('profile-image');
  const src = attribute(image, 'src');
  const preload = [...walk(page)].find((node) => node.tagName === 'link' && attribute(node, 'as') === 'image');
  assert.equal(attribute(preload, 'href'), src);
  assert.equal(attribute(image, 'width'), attribute(image, 'height'));
  assert.equal(attribute(image, 'fetchpriority'), 'high');
  const data = readFileSync(new URL(src, base));
  assert.equal(data.subarray(8, 12).toString(), 'WEBP');
  assert(data.length < 60_000);
});
