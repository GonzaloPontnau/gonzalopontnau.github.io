import assert from 'node:assert/strict';
import test from 'node:test';
import { cvDownloadUrl, resolveCvRequest } from '../assets/js/portfolio-chat-cv.mjs';

test('recognizes CV and résumé download requests without mistaking CVs for CSV files', () => {
  for (const prompt of [
    'dime como descargo los cvs',
    'dame para descargar el CV',
    'quiero descargar los CVs del candidato',
    '¿Me pasás el currículum de Gonzalo?',
    'Where can I download the candidate’s résumé?',
    'Can I get his CV as a PDF?',
    'Descargar el C.V.',
    'Download the résumé'
  ]) assert.equal(resolveCvRequest(prompt), 'ask', prompt);

  for (const prompt of [
    '¿Cómo descargo unos CSV?',
    'What does his CV say about ABB?',
    '¿Qué experiencia dice su CV que tiene en Spinlab?',
    'No quiero descargar el CV.',
    'Pasame los certificados PDF de Gonzalo',
    '¿Qué idiomas habla Gonzalo?',
    '¿Cómo navego a Contacto?',
    'dame los links',
    'English',
    'en inglés'
  ]) assert.equal(resolveCvRequest(prompt), null, prompt);
});

test('uses an explicit CV version or a follow-up choice without requiring the CV noun again', () => {
  for (const [prompt, choosing, expected] of [
    ['Quiero el CV en inglés', false, 'en'],
    ['CV en inglés', false, 'en'],
    ['CV EN', false, 'en'],
    ['Please send me the Spanish résumé', false, 'es'],
    ['¿Me pasás los CVs en español e inglés?', false, 'both'],
    ['Download both CVs', false, 'both'],
    ['en inglés', true, 'en'],
    ['English please', true, 'en'],
    ['mejor en español', true, 'es'],
    ['quiero la versión en inglés', true, 'en'],
    ['In Spanish', true, 'es'],
    ['EN', true, 'en'],
    ['las dos versiones', true, 'both'],
    ['in both languages', true, 'both'],
    ['¿Habla inglés?', true, null],
    ['No lo quiero en inglés', true, null]
  ]) assert.equal(resolveCvRequest(prompt, choosing ? 'ask' : null), expected, prompt);
});

test('resolves short follow-up link requests only when the immediate context is a CV', () => {
  for (const [prompt, previousCv, expected] of [
    ['dame los links', 'ask', 'both'],
    ['Can you send me the links?', 'ask', 'both'],
    ['pasame el enlace', 'en', 'en'],
    ['the link please', 'ask', 'ask'],
    ['dame los links en español', 'both', 'es'],
    ['dame los enlaces del CV', null, 'both'],
    ['dame los links de los proyectos', 'ask', null],
    ['el enlace de LinkedIn', 'en', null],
    ['dame los links', null, null],
    ['send me the link', null, null]
  ]) assert.equal(resolveCvRequest(prompt, previousCv), expected, prompt);
});

test('only resolves local PDF links against the actual portfolio URL', () => {
  for (const origin of ['https://gonzalopontnau.vercel.app', 'https://gonzalopontnau.github.io']) {
    const page = origin + '/';
    assert.equal(cvDownloadUrl('./assets/images/CV-2026 (EN).pdf', page), origin + '/assets/images/CV-2026%20(EN).pdf');
    for (const candidate of ['https://example.com/cv.pdf', 'javascript:void(0)', './cv.html', './cv.pdf#test', './cv.pdf?x=1', '']) {
      assert.equal(cvDownloadUrl(candidate, page), null, candidate);
    }
  }
});
