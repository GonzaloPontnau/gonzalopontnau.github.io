const resume = /\b(?:cvs?|curriculums?(?: vitae)?|curriculos?|resumes?)\b/;
const document = /\b(?:pdfs?|archivos?|documentos?|files?|documents?|descargas?|downloads?)\b/;
const request = /\b(?:descarg\w*|download\w*|baj(?:ar(?:lo|los|la|las)?|o|ame)|obten\w*|pasa(?:me|s)?|facilit\w*|compart\w*|envi\w*|mand\w*|dame|me das|mostra\w*|muestr\w*|solicit\w*|quier[oe]|necesit\w*|donde|enlace\w*|links?|get|grab|find|share|send|give|open|where|want|need|request|can i (?:have|see)|can you (?:provide|show))\b/;
const cvOnly = /^(?:(?:el|su|los|las|mi|his|the|a|un|una) )?(?:(?:english|spanish) )?(?:cvs?|curriculums?(?: vitae)?|curriculos?|resumes?)(?: (?:in |en )?pdf)?(?: (?:en |in )?(?:espanol|castellano|spanish|ingles|english|es|en))?$/;
const unrelated = /\b(?:no (?:quiero|descarg\w*|baj\w*|envies|mandes|pases|necesito)|(?:don t|dont|do not|never) (?:download|send|give|want|need|share)|cualquiera menos|excepto|but not)\b/;
const aboutContents = /^(?:(?:por favor |please )?)(?:que (?:dice|incluye|habilidades|experiencia)|what (?:does|is (?:on|in)|skills|experience)|como (?:es|esta redactado)|how (?:did|was|is) .+ (?:written|structured))\b/;
const spanishVersion = /\b(?:espanol|castellano|spanish)\b/;
const englishVersion = /\b(?:ingles|english)\b/;
const followUp = /^(?:(?:y|and|tambien|also|mejor|actually) )?(?:(?:lo quiero|quiero|me gustaria|i want|i d like|envia(?:me)?|mandame|pasame|dame|send me|give me) )?(?:(?:el|la|la version|the|the version) )?(?:(?:en|in) )?(?:espanol|castellano|spanish|ingles|english|es|en)(?: (?:one|version|por favor|please))?$/;
const both = /\b(?:ambos|ambas|los dos|las dos|both|all versions|both versions)\b/;
const bothOnly = /^(?:(?:mejor|actually) )?(?:(?:en|in) )?(?:ambos|ambas|los dos|las dos|both|all)(?: (?:versiones|versions|idiomas|languages))?$/;
const linkFollowUp = /^(?:(?:y|and) )?(?:(?:dame|pasame|mandame|compartime|enviame|me das|me pasas|give me|send me|share|can i (?:get|have)|can you (?:send me|share)) )?(?:(?:el|un|los|the|a) )?(?:links?|enlaces?)(?: (?:en|in) (?:espanol|castellano|spanish|ingles|english))?$/;
const pluralLinks = /\b(?:links|enlaces)\b/;

export function resolveCvRequest(raw, previousCv = null) {
  const text = raw.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
    .replace(/\bc[.\s]+v[.\s]+s\b/g, 'cvs').replace(/\bc\.v\b/g, 'cv')
    .replace(/[^\p{L}\p{N}]+/gu, ' ').trim().replace(/^(?:por favor|please) | (?:por favor|please)$/g, '');
  if (!text || unrelated.test(text) || aboutContents.test(text) || /\bcs(?:v|vs)\b/.test(text)) return null;

  const choosingLanguage = previousCv && (followUp.test(text) || bothOnly.test(text));
  const askingForLinks = previousCv && linkFollowUp.test(text);
  const directRequest = resume.test(text) && (request.test(text) || cvOnly.test(text));
  const portfolioDocument = document.test(text) && request.test(text) &&
    /\b(?:de gonzalo|del candidato|his|candidate s|gonzalo s)\b/.test(text) &&
    !/\b(?:proyectos?|projects?|certificados?|certificaciones?|certificates?|certifications?|repositorios?|repositor(?:y|ies))\b/.test(text);
  if (!choosingLanguage && !askingForLinks && !directRequest && !portfolioDocument) return null;

  // “en” and “es” are ordinary Spanish words; only treat them as codes in a language-only response.
  const code = (choosingLanguage || cvOnly.test(text.replace(/ (?:es|en)$/, ''))) && text.match(/\b(es|en)$/)?.[1];
  const wantsSpanish = code === 'es' || spanishVersion.test(text);
  const wantsEnglish = code === 'en' || englishVersion.test(text);
  if (both.test(text) || (choosingLanguage && bothOnly.test(text)) || (wantsSpanish && wantsEnglish)) return 'both';
  if (wantsSpanish) return 'es';
  if (wantsEnglish) return 'en';
  if (pluralLinks.test(text)) return 'both';
  if (askingForLinks) return previousCv;
  return 'ask';
}

// Keep the existing menu as the only source of truth for downloadable files.
export function cvDownloadUrl(link, pageUrl) {
  if (!link) return null;
  try {
    const page = new URL(pageUrl);
    const url = new URL(link, page);
    if (!['https:', 'http:', 'file:'].includes(page.protocol) || url.protocol !== page.protocol ||
        url.host !== page.host || url.username || url.password || url.search || url.hash ||
        !url.pathname.toLowerCase().endsWith('.pdf')) return null;
    return url.href;
  } catch {
    return null;
  }
}
