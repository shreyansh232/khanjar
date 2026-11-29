// Loads the overlay stylesheet and its typefaces once.
import './styles.css';

const FONT_URL = 'https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,500;0,600;0,700;1,500&family=Cormorant+SC:wght@600;700&display=swap';

let loaded = false;

export function loadTheme(): void {
  if (loaded) return;
  loaded = true;
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = FONT_URL;
  document.head.append(link);
}

/** Creates an element from a class list and trusted, static markup. */
export function element(tag: string, className: string, html = ''): HTMLElement {
  const el = document.createElement(tag);
  el.className = className;
  el.innerHTML = html;
  return el;
}
