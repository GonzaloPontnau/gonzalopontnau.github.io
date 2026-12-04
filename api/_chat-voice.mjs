export const SERIOUS_MARKER = '[[SERIO]]';

const SERIOUS_TONE = /\b(?:sueldo\w*|salari\w*|compensacion|compensation|disponibilidad|availability|available (?:for|to)|datos personales|personal information|direccion particular|domicilio|privacidad|privacy|sin chistes|sin bromas|sin humor|tono serio|no jokes|no humor|serious tone)\b/;
const segments = {
  es: new Intl.Segmenter('es-AR', { granularity: 'sentence' }),
  en: new Intl.Segmenter('en', { granularity: 'sentence' })
};

// These asides are about GonzAI's own press office, never extra facts about Gonzalo.
const beats = [
  {
    topic: /^(?:hola|buenas|hey|hello|hi|quien sos|who are you)\W*$/,
    es: [
      'La oficina es chica: entro en un botón.',
      'En mi oficina de prensa somos uno; las reuniones de equipo duran poco.'
    ],
    en: [
      'My office is small: I fit inside a button.',
      'The press office is a team of one, so staff meetings are short.'
    ]
  },
  {
    topic: /\b(?:llmops|benchmarks?|evalu\w*|metrica\w*)\b/,
    es: [
      'Mi oficina de prensa votó por el modelo con mejor nombre; por suerte, el benchmark no se decide así.',
      'Mi oficina de prensa tenía listo un gráfico con flecha para arriba, pero alguien pidió casos de negocio.'
    ],
    en: [
      'My press office voted for the model with the best name; luckily, that is not how benchmarks work.',
      'My press office had an upward arrow ready to go, but someone asked for actual business cases.'
    ]
  },
  {
    topic: /\b(?:gpu\w*|proxmo\w*|inferencia|inference|on-prem\w*|fine[ -]?tuning|pesos abiertos|open[ -]weight)\b/,
    es: [
      'Mi oficina de prensa quiso hacer un chiste de GPU, pero se quedó sin VRAM.',
      'Mi oficina de prensa dejó las nubes en el folleto; hoy estamos hablando de máquinas.'
    ],
    en: [
      'My press office tried to make a GPU joke, but it ran out of VRAM.',
      'My press office left the clouds in the brochure; today we are talking about actual machines.'
    ]
  },
  {
    topic: /\b(?:spin[ -]?lab|cowork|artifacts?|reutiliz\w*|reusab\w*|automat\w*|prototip\w*|prototyp\w*)\b/,
    es: [
      'Yo ya estaba por abrir la demo; menos mal que alguien preguntó qué problema había que resolver.',
      'En mi folleto iba a decir «sinergia». Por suerte, alcanzaba con contar qué hizo.'
    ],
    en: [
      'I was already reaching for the demo button; good thing someone asked what problem it was supposed to solve.',
      'My brochure was going to say “synergy.” Turns out we could just say what he did.'
    ]
  },
  {
    topic: /\b(?:contrat\w*|hire|hiring|candidat\w*|comunica\w*|communicat\w*|coordina\w*|equipo\w*|teams?)\b/,
    es: [
      'Yo había preparado tres siglas para impresionarte; parece que no hacían falta.',
      'Mi oficina de prensa quiso vender hablar claro como un superpoder, pero se quedó sin capas.'
    ],
    en: [
      'I had three acronyms ready to impress you; turns out we did not need any of them.',
      'My press office almost listed clear communication as a superpower, but we ran out of capes.'
    ]
  },
  {
    topic: /\b(?:abb|produccion|production|deploy\w*|ship\w*|project\w*|proyecto\w*)\b/,
    es: [
      'Si fuera por mi oficina de prensa, la demo ya tendría alfombra roja.',
      'Mi oficina de prensa pidió un eslogan; yo prefiero que hable el trabajo.'
    ],
    en: [
      'If it were up to my press office, the demo would already have a red carpet.',
      'My press office asked for a tagline; I would rather let the work do the talking.'
    ]
  }
];

const houseVoice = {
  es: ['No soy imparcial: hasta el nombre me lo puso él.', 'No cobro comisión por decirlo; de hecho, no cobro.'],
  en: ['I am not exactly impartial: he even picked my name.', 'I do not get a commission for saying that. Actually, I do not get paid.']
};

function pickBeat(question, language) {
  const pool = (beats.find(({ topic }) => topic.test(question)) || houseVoice)[language];
  const key = [...question].reduce((hash, char) => (Math.imul(hash, 31) + char.codePointAt(0)) >>> 0, 0);
  return pool[key % pool.length];
}

export function renderPortfolioReply(raw, question, language, limit = 2600) {
  // Only the separate, validated action IDs can deliver destinations.
  const clean = raw.replace(/\[\[\s*SERIO\s*\]\]/gi, '')
    .replace(/\[([^\]\n]+)\]\((?:https?:\/\/|mailto:|\/|#)[^\s]*?\)/gi, '$1')
    .replace(/\b(?:https?:\/\/|mailto:|www\.)\S+/gi, '').trim();
  const normalized = question.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');
  if (!clean || /^\s*\[\[\s*SERIO\s*\]\]/i.test(raw) || SERIOUS_TONE.test(normalized)) {
    return clean.slice(0, limit);
  }

  const aside = pickBeat(normalized, language);
  // Don't splice comedy into a Markdown cell, emphasis span or list item.
  if (/(?:^\s*(?:\||#{1,6} |[-*+] |\d+\. )|\*\*|\*[^*\n]+\*|_[^_\n]+_|`)/m.test(clean)) {
    const available = limit - aside.length - 2;
    let block = clean.slice(0, available).trimEnd();
    if (clean.length > available && block.includes('\n')) block = block.slice(0, block.lastIndexOf('\n')).trimEnd();
    return block ? block + '\n\n' + aside : aside.slice(0, limit);
  }
  const body = clean.slice(0, limit - aside.length - 2).trimEnd();
  const { value: first } = segments[language].segment(body)[Symbol.iterator]().next();
  const rest = first ? body.slice(first.segment.length) : '';
  const separator = rest.startsWith('\n') || first?.segment.includes('\n') ? '\n' : ' ';
  return [first?.segment.trimEnd(), aside].filter(Boolean).join(' ') +
    (rest.trimStart() ? separator + rest.trimStart() : '');
}
