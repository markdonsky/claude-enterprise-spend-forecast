// Notes keep simple formatting. Everything else is removed, because pasted text can hold anything.
const KEPT = ['B', 'STRONG', 'I', 'EM', 'U', 'UL', 'OL', 'LI', 'P', 'DIV', 'BR', 'A'];
const DROPPED = ['SCRIPT', 'STYLE', 'TEMPLATE', 'TITLE'];

export function cleanHtml(html) {
  const page = new DOMParser().parseFromString(html, 'text/html');
  const clean = (node) => {
    if (node.nodeType === Node.TEXT_NODE) return document.createTextNode(node.textContent);
    if (node.nodeType !== Node.ELEMENT_NODE || DROPPED.includes(node.tagName)) return null;
    const isKept = KEPT.includes(node.tagName);
    const copy = isKept ? document.createElement(node.tagName) : document.createDocumentFragment();
    if (node.tagName === 'A' && /^(https?:|mailto:)/i.test(node.getAttribute('href') ?? '')) {
      copy.href = node.getAttribute('href');
      copy.target = '_blank';
      copy.rel = 'noreferrer';
    }
    copy.append(...[...node.childNodes].map(clean).filter(Boolean));
    return copy;
  };
  const box = document.createElement('div');
  box.append(...[...page.body.childNodes].map(clean).filter(Boolean));
  return box.innerHTML;
}

const escaped = (text) =>
  text.replace(
    /[&<>"]/g,
    (sign) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[sign],
  );
const LINK = /\bhttps?:\/\/[^\s<>"]*[^\s<>".,;:!?)'’”]/g;
/** Typed notes, with their web addresses as links. */
export function withLinks(text) {
  const parts = [];
  let end = 0;
  for (const { 0: address, index } of text.trim().matchAll(LINK)) {
    parts.push(escaped(text.trim().slice(end, index)));
    parts.push(`<a href="${escaped(address)}">${escaped(address)}</a>`);
    end = index + address.length;
  }
  parts.push(escaped(text.trim().slice(end)));
  return parts.join('').replace(/\n/g, '<br>');
}

/** The same notes as plain text, for files. */
export function plainText(html = '') {
  const page = new DOMParser().parseFromString(
    html.replace(/<li>/gi, '\n<li>- ').replace(/<(br|p|div)>|<\/(p|div|ul|ol)>/gi, '\n$&'),
    'text/html',
  );
  return page.body.textContent.replace(/\n{3,}/g, '\n\n').trim();
}
