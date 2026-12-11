import { useState, type CSSProperties, type ReactNode } from "react";
import { heroArt, heroOfficial } from "../lib/mlbb";
import { slideshowSplash } from "../lib/slideshowSplash";
import { bodyLines, safeImage, statLines, type Chapter, type Slide, type ThemeDef } from "../lib/slides";
import { BrandImg } from "./Logo";

/** What one screen of the show is. */
export type Scene =
  | { kind: "slide"; slide: Slide; chapter?: Chapter; chapterIndex?: number }
  | { kind: "chapter"; chapter: Chapter; chapterIndex: number }
  | { kind: "intro"; title: string; meta: string; description?: string }
  | { kind: "outro"; title: string; children?: ReactNode };

/** Headline whose words rise out of a blur one after another. */
function Words({ text, base = 0 }: { text: string; base?: number }) {
  const words = text.split(/(\s+)/);
  let n = 0;
  return <>{words.map((w, i) => /^\s+$/.test(w) ? w : <span key={i} className="cine-word" style={{ "--i": base + n++ } as CSSProperties}>{w}</span>)}</>;
}

/** Picture with fallbacks (hero art: bundled → official), hidden if nothing loads. */
function Picture({ srcs, className, style, alt = "" }: { srcs: string[]; className: string; style?: CSSProperties; alt?: string }) {
  const list = srcs.filter(Boolean);
  const [i, setI] = useState(0);
  const [key, setKey] = useState(list.join("|"));
  if (key !== list.join("|")) { setKey(list.join("|")); setI(0); }
  if (i >= list.length) return null;
  return <img src={list[i]} alt={alt} className={className} style={style} draggable={false} decoding="async"
    referrerPolicy="no-referrer" onError={() => setI((n) => n + 1)} />;
}

const two = (n: number) => String(n + 1).padStart(2, "0");

/**
 * One cinematic screen. Sizes use the stage's container units (see .cine-stage), so the
 * editor preview, thumbnails and the full-screen show look identical at any size.
 */
