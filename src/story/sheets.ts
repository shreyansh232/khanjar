// Sheets of paper a scene cuts to, filling the frame: a pass being sealed, the pages of Rai Mukund's book. The ink,
// the paper and Jafar Beg's seal are separate pictures (public/assets/story), so the seal can come down on the page.
// The pictures were painted by script for this game; the lettering is set in Noto Nastaliq Urdu (SIL Open Font License).
import { fetchFile, NEED } from '../loading/line';
import { element } from '../ui/theme';

/** A road pass, and three months of the book: Shawwal, Zu'l-Qa'da and Zu'l-Hijja of 1066 (July to October 1656). */
export type SheetName = 'pass' | 'shawwal' | 'zulqada' | 'zulhijja';

/** One sheet, from `at` seconds into the shot until the next. The seal is on it from second `sealed` (absent: never). */
export interface Sheet { readonly at: number; readonly name: SheetName; readonly sealed?: number }

/** Seconds the seal takes to land, and the hand's shadow to come before it and go after. */
const PRESS = 0.09;
const SHADOW = 0.45;
/** Seconds to turn a page. */
const TURN = 0.38;
/** The lens creeps toward the foot of the page, where a seal goes: by this much a second. */
const CREEP = 0.018;
const JOLT = 0.012;

const PICTURES = ['paper', 'seal', 'pass', 'shawwal', 'zulqada', 'zulhijja'] as const;
type PictureName = (typeof PICTURES)[number];
/** The pictures themselves, kept so that a browser does not have to read them again when one is shown. */
const pictures = new Map<PictureName, HTMLImageElement>();

/** Fetches every sheet. The first scene opens on one, so this comes before the game can begin. */
export async function loadSheets(): Promise<void> {
  await Promise.all(PICTURES.map(async (name) => {
    const picture = new Image();
    picture.src = URL.createObjectURL(new Blob([await fetchFile(`story/${name}.webp`, NEED.opening)], { type: 'image/webp' }));
    await picture.decode();
    pictures.set(name, picture);
  }));
}

function paint(on: HTMLElement, name: PictureName): void {
  on.style.backgroundImage = `url(${pictures.get(name)?.src ?? ''})`;
}

export class SheetView {
  readonly root = element('div', 'kh-sheets kh-hidden');
  private readonly under = new Leaf();
  private readonly over = new Leaf();

  constructor() {
    this.root.append(this.under.root, this.over.root);
  }

  /** Shows what is on screen `local` seconds into a shot with these sheets; none: hides. */
  show(sheets: readonly Sheet[], local: number): void {
    const index = sheets.filter((s) => s.at <= local).length - 1;
    this.root.classList.toggle('kh-hidden', index < 0);
    if (index < 0) return;
    const turned = index === 0 ? 1 : Math.min(1, (local - sheets[index].at) / TURN);
    this.over.show(sheets[index], local, turned);
    if (turned < 1) this.under.show(sheets[index - 1], local, 1);
  }
}

/** One sheet lying in front of the lens. */
class Leaf {
  readonly root = element('div', 'kh-sheet');
  private readonly ink = element('div', 'kh-sheet-ink');
  private readonly seal = element('div', 'kh-sheet-seal');
  private readonly shadow = element('div', 'kh-sheet-shadow');

  constructor() {
    this.root.append(this.ink, this.seal, this.shadow);
    paint(this.root, 'paper');
    paint(this.seal, 'seal');
  }

  /** `turned` 0..1: how far this page has come over the one before. A Persian book turns from left to right. */
  show({ at, name, sealed = Infinity }: Sheet, local: number, turned: number): void {
    this.root.dataset.sheet = name;
    paint(this.ink, name);
    const landed = local - sealed;
    const press = Math.min(1, Math.max(0, landed / PRESS));
    this.seal.style.opacity = press.toFixed(3);
    this.seal.style.transform = `scale(${(1.3 - 0.3 * press).toFixed(3)})`;
    this.shadow.style.opacity = Math.max(0, 1 - Math.abs(landed) / SHADOW).toFixed(3);
    const jolt = landed > 0 ? JOLT * Math.exp(-landed * 14) : 0;
    this.root.style.transform = `scale(${(1.02 + (local - at) * CREEP - jolt).toFixed(4)})`;
    this.root.style.clipPath = turned < 1 ? `inset(0 ${((1 - turned) * 100).toFixed(1)}% 0 0)` : 'none';
  }
}
