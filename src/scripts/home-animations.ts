/**
 * Scroll-Animationen der Startseite (GSAP ScrollTrigger).
 * Alles laeuft nur ohne "Bewegung reduzieren"; sonst bleibt die statische Seite stehen,
 * die ohne JavaScript bereits vollstaendig ist.
 */
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { setupCanSpinner } from './can-spinner';

gsap.registerPlugin(ScrollTrigger);

/** Nur Desktop: auf dem Handy uebernimmt die CSS-Animation in Hero.astro. */
function heroParallax(): void {
  const media = document.querySelector('[data-hero-media]');
  const content = document.querySelector('[data-hero-content]');
  if (!media || !content) return;

  gsap.from(content.children, { y: 40, opacity: 0, duration: 1, stagger: 0.12, ease: 'power3.out', delay: 0.15 });
  gsap.fromTo(media, { scale: 1.08 }, { scale: 1, duration: 1.6, ease: 'power2.out' });

  gsap.to(media, {
    yPercent: 18,
    ease: 'none',
    scrollTrigger: { trigger: '[data-hero]', start: 'top top', end: 'bottom top', scrub: true },
  });
  gsap.to(content, {
    yPercent: -30,
    opacity: 0,
    ease: 'none',
    scrollTrigger: { trigger: '[data-hero]', start: 'center center', end: 'bottom top', scrub: true },
  });
}

/** Bild und Text eines Arguments fliegen von gegenueberliegenden Seiten herein. */
function revealFromSides(): void {
  document.querySelectorAll<HTMLElement>('[data-reveal-from]').forEach((el) => {
    if (el.closest('[data-pin]')) return; // gepinnte Abschnitte steuern sich selbst
    const from = el.dataset.revealFrom;
    const isMobile = window.matchMedia('(max-width: 860px)').matches;
    const distance = isMobile ? 40 : 120;
    const x = from === 'left' ? -distance : from === 'right' ? distance : 0;
    const y = from === 'bottom' || isMobile ? 60 : 0;
    gsap.from(el, {
      x: isMobile ? 0 : x,
      y,
      opacity: 0,
      rotate: isMobile ? 0 : x === 0 ? 0 : x < 0 ? -2 : 2,
      duration: 1.1,
      ease: 'power3.out',
      scrollTrigger: { trigger: el, start: 'top 82%', once: true },
    });
  });
}

function photoZoom(): void {
  document.querySelectorAll('[data-photo-zoom]').forEach((img) => {
    gsap.fromTo(
      img,
      { scale: 1 },
      { scale: 1.15, ease: 'none', scrollTrigger: { trigger: img.parentElement, start: 'top bottom', end: 'bottom top', scrub: true } },
    );
  });
}

/** Dose dreht sich einmal, gekoppelt an die Scrollposition. Abschnitt bleibt dafuer stehen. */
function canSequence(): () => void {
  const section = document.querySelector<HTMLElement>('[data-pin]');
  const root = section?.querySelector<HTMLElement>('[data-can-spinner]');
  if (!section || !root) return () => {};

  const cta = section.querySelector('[data-refill-cta]');
  const intro = section.querySelector('[data-refill-intro]');
  const state = { turn: 0 };
  let draw: ((turn: number) => void) | undefined;
  const render = () => draw?.(state.turn);

  if (cta) gsap.set(cta, { autoAlpha: 0, y: 20 });
  section.classList.add('is-animated'); // Intro und Angebot teilen sich dann denselben Platz

  const tl = gsap.timeline({
    scrollTrigger: {
      trigger: section,
      start: 'top top',
      end: '+=130%',
      pin: true,
      scrub: 0.6,
      anticipatePin: 1,
    },
  });
  tl.to(state, { turn: 1, duration: 85, ease: 'power1.inOut', onUpdate: render }, 0);
  if (intro) tl.to(intro, { autoAlpha: 0, y: -20, duration: 8 }, 78);
  if (cta) tl.to(cta, { autoAlpha: 1, y: 0, duration: 8 }, 84);
  tl.to({}, { duration: 8 }, 92);

  // Etikette nachladen; ohne sie bleibt einfach das Foto stehen
  void setupCanSpinner(root)
    .then((fn) => {
      draw = fn;
      render();
    })
    .catch(() => {});

  return () => {
    section.classList.remove('is-animated');
    draw?.(0);
  };
}

function teamFocus(): void {
  const img = document.querySelector('[data-team-focus]');
  if (!img) return;
  gsap.fromTo(
    img,
    { filter: 'blur(14px) saturate(0.4)', scale: 1.15 },
    {
      filter: 'blur(0px) saturate(1)',
      scale: 1,
      ease: 'none',
      scrollTrigger: { trigger: img, start: 'top 90%', end: 'center 55%', scrub: true },
    },
  );
}

function progressDots(): void {
  const nav = document.querySelector('[data-progress-dots]');
  if (!nav) return;
  const dots = nav.querySelectorAll<HTMLElement>('[data-progress-dot]');
  const sections = document.querySelectorAll<HTMLElement>('[data-argument]');
  if (sections.length === 0) return;

  ScrollTrigger.create({
    trigger: sections[0],
    endTrigger: sections[sections.length - 1],
    start: 'top 60%',
    end: 'bottom 40%',
    toggleClass: { targets: nav, className: 'is-visible' },
  });
  sections.forEach((section) => {
    const index = section.dataset.argument;
    ScrollTrigger.create({
      trigger: section,
      start: 'top center',
      end: 'bottom center',
      onToggle: ({ isActive }) => {
        if (!isActive) return;
        dots.forEach((dot) => dot.classList.toggle('is-active', dot.dataset.progressDot === index));
      },
    });
  });
}

const mm = gsap.matchMedia();
mm.add('(prefers-reduced-motion: no-preference)', () => {
  const resetCan = canSequence(); // zuerst: Pinning verschiebt alle folgenden Trigger
  revealFromSides();
  photoZoom();
  teamFocus();
  progressDots();
  return resetCan;
});
mm.add('(prefers-reduced-motion: no-preference) and (min-width: 861px)', heroParallax);

// Bilder mit lazy loading veraendern die Hoehe: Trigger danach neu berechnen.
window.addEventListener('load', () => ScrollTrigger.refresh());
