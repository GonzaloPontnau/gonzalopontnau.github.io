import {
  HISTORY_ACTION_LIMIT, HISTORY_SNIPPET_LIMIT, HISTORY_TURNS, publicAction, resolvePortfolioActions
} from './portfolio-chat-actions.mjs';
import { appendFormattedReply } from './portfolio-chat-format.mjs';
import { navigateToSection } from './section-navigation.mjs';

document.addEventListener('DOMContentLoaded', () => {
  const widget = document.getElementById('portfolio-chat');
  if (!widget) return;

  const toggle = widget.querySelector('#portfolio-chat-toggle');
  const panel = widget.querySelector('#portfolio-chat-panel');
  const panelRegions = [...panel.children];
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
  const motionPreference = window.matchMedia('(prefers-reduced-motion: reduce)');
  const actions = new Map();
  for (const node of document.querySelectorAll('[data-gonzai-section][id], a[data-gonzai-link]')) {
    const section = node.hasAttribute('data-gonzai-section');
    const action = publicAction({
      id: section ? node.id : node.dataset.gonzaiLink,
      es: node.dataset.gonzaiLabel,
      en: node.dataset.gonzaiLabelEn,
      href: section ? undefined : node.getAttribute('href') ?? ''
    });
    if (action) actions.set(action.id, action);
  }
  const fallbackIds = ['linkedin', 'cv-es', 'cv-en', 'contact'];
  const fallback = document.createElement('div');
  fallback.hidden = true;
  feedback.after(fallback);

  const route = '/api/portfolio-chat';
  const endpoint = location.protocol === 'file:' ? null :
    location.hostname === 'gonzalopontnau.github.io' ? 'https://gonzalopontnau.vercel.app' + route : route;
  const copy = {
    es: {
      open: 'Abrir GonzAI, asistente del portfolio',
      collapse: 'Cerrar GonzAI',
      launchReady: 'Respuesta lista',
      close: 'Cerrar GonzAI',
      log: 'Conversación',
      input: 'Tu pregunta',
      send: 'Enviar pregunta',
      placeholder: 'Escribí una pregunta…',
      thinking: 'Buscando en el portfolio…',
      localFile: 'El chat necesita un servidor. No puede responder si abrís el archivo directamente.',
      unavailable: 'Ahora no puedo responder. Mientras tanto, acá tenés los enlaces del portfolio.',
      invalid: 'No pude leer esa pregunta. Probá escribiéndola de nuevo.',
      connection: 'No pude responder ahora. Probá de nuevo en un momento.',
      links: 'Enlaces del portfolio',
      tableLabel: 'Tabla de la respuesta',
      scrollHint: 'Deslizá la tabla para ver más columnas.'
    },
    en: {
      open: 'Open GonzAI, the portfolio assistant',
      collapse: 'Close GonzAI',
      launchReady: 'Reply ready',
      close: 'Close GonzAI',
      log: 'Conversation',
      input: 'Your question',
      send: 'Send question',
      placeholder: 'Type a question…',
      thinking: 'Checking the portfolio…',
      localFile: 'The chat needs a server. It cannot reply when the page is opened as a file.',
      unavailable: 'I can’t reply right now, but you can still use these portfolio links.',
      invalid: 'I could not read that question. Try typing it again.',
      connection: 'I could not answer right now. Try again in a moment.',
      links: 'Portfolio links',
      tableLabel: 'Table in the reply',
      scrollHint: 'Scroll the table to see more columns.'
    }
  };

  let conversation = [];
  let pending = false;
  let feedbackKey = null;
  let launchStatus = null;
  let isOpen = false;
  let panelMotion = null;
  const language = () => document.documentElement.lang === 'en' ? 'en' : 'es';
  const tables = new ResizeObserver((entries) => {
    for (const { target } of entries) {
      target.nextElementSibling.hidden = target.scrollWidth <= target.clientWidth + 1;
    }
  });

  function setFeedback(key) {
    feedbackKey = key;
    feedback.hidden = !key;
    feedback.classList.toggle('is-error', Boolean(key && key !== 'thinking'));
    feedback.textContent = key ? copy[language()][key] : '';
    const showLinks = ['unavailable', 'connection'].includes(key);
    fallback.hidden = !showLinks;
    fallback.replaceChildren();
    if (showLinks) appendActions(fallback, fallbackIds, language());
    if (key && isOpen) body.scrollTop = body.scrollHeight;
  }

  function syncLanguage() {
    const labels = copy[language()];
    syncToggleLabel();
    close.setAttribute('aria-label', labels.close);
    log.setAttribute('aria-label', labels.log);
    input.setAttribute('aria-label', labels.input);
    input.placeholder = labels.placeholder;
    send.setAttribute('aria-label', labels.send);
    setFeedback(feedbackKey);
  }

  function syncToggleLabel() {
    const labels = copy[language()];
    const status = !isOpen && launchStatus ? labels[launchStatus] : '';
    toggle.setAttribute('aria-label', !isOpen ? [labels.open, status].filter(Boolean).join('. ') : labels.collapse);
  }

  function syncControls() {
    send.disabled = pending || !input.value.trim();
  }

  function syncViewport() {
    // Mobile browsers may resize only the visible area, or the whole layout.
    const open = isOpen;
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
    if (isOpen === open) return;
    isOpen = open;
    if (open) panel.hidden = false;
    panel.inert = !open;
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
    animatePanel(open);
  }

  function animatePanel(open) {
    if (typeof panel.animate !== 'function') {
      panel.hidden = !open;
      return;
    }

    let interrupted;
    let regionOpacity;
    if (panelMotion) {
      const { transform, opacity, borderRadius } = getComputedStyle(panel);
      interrupted = { transform, opacity, borderRadius };
      regionOpacity = panelRegions.map((region) => Number(getComputedStyle(region).opacity));
      panelMotion.surface.cancel();
      panelMotion.regions.forEach((animation) => animation.cancel());
    }

    const launcher = toggle.getBoundingClientRect();
    const spatial = !motionPreference.matches && launcher.width > 0;
    const duration = spatial ? (open ? 460 : 245) : (open ? 185 : 130);
    const out = 'cubic-bezier(0.16, 1, 0.3, 1)';
    let frames;
    if (spatial) {
      // Invert the final panel from its bottom-right corner so it starts in the actual capsule.
      const frame = panel.getBoundingClientRect();
      const scaleX = Math.min(1, launcher.width / frame.width);
      const scaleY = Math.min(1, launcher.height / frame.height);
      const dockRadius = launcher.height / 2;
      const docked = {
        transform: `translate(${launcher.right - frame.right}px, ${launcher.bottom - frame.bottom}px) scale(${scaleX}, ${scaleY})`,
        borderRadius: `${dockRadius / scaleX}px / ${dockRadius / scaleY}px`,
        opacity: open ? 0.70 : 0.16
      };
      const resting = { transform: 'none', opacity: 1, borderRadius: getComputedStyle(panel).borderRadius };
      const from = interrupted || (open ? docked : resting);
      frames = [{ ...from, easing: open ? 'cubic-bezier(0.25, 0.6, 0.3, 1)' : 'cubic-bezier(0.41, 0, 0.72, 0.77)' }];
      if (open && !interrupted) {
        frames.push({ offset: 0.68, transform: 'translateY(3px) scale(0.985, 0.94)', opacity: 1, borderRadius: '23px', easing: out });
      }
      frames.push(open ? resting : docked);
    } else {
      // Respect reduced motion (and very short viewports): dissolve in place, no zoom or slide.
      frames = [
        { opacity: interrupted?.opacity ?? (open ? 0.18 : 1), easing: 'ease-out' },
        { opacity: open ? 1 : 0 }
      ];
    }

    panel.classList.toggle('is-morphing', spatial);
    const surface = panel.animate(frames, { duration, fill: 'both' });
    const regions = spatial ? panelRegions.map((region, i) => region.animate(
      open ? [
        { opacity: regionOpacity?.[i] ?? 0 },
        { offset: 0.25, opacity: regionOpacity?.[i] ?? 0, easing: out },
        { offset: 0.82, opacity: 1 },
        { opacity: 1 }
      ] : [
        { opacity: regionOpacity?.[i] ?? 1, easing: 'ease-in' },
        { offset: 0.57, opacity: 0 },
        { opacity: 0 }
      ], { duration, fill: 'both' }
    )) : [];
    panelMotion = { surface, regions };
    surface.finished.then(() => {
      if (panelMotion?.surface !== surface) return;
      panel.hidden = !isOpen;
      panel.classList.remove('is-morphing');
      panelMotion = null;
      surface.cancel();
      regions.forEach((region) => region.cancel());
    }, () => {});
  }

  function showSection(action, { replyReady = false } = {}) {
    const section = document.getElementById(action.id);
    if (!section?.hasAttribute('data-gonzai-section')) return;
    // On a small display the panel would cover the destination. The reply stays in the chat.
    if (window.matchMedia('(max-width: 767px), (max-height: 440px)').matches || widget.classList.contains('is-compact')) {
      setOpen(false, { restoreFocus: false });
      if (replyReady) {
        launchStatus = 'launchReady';
        syncToggleLabel();
      }
    }
    navigateToSection(section);
  }

  function appendActions(container, ids, locale) {
    const group = document.createElement('div');
    group.className = 'portfolio-chat-actions';
    group.setAttribute('role', 'group');
    group.setAttribute('aria-label', copy[locale].links);
    for (const id of ids) {
      const action = actions.get(id);
      if (!action) continue;
      const link = document.createElement('a');
      link.href = action.href;
      link.textContent = action.names[locale];
      if (action.kind === 'download') {
        link.setAttribute('download', '');
      } else if (action.kind === 'website') {
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
      } else if (action.kind === 'email') {
        link.textContent = action.href.slice('mailto:'.length);
        link.setAttribute('aria-label', action.names[locale] + ': ' + link.textContent);
      } else {
        link.addEventListener('click', (event) => {
          if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
          event.preventDefault();
          showSection(action);
        });
      }
      group.append(link);
    }
    if (group.childElementCount) container.append(group);
  }

  function appendMessage(content, visitor, { locale = language(), ids = [] } = {}) {
    const message = document.createElement(visitor ? 'p' : 'div');
    message.classList.add('portfolio-chat-message');
    if (visitor) message.classList.add('is-visitor');
    message.dir = 'auto';
    if (visitor) {
      message.textContent = content;
    } else {
      message.lang = locale;
      appendFormattedReply(document, message, content, copy[locale]);
      appendActions(message, ids, locale);
    }
    log.append(message);
    for (const table of message.querySelectorAll('.portfolio-chat-table-scroll')) tables.observe(table);
    if (isOpen) {
      body.scrollTop = body.scrollHeight;
      const top = message.getBoundingClientRect().top - body.getBoundingClientRect().top;
      if (top < 8) body.scrollTop += top - 8;
    }
    return message;
  }

  function trimThread() {
    // The thread is not persisted or allowed to grow indefinitely.
    while (log.childElementCount > 24) {
      const oldest = log.firstElementChild;
      for (const table of oldest.querySelectorAll('.portfolio-chat-table-scroll')) tables.unobserve(table);
      oldest.remove();
    }
  }

  const statusFeedback = {
    400: 'invalid', 413: 'invalid', 429: 'unavailable', 404: 'unavailable', 503: 'unavailable'
  };

  async function ask(raw, { fromStarter = false } = {}) {
    const question = raw.trim();
    if (!question || pending) return;
    if (!endpoint) {
      setFeedback('localFile');
      return;
    }
    input.value = '';
    intro.hidden = true;
    const submitted = appendMessage(question, true);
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
        body: JSON.stringify({ question, history: conversation, language: language() }),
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
      const locale = ['es', 'en'].includes(data.language) ? data.language : language();
      const plan = resolvePortfolioActions(data, actions);
      conversation = [...conversation, {
        question, answer: data.answer.slice(0, HISTORY_SNIPPET_LIMIT),
        actions: plan.actions.slice(0, HISTORY_ACTION_LIMIT), language: locale
      }].slice(-HISTORY_TURNS);
      setFeedback(null);
      appendMessage(data.answer, false, { locale, ids: plan.actions });
      trimThread();
      if (isOpen && plan.scrollTo) showSection(actions.get(plan.scrollTo), { replyReady: true });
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

  toggle.addEventListener('click', () => setOpen(!isOpen));
  close.addEventListener('click', () => setOpen(false));
  panel.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      setOpen(false);
    }
  });
  for (const starter of starters) {
    starter.addEventListener('click', () => ask(starter.textContent, { fromStarter: true }));
  }
  input.addEventListener('input', syncControls);
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    ask(input.value);
  });
  viewport?.addEventListener('resize', syncViewport);
  viewport?.addEventListener('scroll', syncViewport);
  window.addEventListener('resize', syncViewport);
  document.addEventListener('languageChanged', syncLanguage);
  motionPreference.addEventListener('change', () => {
    if (panelMotion && motionPreference.matches) animatePanel(isOpen);
  });
  syncLanguage();
  syncControls();
  toggle.hidden = false;
});