export function SlideView({ scene, theme, ms = 8000, still = false, paused = false }: {
  scene: Scene; theme: ThemeDef; ms?: number; still?: boolean; paused?: boolean;
}) {
  const vars = {
    "--accent": theme.accent, "--accent2": theme.accent2, "--ink": theme.text, "--soft": theme.mute,
    "--dur": `${Math.max(1000, ms)}ms`, background: theme.bg,
  } as CSSProperties;
  const cls = `cine-scene ${still ? "cine-scene--still" : ""} ${paused ? "cine-scene--paused" : ""}`;

  if (scene.kind === "intro") {
    return <div className={`${cls} cine-scene--intro`} style={vars}>
      <div className="cine-leak" aria-hidden="true" />
      <div className="cine-center">
        <div className="cine-intro-logo"><BrandImg size={56} /></div>
        <div className="cine-eyebrow cine-rise" style={{ "--i": 1 } as CSSProperties}>9 Clover presents</div>
        <h1 className="cine-h cine-h--xl"><Words text={scene.title || "Untitled"} base={3} /></h1>
        <div className="cine-rule cine-rise" style={{ "--i": 6 } as CSSProperties} />
        {scene.meta && <div className="cine-sub cine-rise" style={{ "--i": 7 } as CSSProperties}>{scene.meta}</div>}
        {scene.description && <p className="cine-desc cine-rise" style={{ "--i": 8 } as CSSProperties}>{scene.description}</p>}
      </div>
    </div>;
  }

  if (scene.kind === "chapter") {
    return <div className={`${cls} cine-scene--chapter`} style={vars}>
      <div className="cine-leak" aria-hidden="true" />
      <div className="cine-center">
        <div className="cine-chapter-no cine-rise" style={{ "--i": 0 } as CSSProperties}>
          <span className="cine-chapter-line" /> Chapter {two(scene.chapterIndex)} <span className="cine-chapter-line" />
        </div>
        <h2 className="cine-h cine-h--xl"><Words text={scene.chapter.title || `Chapter ${scene.chapterIndex + 1}`} base={2} /></h2>
        {scene.chapter.subtitle && <div className="cine-sub cine-rise" style={{ "--i": 6 } as CSSProperties}>{scene.chapter.subtitle}</div>}
        <div className="cine-count cine-rise" style={{ "--i": 7 } as CSSProperties}>{scene.chapter.slides.length} {scene.chapter.slides.length === 1 ? "slide" : "slides"}</div>
      </div>
    </div>;
  }

  if (scene.kind === "outro") {
    return <div className={`${cls} cine-scene--outro`} style={vars}>
      <div className="cine-leak" aria-hidden="true" />
      <div className="cine-center">
        <div className="cine-eyebrow cine-rise" style={{ "--i": 0 } as CSSProperties}>Thanks for watching</div>
        <h2 className="cine-h cine-h--lg"><Words text={scene.title || "The end"} base={2} /></h2>
        <div className="cine-rule cine-rise" style={{ "--i": 5 } as CSSProperties} />
        <div className="cine-outro-brand cine-rise" style={{ "--i": 6 } as CSSProperties}><BrandImg size={30} /> 9 Clover</div>
        {scene.children && <div className="cine-outro-actions cine-rise" style={{ "--i": 7 } as CSSProperties}>{scene.children}</div>}
      </div>
    </div>;
  }

  const s = scene.slide;
  const image = safeImage(s.image);
  const heroSrcs = s.hero ? [slideshowSplash(s.hero, s.heroSkin), heroArt(s.hero), heroOfficial(s.hero, "smallmap")] : [];
  const eyebrow = scene.chapter?.title;
  const motion = `cine-motion--${still ? "still" : s.motion ?? "still"}`;
  const bg = (srcs: string[], extra = "") => srcs.length
    ? <Picture srcs={srcs} className={`cine-bg ${motion} ${s.fit === "contain" ? "cine-bg--contain" : ""} ${extra}`} /> : null;
  const lines = bodyLines(s.body);

  let content: ReactNode;
  switch (s.layout) {
    case "image":
      content = <>
        {bg(image ? [image] : heroSrcs)}
        <div className="cine-shade cine-shade--bottom" aria-hidden="true" />
        <div className="cine-lower">
          {eyebrow && <div className="cine-eyebrow cine-rise" style={{ "--i": 0 } as CSSProperties}>{eyebrow}</div>}
          {s.title && <h2 className="cine-h cine-h--md"><Words text={s.title} base={1} /></h2>}
          {s.subtitle && <div className="cine-sub cine-rise" style={{ "--i": 5 } as CSSProperties}>{s.subtitle}</div>}
        </div>
      </>;
      break;
    case "split": {
      const right = s.side === "right";
      content = <div className={`cine-split ${right ? "cine-split--right" : ""}`}>
        <div className="cine-split__media cine-rise" style={{ "--i": 0 } as CSSProperties}>
          {(image || heroSrcs.length) ? <Picture srcs={image ? [image] : heroSrcs} className={`cine-split__img ${motion} ${s.fit === "contain" ? "cine-bg--contain" : ""}`} />
            : <div className="cine-split__empty" />}
        </div>
        <div className="cine-split__text">
          {eyebrow && <div className="cine-eyebrow cine-rise" style={{ "--i": 1 } as CSSProperties}>{eyebrow}</div>}
          {s.title && <h2 className="cine-h cine-h--md"><Words text={s.title} base={2} /></h2>}
          {s.subtitle && <div className="cine-sub cine-rise" style={{ "--i": 5 } as CSSProperties}>{s.subtitle}</div>}
          {lines.map((l, i) => <p key={i} className="cine-para cine-rise" style={{ "--i": 6 + i } as CSSProperties}>{l}</p>)}
        </div>
      </div>;
      break;
    }
    case "bullets":
      content = <>
        {bg(image ? [image] : heroSrcs, "cine-bg--dim")}
        {(image || heroSrcs.length > 0) && <div className="cine-shade" aria-hidden="true" />}
        <div className="cine-block">
          {eyebrow && <div className="cine-eyebrow cine-rise" style={{ "--i": 0 } as CSSProperties}>{eyebrow}</div>}
          {s.title && <h2 className="cine-h cine-h--md"><Words text={s.title} base={1} /></h2>}
          {s.subtitle && <div className="cine-sub cine-rise" style={{ "--i": 4 } as CSSProperties}>{s.subtitle}</div>}
          <ol className="cine-points">
            {lines.map((l, i) => <li key={i} className="cine-point" style={{ "--i": i, "--n": lines.length } as CSSProperties}>
              <span className="cine-point__no">{two(i)}</span><span className="cine-point__text">{l}</span>
            </li>)}
          </ol>
        </div>
      </>;
      break;
    case "quote":
      content = <>
        {bg(image ? [image] : heroSrcs, "cine-bg--dim")}
        {(image || heroSrcs.length > 0) && <div className="cine-shade" aria-hidden="true" />}
        <div className="cine-center cine-center--quote">
          <div className="cine-quote-mark cine-rise" style={{ "--i": 0 } as CSSProperties} aria-hidden="true">“</div>
          <blockquote className="cine-quote"><Words text={s.body || s.title || "…"} base={1} /></blockquote>
          {(s.subtitle || (s.body && s.title)) && <div className="cine-sub cine-rise" style={{ "--i": 8 } as CSSProperties}>— {s.subtitle || s.title}</div>}
        </div>
      </>;
      break;
    case "hero":
      content = <>
        <div className="cine-hero-art" aria-hidden="true">{heroSrcs.length || image ? <Picture srcs={image ? [image] : heroSrcs} className={`cine-hero-art__img ${motion}`} /> : null}</div>
        <div className="cine-shade cine-shade--left" aria-hidden="true" />
        <div className="cine-block cine-block--hero">
          {eyebrow && <div className="cine-eyebrow cine-rise" style={{ "--i": 0 } as CSSProperties}>{eyebrow}</div>}
          <h2 className="cine-h cine-h--lg"><Words text={s.title || s.hero || "Hero"} base={1} /></h2>
          {s.subtitle && <div className="cine-sub cine-rise" style={{ "--i": 4 } as CSSProperties}>{s.subtitle}</div>}
          {lines.map((l, i) => <p key={i} className="cine-para cine-para--tick cine-rise" style={{ "--i": 5 + i } as CSSProperties}>{l}</p>)}
        </div>
      </>;
      break;
    case "stat": {
      const stats = statLines(s.body);
      content = <>
        {bg(image ? [image] : heroSrcs, "cine-bg--dim")}
        {(image || heroSrcs.length > 0) && <div className="cine-shade" aria-hidden="true" />}
        <div className="cine-center">
          {eyebrow && <div className="cine-eyebrow cine-rise" style={{ "--i": 0 } as CSSProperties}>{eyebrow}</div>}
          {s.title && <h2 className="cine-h cine-h--sm"><Words text={s.title} base={1} /></h2>}
          <div className="cine-stats" style={{ "--cols": Math.max(1, Math.min(4, stats.length)) } as CSSProperties}>
            {stats.map((st, i) => <div key={i} className="cine-stat cine-rise" style={{ "--i": 3 + i * 2 } as CSSProperties}>
              <div className="cine-stat__value">{st.value}</div>
              {st.label && <div className="cine-stat__label">{st.label}</div>}
            </div>)}
          </div>
          {s.subtitle && <div className="cine-sub cine-rise" style={{ "--i": 12 } as CSSProperties}>{s.subtitle}</div>}
        </div>
      </>;
      break;
    }
    default:
      content = <>
        {bg(image ? [image] : heroSrcs, "cine-bg--dim")}
        {(image || heroSrcs.length > 0) && <div className="cine-shade" aria-hidden="true" />}
        <div className="cine-leak" aria-hidden="true" />
        <div className="cine-center">
          {eyebrow && <div className="cine-eyebrow cine-rise" style={{ "--i": 0 } as CSSProperties}>{eyebrow}</div>}
          <h2 className="cine-h cine-h--xl"><Words text={s.title || "Untitled"} base={1} /></h2>
          <div className="cine-rule cine-rise" style={{ "--i": 5 } as CSSProperties} />
          {s.subtitle && <div className="cine-sub cine-rise" style={{ "--i": 6 } as CSSProperties}>{s.subtitle}</div>}
        </div>
      </>;
  }
  return <div className={`${cls} cine-scene--${s.layout}`} style={vars}>{content}</div>;
}

/** A 16:9 frame with its own container, for previews and thumbnails. */
export function SlideFrame({ children, className = "", label }: { children: ReactNode; className?: string; label?: string }) {
  return <div className={`cine-frame ${className}`} role={label ? "img" : undefined} aria-label={label}><div className="cine-stage">{children}</div></div>;
}
