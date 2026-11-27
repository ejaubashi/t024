import "@fontsource-variable/inter";
import "@fontsource/instrument-serif/latin-400.css";
import "@fontsource/instrument-serif/latin-400-italic.css";
import "./style.css";
import { initializeMosaic } from "./mosaic.js";

const header = document.querySelector(".site-header");
const menu = document.querySelector(".menu-toggle");
const chapterLinks = Array.from(document.querySelectorAll(".chapter-nav a"));

header.classList.add("is-enhanced");
menu.hidden = false;

function closeMenu() {
  menu.setAttribute("aria-expanded", "false");
}

menu.addEventListener("click", () => {
  const isOpen = menu.getAttribute("aria-expanded") === "true";
  menu.setAttribute("aria-expanded", String(!isOpen));
});

chapterLinks.forEach((link) => link.addEventListener("click", () => {
  if (menu.getAttribute("aria-expanded") !== "true") return;
  closeMenu();
  const target = document.querySelector(link.hash);
  target.tabIndex = -1;
  target.focus({ preventScroll: true });
}));

document.addEventListener("pointerdown", (event) => {
  if (!header.contains(event.target)) closeMenu();
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && menu.getAttribute("aria-expanded") === "true") {
    closeMenu();
    menu.focus();
  }
});

matchMedia("(max-width: 640px)").addEventListener("change", closeMenu);

const filmLink = document.querySelector("#film-launch");
const filmDialog = document.querySelector("#film-dialog");
const video = filmDialog.querySelector("video");

if (typeof filmDialog.showModal === "function") {
  filmLink.setAttribute("aria-haspopup", "dialog");
  filmLink.addEventListener("click", (event) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    filmDialog.showModal();
    video.play().catch(() => {
      // Playback remains available through the native video controls.
    });
  });

  filmDialog.addEventListener("click", (event) => {
    if (event.target === filmDialog) filmDialog.close();
  });

  filmDialog.addEventListener("close", () => {
    video.pause();
    video.currentTime = 0;
    filmLink.focus({ preventScroll: true });
  });
}

const voices = document.querySelector(".voices");
const stories = Array.from(voices.querySelectorAll(".voice"));
const voiceControls = voices.querySelector(".voices-controls");
const voiceCount = voices.querySelector(".voices-count");
const voiceStatus = voices.querySelector(".voices-status");
let voiceIndex = 0;

function showVoice(index, announce) {
  voiceIndex = (index + stories.length) % stories.length;
  stories.forEach((story, i) => {
    const active = i === voiceIndex;
    story.hidden = !active;
    story.classList.toggle("is-entering", active && announce);
  });
  voiceCount.textContent = `${voiceIndex + 1} / ${stories.length}`;
  if (announce) {
    const name = stories[voiceIndex].querySelector("strong").textContent;
    voiceStatus.textContent = `Story ${voiceIndex + 1} of ${stories.length}, ${name}`;
  }
}

if (stories.length > 1) {
  voices.classList.add("is-enhanced");
  voices.setAttribute("role", "region");
  voices.setAttribute("aria-roledescription", "carousel");
  voiceControls.hidden = false;
  showVoice(0, false);

  voiceControls.querySelectorAll("[data-voice-step]").forEach((button) => {
    button.addEventListener("click", () => showVoice(voiceIndex + Number(button.dataset.voiceStep), true));
  });

  voiceControls.addEventListener("keydown", (event) => {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    showVoice(voiceIndex + (event.key === "ArrowLeft" ? -1 : 1), true);
  });
}

const yearLinks = Array.from(document.querySelectorAll(".year-nav a"));
const sections = chapterLinks.map((link) => document.querySelector(link.hash));
const milestones = yearLinks.map((link) => document.querySelector(link.hash));
let readingFrame = null;

const filmFrame = document.querySelector(".film-frame");
const portraits = document.querySelector(".portrait-field");
const voicePrelude = document.querySelector(".voice-prelude");
const origins = document.querySelector(".origins");
const yearImages = Array.from(document.querySelectorAll(".milestone-image"));
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");

function viewportProgress(top, start, end) {
  const t = Math.max(0, Math.min(1, (start - top) / (start - end)));
  return t * t * (3 - 2 * t);
}

function updateScrollEffects() {
  if (reducedMotion.matches) return;

  const height = innerHeight;
  const film = viewportProgress(filmFrame.getBoundingClientRect().top, height * 0.92, height * 0.24);
  const minimumScale = innerWidth <= 640 ? 0.76 : 0.51;
  filmFrame.style.setProperty("--film-scale", minimumScale + film * (1 - minimumScale));

  const prelude = viewportProgress(voicePrelude.getBoundingClientRect().top, height * 0.86, height * 0.35);
  voicePrelude.style.setProperty("--prelude", prelude);
  const drift = viewportProgress(portraits.getBoundingClientRect().top, height, height * 0.13);
  portraits.style.setProperty("--portraits", drift);

  const origin = viewportProgress(origins.getBoundingClientRect().top, height, -height * 0.9);
  origins.style.setProperty("--origin-shift", `${10 * origin - 5}%`);

  for (const image of yearImages) {
    const y = image.getBoundingClientRect().top;
    const progress = viewportProgress(y, height, -height * 0.35);
    const reveal = viewportProgress(y, height * 0.86, height * 0.37);
    image.style.setProperty("--image-shift", `${9 * progress - 4.5}%`);
    image.style.setProperty("--year-reveal", reveal * 0.9);
  }
}


function markCurrent(links, index) {
  links.forEach((link, i) => {
    if (i === index) link.setAttribute("aria-current", "location");
    else link.removeAttribute("aria-current");
  });
}

function updateReading() {
  readingFrame = null;
  const scrollable = document.documentElement.scrollHeight - innerHeight;
  const progress = scrollable > 0 ? Math.min(1, Math.max(0, scrollY / scrollable)) : 0;
  const readingLine = header.offsetHeight + Math.min(innerHeight * 0.18, 150);
  const chapter = sections.findIndex((section) => {
    const bounds = section.getBoundingClientRect();
    return bounds.top <= readingLine && bounds.bottom > readingLine;
  });
  const year = milestones.findLastIndex((milestone) => milestone.getBoundingClientRect().top <= readingLine);

  header.style.setProperty("--reading-progress", progress);
  markCurrent(chapterLinks, chapter);
  markCurrent(yearLinks, Math.max(year, 0));
  updateScrollEffects();
}

function scheduleReading() {
  if (readingFrame === null) readingFrame = requestAnimationFrame(updateReading);
}

window.addEventListener("scroll", scheduleReading, { passive: true });
window.addEventListener("resize", scheduleReading);
window.addEventListener("load", scheduleReading);
reducedMotion.addEventListener("change", scheduleReading);
scheduleReading();

initializeMosaic(`${import.meta.env.BASE_URL}media/archive.webp`);
