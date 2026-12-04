import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import test from 'node:test';
import { resolveChatNavigation } from '../assets/js/portfolio-chat-navigation.mjs';

test('direct contact questions in Spanish and English navigate immediately', () => {
  for (const question of [
    '¿Cómo puedo contactar a Gonzalo?',
    '¿Cómo contacto a Gonzalo?',
    '¿Cómo hago para contactarlo?',
    '¿Dónde me pongo en contacto con Gonzalo Martín Pontnau?',
    'Quiero hablar con Gonzalo',
    '¿Me pasás el correo electrónico de Gonzalo?',
    'How can I contact Gonzalo?',
    'Where can I get in touch with him?',
    'What’s Gonzalo’s email?',
    'What is his email address?'
  ]) {
    assert.deepEqual(resolveChatNavigation(question), { section: 'contact', automatic: true }, question);
  }
});

test('explicit navigation resolves only to real portfolio sections', () => {
  const page = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  for (const [question, id] of [
    ['Llevame a la sección de Contacto', 'contact'],
    ['Mostrame Sobre mí', 'about'],
    ['Go to Work Experience', 'experience'],
    ['Quiero ver los proyectos, por favor', 'projects'],
    ['Show me education and certifications', 'education']
  ]) {
    assert.deepEqual(resolveChatNavigation(question), { section: id, automatic: true }, question);
    assert.match(page, new RegExp('<section id="' + id + '"'));
  }
});

test('informational questions get a single optional link without moving the page', () => {
  for (const [question, id] of [
    ['¿Qué hizo en Spinlab?', 'experience'],
    ['¿Qué proyectos hizo?', 'projects'],
    ['Where did Gonzalo study? Tell me about his education.', 'education'],
    ['¿Quién es Gonzalo?', 'about'],
    ['¿Cómo contactó a sus clientes en Spinlab?', 'experience'],
    ['How can I contact ABB?', 'experience']
  ]) {
    assert.deepEqual(resolveChatNavigation(question), { section: id, automatic: false }, question);
  }
});

test('ambiguous, unrelated, negated and external destinations do not move the page', () => {
  for (const question of [
    '¿Cuál es su pretensión salarial?',
    '¿Qué hizo?',
    '¿Qué proyectos hizo en ABB?',
    'No me lleves al contacto. Solo quiero leer la respuesta.',
    "Don't take me to contact",
    'Abrí https://example.invalid/contacto'
  ]) {
    assert.equal(resolveChatNavigation(question), null, question);
  }
});
