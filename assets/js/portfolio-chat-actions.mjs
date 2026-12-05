// Shared by the server and the browser. Destinations come from published HTML, not the LLM.
const ID = /^[a-z][a-z0-9-]{0,47}$/;
const EMAIL = /^mailto:[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,63}$/i;
const ASSET_BASE = 'https://portfolio.invalid/';

export const HISTORY_TURNS = 2;
export const HISTORY_SNIPPET_LIMIT = 240;
export const HISTORY_ACTION_LIMIT = 12;

export function publicAction({ id, es, en, href }) {
  if (typeof id !== 'string' || !ID.test(id) || ['none', 'stay'].includes(id) || !es?.trim() || !en?.trim()) return null;
  const names = { es: es.trim(), en: en.trim() };
  if (href === undefined) return { id, names, kind: 'section', href: '#' + id };
  if (typeof href !== 'string' || !href || /[\\\u0000-\u001f\u007f]/.test(href)) return null;
  if (EMAIL.test(href)) return { id, names, kind: 'email', href };

  try {
    if (/^(?:\.\/|\/)assets\/images\//.test(href)) {
      const url = new URL(href, ASSET_BASE);
      if (url.href.startsWith(ASSET_BASE + 'assets/images/') && !url.search && !url.hash &&
          /\.pdf$/i.test(url.pathname) && !/%(?:2f|5c)/i.test(url.pathname)) {
        return { id, names, kind: 'download', href: url.pathname };
      }
    } else if (/^https:\/\//i.test(href)) {
      const url = new URL(href);
      if (url.protocol === 'https:' && !url.username && !url.password) {
        return { id, names, kind: 'website', href: url.href };
      }
    }
  } catch {
    // An invalid destination isn't an available action.
  }
  return null;
}

export function resolvePortfolioActions(plan, catalog) {
  const ids = Array.isArray(plan?.actions) ? plan.actions : [];
  const scrollTo = catalog.get(plan?.scrollTo)?.kind === 'section' ? plan.scrollTo : null;
  const actions = [...new Set(ids.filter((id) => catalog.has(id)))];
  // Offer a repeatable in-chat link whether or not the auto scroll can run.
  if (scrollTo && !actions.includes(scrollTo)) actions.push(scrollTo);
  return { actions, scrollTo };
}

export function materializePortfolioPlan(plan, catalog) {
  const { actions } = resolvePortfolioActions({ actions: plan.actions }, catalog);
  // Email plus the Contact section is a complete navigation action, not two unrelated links.
  const contactOnly = actions.includes('email') &&
    actions.every(id => ['email', 'contact', 'contact-form'].includes(id));
  let scrollTo = plan.mode === 'delivery' ? null : plan.scrollTo;
  if (contactOnly && actions.includes('contact')) scrollTo = 'contact';
  else if (plan.scrollTo === 'stay') scrollTo = null;
  else if (contactOnly && (!scrollTo || scrollTo === 'none')) scrollTo = 'contact';
  return resolvePortfolioActions({ actions, scrollTo }, catalog);
}
