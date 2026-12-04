const ENGLISH = /\b(?:what|which|how|why|who|where|when|does|did|could|would|should|tell|about|the|his|he|hi|hello|hey|download|please|want|need|send)\b/gi;
const SPANISH = /(?:[¿¡]|\b(?:qu[eé]|c[oó]mo|cu[aá]l|qui[eé]n|d[oó]nde|cu[aá]ndo|hizo|trabaj[oó]|contame|decime|dime|sobre|sus|tiene|hola|buenas|descarg\w*|quiero|necesito|pasame|p[aá]same|dame|por favor)\b)/gi;

export function replyLanguage(question, fallback) {
  const english = (question.match(ENGLISH) || []).length;
  const spanish = (question.match(SPANISH) || []).length;
  return english > spanish ? 'en' : spanish > english ? 'es' : fallback;
}
