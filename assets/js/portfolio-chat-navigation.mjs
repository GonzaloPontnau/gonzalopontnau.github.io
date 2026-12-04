// Only the visitor's question can trigger navigation, never model output.
const sectionNames = [
  ['contact', /^(?:contacto|contact|contactame|contact me|contact details|contact info|datos de contacto)$/],
  ['about', /^(?:sobre mi|sobre gonzalo|about|about me|about gonzalo|perfil|profile|biografia|bio)$/],
  ['experience', /^(?:(?:experiencia|experience)(?: laboral)?|work experience|experiencia de gonzalo)$/],
  ['projects', /^(?:proyectos|mis proyectos|sus proyectos|projects|my projects|his projects)$/],
  ['education', /^(?:educacion(?: y certificaciones)?|formacion(?: academica)?|education(?: and certifications)?|certificaciones|certifications)$/]
];

const goToSection = /^(?:por favor |please )?(?:llevame|lleva me|mandame|redirigime|dirigime|mostrame|muestrame|quiero (?:ir|ver)|ir|anda|ve|abri|abre|take me|send me|redirect me|show me|go|open|scroll|i want (?:to see|to go)) (?:a la |a los |al |a |hacia |to the |to |the |la |los |las |el )?(?:seccion (?:de la |de los |de |del )?|section (?:for |on )?)?/;
const noNavigation = /\b(?:no (?:me )?(?:lleves|mandes|redirijas|muestres|abras|desplaces|hagas scroll)|(?:do not|don t|dont|never) (?:take|send|redirect|show|open|scroll))\b/;
const contactRequest = [
  /\b(?:como|donde|por donde|quiero) (?:(?:puedo|podria|podemos|hago para|me|se|lo|le|te) ){0,4}(?:contactar(?:lo|te|le|me)?|contacto|ponerme en contacto|pongo en contacto|comunicarme|escribir(?:le|te)?|hablar)(?:(?: a| con| de)? (?:gonzalo(?: martin)?(?: pontnau)?|vos|el|contigo)\b|$)/,
  /\b(?:how|where) (?:(?:can|could|do|should|i|we|to) ){0,5}(?:contact|reach(?: out to)?|get in touch(?: with)?|email|message)(?: (?:gonzalo(?: martin)?(?: pontnau)?|him|you)\b|$)/,
  /^(?:(?:cual es|donde encuentro|me (?:pasas|das|compartis)|pasame|dame|what is|what s|where can i find|can i (?:have|get)|can you (?:share|give me)) )?(?:(?:el|su|tu|his|your|the) )?(?:correo(?: electronico)?|e mail|email(?: address)?|mail|contacto|datos de contacto|contact info)(?: de gonzalo(?: pontnau)?)?$/,
  /\b(?:gonzalo(?: pontnau)? s|his|your) (?:email(?: address)?|contact details|contact info)\b/
];
const relatedTopics = [
  ['experience', /\b(?:experiencia|experience|spinlab|abb|outlier|puestos|roles|trabaj(?:o|os|a|aba|aste)|work experience)\b/],
  ['projects', /\b(?:proyectos?|projects?|repositorios?|repositor(?:y|ies))\b/],
  ['education', /\b(?:educacion|education|formacion|studies|studied|estudios|estudio|certificaciones?|certifications?|universidad|university|utn)\b/],
  ['about', /\b(?:quien es gonzalo|who is gonzalo|sobre gonzalo|about gonzalo|biografia|biography)\b/]
];

export function resolveChatNavigation(raw) {
  const question = raw.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ').trim().replace(/ (?:por favor|please)$/, '');
  if (noNavigation.test(question)) return null;

  const explicit = question.replace(goToSection, '');
  const section = sectionNames.find(([, pattern]) => pattern.test(explicit));
  if (section) return { section: section[0], automatic: true };
  if (contactRequest.some(pattern => pattern.test(question))) {
    return { section: 'contact', automatic: true };
  }

  const matches = relatedTopics.filter(([, pattern]) => pattern.test(question));
  return matches.length === 1 ? { section: matches[0][0], automatic: false } : null;
}
