// Turns a chart on the page into a PNG, so it can be pasted elsewhere. It copies each element's computed style
// inline, draws the copy as an SVG image, then paints that onto a canvas. No outside library, and nothing leaves the
// browser.

const SKIP = '[data-no-copy]';
const SIZES = new Set(['width', 'height', 'inline-size', 'block-size', 'min-width', 'max-width']);

/** A copy of the element with every computed style written inline, and nothing marked data-no-copy. */
function inlineCopy(source) {
  const copy = source.cloneNode(false);
  if (source.nodeType === Node.ELEMENT_NODE) {
    const style = getComputedStyle(source);
    // Text sizes itself, so a label never wraps if the picture's font runs a little wider than the page's.
    const hasText = [...source.childNodes].some(
      (child) => child.nodeType === Node.TEXT_NODE && child.textContent.trim(),
    );
    // A row that wraps can grow, if its labels need another line in the picture.
    const wraps = style.flexWrap === 'wrap';
    for (const name of style)
      if (!((hasText || wraps) && SIZES.has(name)))
        copy.style.setProperty(name, style.getPropertyValue(name));
    // Short labels stay on one line. Sentences wrap as usual.
    if (hasText && source.textContent.trim().length <= 40) copy.style.whiteSpace = 'nowrap';
    // Form fields keep what's typed in them, not their starting value.
    if ('value' in source && source.tagName !== 'BUTTON') copy.setAttribute('value', source.value);
    for (const child of source.childNodes) {
      if (child.nodeType === Node.ELEMENT_NODE && child.matches(SKIP)) continue;
      copy.appendChild(inlineCopy(child));
    }
  }
  return copy;
}

/** The first background color behind an element that isn't transparent, so the image isn't see-through. */
function backgroundOf(element) {
  for (let at = element; at; at = at.parentElement) {
    const color = getComputedStyle(at).backgroundColor;
    if (color && color !== 'transparent' && !/rgba\(.*,\s*0\)$/.test(color)) return color;
  }
  return '#ffffff';
}

/** A PNG of the element, at twice its size on screen so it stays sharp. */
export async function chartImage(element) {
  const { width, height } = element.getBoundingClientRect();
  const padding = 16;
  const copy = inlineCopy(element);
  copy.style.margin = '0';
  // The room kept for the Copy button isn't needed in the picture. Give it back to the chart's header.
  for (const node of [copy, ...copy.querySelectorAll('*')])
    if (node.style.paddingRight === '84px') node.style.paddingRight = '0px';
  const box = document.createElement('div');
  box.setAttribute('xmlns', 'http://www.w3.org/1999/xhtml');
  box.style.cssText = `padding:${padding}px;background:${backgroundOf(element)};width:${width}px;height:${height}px;box-sizing:content-box`;
  box.appendChild(copy);
  const [w, h] = [Math.ceil(width + padding * 2), Math.ceil(height + padding * 2)];
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><foreignObject width="100%" height="100%">${new XMLSerializer().serializeToString(box)}</foreignObject></svg>`;
  const image = new Image();
  image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  await image.decode();
  const scale = 2;
  const canvas = document.createElement('canvas');
  canvas.width = w * scale;
  canvas.height = h * scale;
  const context = canvas.getContext('2d');
  context.scale(scale, scale);
  context.drawImage(image, 0, 0);
  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('No image'))), 'image/png'),
  );
}

/**
 * Copies the chart to the clipboard as an image. Where the browser can't, it downloads the PNG instead.
 * Returns 'copied' or 'downloaded'.
 */
export async function copyChart(element, name = 'chart') {
  const made = chartImage(element);
  try {
    // The promise goes straight in, because some browsers only allow it during the click.
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': made })]);
    return 'copied';
  } catch {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(await made);
    link.download = `${name}.png`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
    return 'downloaded';
  }
}
