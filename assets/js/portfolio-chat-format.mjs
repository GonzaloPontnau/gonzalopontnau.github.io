// This small Markdown subset never interprets incoming HTML, URLs or attributes.
const inline = /(`[^`\n]+`|\*\*[^*\n]+\*\*|\*[^*\n]+\*|_[^_\n]+_)/g;
const listItem = /^([-*+]|\d+\.) +(.+)$/;
const heading = /^#{1,6} +(.+)$/;

function addInline(document, target, text) {
  let cursor = 0;
  for (const match of text.matchAll(inline)) {
    const part = match[0];
    if (match.index > cursor) target.append(document.createTextNode(text.slice(cursor, match.index)));
    const edge = part.startsWith('**') ? 2 : 1;
    const element = document.createElement(edge === 2 ? 'strong' : part[0] === '`' ? 'code' : 'em');
    element.textContent = part.slice(edge, -edge);
    target.append(element);
    cursor = match.index + part.length;
  }
  if (cursor < text.length) target.append(document.createTextNode(text.slice(cursor)));
}

function cells(line) {
  if (!line?.includes('|')) return null;
  return line.replace(/^\||(?<!\\)\|$/g, '').split(/(?<!\\)\|/)
    .map((cell) => cell.trim().replaceAll('\\|', '|'));
}

function tableHeader(lines, index) {
  const header = cells(lines[index]);
  const alignment = cells(lines[index + 1]);
  if (!header || header.length < 2 || alignment?.length !== header.length ||
      !alignment.every((cell) => /^:?-{3,}:?$/.test(cell))) return null;
  return header;
}

export function appendFormattedReply(document, target, text, { tableLabel, scrollHint }) {
  const lines = text.replace(/\r\n?/g, '\n').split('\n').map((line) => line.trim());
  const add = (parent, tag, content) => {
    const element = document.createElement(tag);
    if (content) addInline(document, element, content);
    parent.append(element);
    return element;
  };

  for (let index = 0; index < lines.length;) {
    const line = lines[index];
    if (!line) {
      index++;
      continue;
    }
    const header = tableHeader(lines, index);
    const item = line.match(listItem);
    const title = line.match(heading);
    if (header) {
      target.classList.add('has-table');
      const scroller = add(target, 'div');
      scroller.className = 'portfolio-chat-table-scroll';
      scroller.tabIndex = 0;
      scroller.setAttribute('role', 'region');
      scroller.setAttribute('aria-label', tableLabel);
      const table = add(scroller, 'table');
      const head = add(add(table, 'thead'), 'tr');
      for (const label of header) add(head, 'th', label).scope = 'col';
      const body = add(table, 'tbody');
      index += 2;
      let row;
      while ((row = cells(lines[index]))?.length === header.length) {
        const tr = add(body, 'tr');
        for (const cell of row) add(tr, 'td', cell);
        index++;
      }
      const hint = add(target, 'small', scrollHint);
      hint.className = 'portfolio-chat-table-hint';
      hint.hidden = true;
    } else if (item) {
      const ordered = item[1].endsWith('.');
      const list = add(target, ordered ? 'ol' : 'ul');
      if (ordered && Number.parseInt(item[1], 10) > 1) list.start = Number.parseInt(item[1], 10);
      let next = item;
      while (next && next[1].endsWith('.') === ordered) {
        add(list, 'li', next[2]);
        next = lines[++index]?.match(listItem);
      }
    } else if (title) {
      add(target, 'h3', title[1]);
      index++;
    } else {
      const paragraph = [line];
      while (lines[++index] && !tableHeader(lines, index) && !listItem.test(lines[index]) && !heading.test(lines[index])) {
        paragraph.push(lines[index]);
      }
      add(target, 'p', paragraph.join('\n'));
    }
  }
}
