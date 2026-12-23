// The overlay's stylesheet and typefaces, and the one helper every overlay is built with.
import './fonts.css';
import './styles.css';

/** Creates an element from a class list and trusted, static markup. */
export function element(tag: string, className: string, html = ''): HTMLElement {
  const el = document.createElement(tag);
  el.className = className;
  el.innerHTML = html;
  return el;
}
