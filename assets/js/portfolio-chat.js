import { resolveChatNavigation } from './portfolio-chat-navigation.mjs';

document.addEventListener('DOMContentLoaded', () => {
  const widget = document.getElementById('portfolio-chat');
  if (!widget) return;

  const toggle = widget.querySelector('#portfolio-chat-toggle');
  const hint = toggle.querySelector('.portfolio-chat-launch-hint');
  const panel = widget.querySelector('#portfolio-chat-panel');
  const close = widget.querySelector('#portfolio-chat-close');
  const title = widget.querySelector('#portfolio-chat-title');
  const body = widget.querySelector('#portfolio-chat-body');
  const intro = widget.querySelector('#portfolio-chat-intro');
  const log = widget.querySelector('#portfolio-chat-log');
  const form = widget.querySelector('#portfolio-chat-form');
  const input = widget.querySelector('#portfolio-chat-question');
  const send = widget.querySelector('#portfolio-chat-send');
  const feedback = widget.querySelector('#portfolio-chat-feedback');
  const starters = [...widget.querySelectorAll('[data-chat-starter]')];
  const viewport = window.visualViewport;

  const route = '/api/portfolio-chat';
  const endpoint = location.protocol === 'file:' ? null :
    location.hostname === 'gonzalopontnau.github.io' ? 'https://gonzalopontnau.vercel.app' + route : route;
  const copy = {
    es: {
      open: 'Abrir GonzAI, asistente del portfolio',
      collapse: 'Cerrar GonzAI',
      introHint: 'Preguntá por Gonzalo',
      launchReady: 'Respuesta lista',
      contactNavigation: 'Te llevé a Contacto. Ahí podés escribirle a Gonzalo por correo o desde el formulario. Que no se diga que mi oficina de prensa no atiende.',
      sectionNavigation: 'Te llevé a esa sección del portfolio. También hago de guía: la oficina de prensa tiene un solo empleado.',
      sectionLinks: {
        about: 'Ver Sobre mí', experience: 'Ver Experiencia', projects: 'Ver Proyectos',
        education: 'Ver Educación', contact: 'Ir a Contacto'
      },
      close: 'Cerrar GonzAI',
      log: 'Conversación',
      input: 'Tu pregunta',
      send: 'Enviar pregunta',
      placeholder: 'Escribí una pregunta…',
      thinking: 'Buscando en el portfolio…',
      localFile: 'El chat necesita un servidor. No puede responder si abrís el archivo directamente.',
      unavailable: 'El asistente todavía no está disponible. Mientras tanto, podés mirar Experiencia y Proyectos.',
      rateLimited: 'El chat llegó a su límite de consultas. Probá de nuevo más tarde.',
      invalid: 'No pude leer esa pregunta. Probá escribiéndola de nuevo.',
      connection: 'No pude responder ahora. Probá de nuevo en un momento.'
    },
    en: {
      open: 'Open GonzAI, the portfolio assistant',
      collapse: 'Close GonzAI',
      introHint: 'Ask about Gonzalo',
      launchReady: 'Reply ready',
      contactNavigation: 'I took you to Contact. You can reach Gonzalo by email or through the form there. Even a one-bot press office has to make itself useful.',
      sectionNavigation: 'I took you to that section of the portfolio. I give tours too: the press office is a one-bot operation.',
      sectionLinks: {
        about: 'View About Me', experience: 'View Experience', projects: 'View Projects',
        education: 'View Education', contact: 'Go to Contact'
      },
      close: 'Close GonzAI',
      log: 'Conversation',
      input: 'Your question',
      send: 'Send question',
      placeholder: 'Type a question…',
      thinking: 'Checking the portfolio…',
      localFile: 'The chat needs a server. It cannot reply when the page is opened as a file.',
      unavailable: 'The assistant is not available yet. You can still check Experience and Projects.',
      rateLimited: 'The chat reached its request limit. Please try again later.',
      invalid: 'I could not read that question. Try typing it again.',
      connection: 'I could not answer right now. Try again in a moment.'
    }
  };

  let previousQuestions = [];
  let pending = false;
  let feedbackKey = null;
  let launchStatus = null;
  const language = () => document.documentElement.lang === 'en' ? 'en' : 'es';

  function setFeedback(key) {
    feedbackKey = key;
    feedback.hidden = !key;
    feedback.classList.toggle('is-error', Boolean(key && key !== 'thinking'));
    feedback.textContent = key ? copy[language()][key] : '';
    if (key && !panel.hidden) body.scrollTop = body.scrollHeight;
  }

  function syncLanguage() {
    const labels = copy[language()];
    syncToggleLabel();
    close.setAttribute('aria-label', labels.close);
    log.setAttribute('aria-label', labels.log);
    input.setAttribute('aria-label', labels.input);
    input.placeholder = labels.placeholder;
    send.setAttribute('aria-label', labels.send);
    for (const link of log.querySelectorAll('[data-chat-section]')) {
      link.textContent = labels.sectionLinks[link.dataset.chatSection];
    }
    setFeedback(feedbackKey);
  }

  function syncToggleLabel() {
    const labels = copy[language()];
    const status = panel.hidden && launchStatus ? labels[launchStatus] : '';
    toggle.setAttribute('aria-label', panel.hidden ? [labels.open, status].filter(Boolean).join('. ') : labels.collapse);
    hint.textContent = status || labels.introHint;
  }

  function setLaunchStatus(status) {
    launchStatus = status;
    syncToggleLabel();
  }

  function syncControls() {
    send.disabled = !endpoint || pending || !input.value.trim();
  }

  function syncViewport() {
    // Mobile browsers may resize only the visible area, or the whole layout.
    const open = !panel.hidden;
    const visibleHeight = open && viewport?.scale === 1 ? viewport.height : window.innerHeight;
    const lostHeight = window.innerHeight - visibleHeight;
    const compact = open && (lostHeight > 100 || visibleHeight < 290);
    widget.classList.toggle('is-compact', compact);
    if (compact && lostHeight > 0) {
      const offset = Math.max(0, lostHeight - viewport.offsetTop);
      widget.style.setProperty('--chat-keyboard-offset', offset + 'px');
      widget.style.setProperty('--chat-viewport', visibleHeight + 'px');
    } else {
      widget.style.removeProperty('--chat-keyboard-offset');
      widget.style.removeProperty('--chat-viewport');
    }
  }

  function setOpen(open, { restoreFocus = true } = {}) {
    panel.hidden = !open;
    toggle.setAttribute('aria-expanded', String(open));
    if (open) launchStatus = null;
    syncToggleLabel();
    syncViewport();
    if (open) {
      title.focus({ preventScroll: true });
      body.scrollTop = body.scrollHeight;
      if (!endpoint) setFeedback('localFile');
    } else if (restoreFocus) {
      toggle.focus({ preventScroll: true });
    }
  }

  function showSection(section) {
    setOpen(false, { restoreFocus: false });
    const target = section.querySelector('h2') || section;
    if (!target.hasAttribute('tabindex')) target.tabIndex = -1;
    target.focus({ preventScroll: true });
    const hash = '#' + section.id;
    if (location.hash !== hash) history.pushState(history.state, '', hash);
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    section.scrollIntoView({ block: 'start', behavior: reduceMotion ? 'auto' : 'smooth' });
  }

  function addSectionLink(message, section) {
    const link = document.createElement('a');
    link.className = 'portfolio-chat-section-link';
    link.href = '#' + section.id;
    link.dataset.chatSection = section.id;
    link.textContent = copy[language()].sectionLinks[section.id];
    link.addEventListener('click', (event) => {
      if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      showSection(section);
    });
    message.append(link);
    if (!panel.hidden) body.scrollTop = body.scrollHeight;
  }

  function appendMessage(content, visitor) {
    const message = document.createElement('p');
    message.classList.add('portfolio-chat-message');
    if (visitor) message.classList.add('is-visitor');
    message.dir = 'auto';
    message.textContent = content;
    log.append(message);
    body.scrollTop = body.scrollHeight;
    return message;
  }

  function trimThread() {
    // The thread is not persisted or allowed to grow indefinitely.
    while (log.childElementCount > 24) log.firstElementChild.remove();
  }

  const statusFeedback = {
    400: 'invalid', 413: 'invalid', 429: 'rateLimited', 404: 'unavailable', 503: 'unavailable'
  };

  async function ask(raw, { fromStarter = false } = {}) {
    const question = raw.trim();
    if (!question || pending || !endpoint) return;
    const navigation = resolveChatNavigation(question);
    const section = navigation && document.getElementById(navigation.section);
    input.value = '';
    intro.hidden = true;
    const submitted = appendMessage(question, true);
    if (section && navigation.automatic) {
      // Navigation is a page action: show confirmed information without asking the model.
      const labels = copy[language()];
      const reply = appendMessage(section.id === 'contact' ? labels.contactNavigation : labels.sectionNavigation, false);
      addSectionLink(reply, section);
      trimThread();
      setFeedback(null);
      syncControls();
      showSection(section);
      setLaunchStatus('launchReady');
      return;
    }
    pending = true;
    syncControls();
    setFeedback('thinking');
    // A suggestion shouldn't bring up the mobile keyboard just to read the reply.
    (fromStarter ? title : input).focus({ preventScroll: true });
    let errorKey = 'connection';

    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        // Keep the Vercel session on protected previews, but not across origins.
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question, previousQuestions, language: language() }),
        signal: AbortSignal.timeout(18000)
      });
      if (!response.ok) {
        errorKey = statusFeedback[response.status] || errorKey;
        throw new Error('No answer');
      }
      if (!response.headers.get('Content-Type')?.includes('application/json')) {
        errorKey = 'unavailable';
        throw new Error('Chat endpoint unavailable');
      }
      const data = await response.json();
      if (typeof data.answer !== 'string' || !data.answer.trim()) throw new Error('Empty answer');
      const reply = appendMessage(data.answer, false);
      if (section) addSectionLink(reply, section);
      previousQuestions = [...previousQuestions, question].slice(-2);
      trimThread();
      setFeedback(null);
    } catch {
      submitted.remove();
      intro.hidden = log.childElementCount > 0;
      if (!input.value) input.value = question;
      setFeedback(errorKey);
    } finally {
      pending = false;
      syncControls();
    }
  }

  toggle.addEventListener('click', () => setOpen(panel.hidden));
  close.addEventListener('click', () => setOpen(false));
  panel.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      setOpen(false);
    }
  });
  for (const starter of starters) {
    starter.disabled = !endpoint;
    starter.addEventListener('click', () => ask(starter.textContent, { fromStarter: true }));
  }
  input.disabled = !endpoint;
  input.addEventListener('input', syncControls);
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    ask(input.value);
  });
  viewport?.addEventListener('resize', syncViewport);
  viewport?.addEventListener('scroll', syncViewport);
  window.addEventListener('resize', syncViewport);
  document.addEventListener('languageChanged', syncLanguage);
  syncLanguage();
  syncControls();
  toggle.hidden = false;
});
