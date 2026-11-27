const WIDTH = 780;
const HEIGHT = 480;
const TAU = Math.PI * 2;
const SWEEP_END = 610;
const DRAW_END = 1960;
const clamp = (value) => Math.max(0, Math.min(1, value));
const mix = (from, to, fraction) => from + (to - from) * fraction;
const ease = (t) => t * t * (3 - 2 * t);

// An arc-length table distributes the photographs evenly around the curves.
function sampleStroke(path) {
  const points = Array.from({ length: 481 }, (_, i) => path(i / 480));
  const distances = [0];
  for (let i = 1; i < points.length; i += 1) {
    distances.push(distances[i - 1] + Math.hypot(
      points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1],
    ));
  }
  let segment = 1;
  return Array.from({ length: 481 }, (_, i) => {
    const distance = distances.at(-1) * i / 480;
    while (distances[segment] < distance && segment < points.length - 1) segment += 1;
    const [x, y] = points[segment - 1];
    const [nextX, nextY] = points[segment];
    const ratio = (distance - distances[segment - 1]) / (distances[segment] - distances[segment - 1]);
    const length = Math.hypot(nextX - x, nextY - y);
    return [mix(x, nextX, ratio), mix(y, nextY, ratio), (y - nextY) / length, (nextX - x) / length];
  });
}

const twoCurves = [
  [[104, 123], [161, 28], [317, 22], [325, 124]],
  [[325, 124], [347, 220], [178, 328], [46, 419]],
  [[46, 419], [123, 434], [230, 436], [335, 373]],
];

const strokes = [
  sampleStroke((t) => {
    const segment = Math.min(2, Math.floor(t * 3));
    const f = t * 3 - segment;
    const [a, b, c, d] = twoCurves[segment];
    return a.map((value, axis) => (1 - f) ** 3 * value
      + 3 * (1 - f) ** 2 * f * b[axis]
      + 3 * (1 - f) * f ** 2 * c[axis]
      + f ** 3 * d[axis]);
  }),
  sampleStroke((t) => {
    const angle = -Math.PI * 0.44 + t * TAU;
    const x = Math.cos(angle) * 131;
    const y = Math.sin(angle) * 215;
    return [552 + x * 0.88 - y * 0.47, 240 + x * 0.47 + y * 0.88];
  }),
];

function makeCards() {
  let seed = 20062026;
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }

  const cards = strokes.flatMap((stroke, lane) => Array.from({ length: 154 }, (_, i) => ({
    stroke,
    lane,
    order: (i + random()) / 154,
    photo: Math.floor(random() * 12),
    depth: random(),
    x: random(),
    y: random(),
    phase: random() * TAU,
    offset: random() * 2 - 1,
    ratio: mix(0.55, 0.81, random()),
    size: random(),
    visible: i % 5 === 0,
  })));
  return cards.sort((a, b) => a.depth - b.depth);
}

function makePhotos(sheet) {
  const width = sheet.naturalWidth / 4;
  const height = sheet.naturalHeight / 3;

  return Array.from({ length: 12 }, (_, i) => {
    const photo = document.createElement("canvas");
    photo.width = 152;
    photo.height = 110;
    const ctx = photo.getContext("2d");
    const x = (i % 4) * width + 4;
    const y = Math.floor(i / 4) * height + 4;
    ctx.drawImage(sheet, x, y, width - 8, height - 8, 0, 0, 152, 110);

    const soft = document.createElement("canvas");
    soft.width = 152;
    soft.height = 110;
    const softCtx = soft.getContext("2d");
    softCtx.filter = "blur(6px)";
    softCtx.drawImage(photo, -7, -7, 166, 124);
    return { photo, soft };
  });
}

export async function initializeMosaic(source) {
  const hero = document.querySelector(".hero");
  const canvas = document.querySelector("#mosaic");
  const context = canvas.getContext("2d");
  if (!context) return;

  const sheet = new Image();
  sheet.src = source;
  try {
    await sheet.decode();
  } catch {
    return;
  }

  const stage = hero.querySelector(".hero-composition");
  const title = hero.querySelector(".hero-title");
  const replay = hero.querySelector("#replay-mosaic");
  const enter = hero.querySelector("#enter-archive");
  const explore = hero.querySelector("#explore-story");
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  const cards = makeCards();
  const photos = makePhotos(sheet);
  const pointer = { x: 0, y: 0 };
  const targetPointer = { x: 0, y: 0 };

  let layout;
  let frame = null;
  let onScreen = false;
  let mode = reducedMotion.matches || (location.hash && location.hash !== "#top") ? "formed" : "floating";
  let phaseStart = performance.now();
  let replayOffset = 0;

  function updateControls() {
    const canEnter = mode === "floating";
    enter.hidden = !canEnter;
    explore.hidden = canEnter;
    replay.hidden = reducedMotion.matches || canEnter;
    replay.setAttribute("aria-disabled", String(mode !== "formed"));
    hero.dataset.mosaic = mode;
  }

  function setMode(next, now = performance.now()) {
    mode = next;
    phaseStart = now;
    updateControls();
    queueFrame();
  }

  function queueFrame() {
    if (frame === null) frame = requestAnimationFrame(draw);
  }

  function draw(now) {
    frame = null;
    if (!layout) return;

    const elapsed = now - phaseStart;
    if (mode === "replaying" && elapsed >= 1900) setMode("gathering", now);
    if (mode === "gathering" && elapsed >= DRAW_END) setMode("formed", now);

    const gatheringTime = now - phaseStart;
    const strokeReveal = mode === "gathering" ? clamp((gatheringTime - 490) / (DRAW_END - 570)) * 1.055 : 0;
    const titleSpread = mode === "gathering" ? ease(clamp((gatheringTime - 420) / 640))
      : mode === "replaying" ? 1 - ease(clamp(gatheringTime / 620)) : Number(mode === "formed");
    hero.style.setProperty("--title-spread", titleSpread);

    const time = reducedMotion.matches ? 0 : now / 1000;
    pointer.x = mix(pointer.x, targetPointer.x, 0.07);
    pointer.y = mix(pointer.y, targetPointer.y, 0.07);
    const { width, height, stageX, stageY, scale, titleY } = layout;
    context.clearRect(0, 0, width, height);

    for (const card of cards) {
      const { depth, phase, lane, order } = card;
      const orbit = phase + time * (0.27 + depth * 0.25);
      const driftX = card.x * width + Math.sin(orbit) * (17 + 29 * depth) - pointer.x * depth * 46;
      const driftY = card.y * height + Math.cos(orbit) * (14 + 22 * depth) - pointer.y * depth * 30;
      const driftWidth = mix(12, Math.min(166, width * 0.20), depth ** 2.7) * (0.74 + card.size * 0.48);
      const onHeadline = Math.abs(driftY - titleY) < height * 0.095
        && Math.abs(driftX - width / 2) < width * 0.32;
      const driftAlpha = onHeadline ? 0.14 : mix(0.29, 0.85, depth);
      const drawOrder = lane === 0 ? order * 0.57 : 0.47 + order * 0.53;

      let x = driftX;
      let y = driftY;
      let size = driftWidth;
      let alpha = driftAlpha;
      let soft = depth > 0.76 || depth < 0.16;

      if (mode === "floating" || (mode === "gathering" && gatheringTime < SWEEP_END)) {
        if (!card.visible && mode === "floating") continue;
        if (mode === "gathering") {
          // The cloud collapses into a single fast arc. The pen stroke follows it.
          const progress = ease(clamp((gatheringTime - depth * 105) / 510));
          const apexX = width * 0.84 - order * width * 0.19;
          const apexY = height * (0.16 + order * 0.6);
          x = mix(driftX, apexX, progress) + Math.sin(Math.PI * progress) * width * 0.23;
          y = mix(driftY, apexY, progress) - Math.sin(Math.PI * progress) * height * 0.22;
          size *= 1 - progress * 0.78;
          alpha *= (card.visible ? 1 : Math.sin(Math.PI * progress) * 0.7) * (1 - progress ** 3);
          soft = soft || progress > 0.65;
        }
      } else {
        const reveal = mode === "gathering" ? ease(clamp((strokeReveal - drawOrder) * 20 + 0.12)) : 1;
        if (reveal === 0) continue;
        const travelTime = mode === "formed" ? gatheringTime : mode === "replaying" ? replayOffset + gatheringTime : 0;
        const travel = reducedMotion.matches ? 0 : travelTime / 1000 * (lane === 0 ? 0.072 : 0.061);
        const movingOrder = (order + travel) % 1;
        const point = movingOrder * 480;
        const index = Math.min(479, Math.floor(point));
        const [fromX, fromY, normalX, normalY] = card.stroke[index];
        const [toX, toY] = card.stroke[index + 1];
        const widthWave = 0.5 + 0.5 * Math.sin(movingOrder * TAU * 1.52 + lane * 1.9) ** 2;
        const lens = 0.66 + Math.max(0, Math.cos(movingOrder * TAU * 2 - time * 1.85)) ** 9 * 0.69;
        const spread = (card.offset * 24 + Math.sin(orbit) * 6) * widthWave;
        const trailX = stageX + (mix(fromX, toX, point - index) + normalX * spread) * scale;
        const trailY = stageY + (mix(fromY, toY, point - index) + normalY * spread) * scale;
        const trailWidth = mix(6, 62, card.size ** 2.1) * widthWave * lens * scale;
        const taper = lane === 0 ? 0.35 + 0.65 * ease(clamp(Math.min(movingOrder, 1 - movingOrder) * 19)) : 1;

        const disperse = mode === "replaying" ? ease(clamp(gatheringTime / 880)) : 0;
        if (!card.visible && disperse === 1) continue;
        x = mix(trailX, driftX, disperse);
        y = mix(trailY, driftY, disperse);
        size = mix(trailWidth * (0.35 + 0.65 * reveal), driftWidth, disperse);
        alpha = mix(mix(0.65, 1, depth) * taper * reveal, card.visible ? driftAlpha : 0, disperse);
        soft = (disperse > 0.55 && soft) || (depth > 0.94 && lens > 1.08);
      }

      // Keep the legibility of each half while the artwork passes behind it.
      const titleCenter = width / 2 + Math.sign(x - width / 2) * width * 0.255 * titleSpread;
      if (Math.abs(y - titleY) < 36 && Math.abs(x - titleCenter) < Math.min(147, width * 0.24)) {
        alpha *= mix(1, 0.35, titleSpread);
      }

      const cardHeight = size * card.ratio;
      const image = soft ? photos[card.photo].soft : photos[card.photo].photo;
      context.globalAlpha = alpha;
      context.drawImage(image, x - size / 2, y - cardHeight / 2, size, cardHeight);
    }

    if (onScreen && !document.hidden && !reducedMotion.matches) queueFrame();
  }

  function resize() {
    const bounds = hero.getBoundingClientRect();
    const art = stage.getBoundingClientRect();
    const text = title.getBoundingClientRect();
    const pixelRatio = Math.min(devicePixelRatio, 2);
    const scale = Math.min(art.width / WIDTH, art.height / HEIGHT);

    layout = {
      width: bounds.width,
      height: bounds.height,
      stageX: art.left - bounds.left + (art.width - WIDTH * scale) / 2,
      stageY: art.top - bounds.top + (art.height - HEIGHT * scale) / 2,
      scale,
      titleY: text.top - bounds.top + text.height / 2,
    };
    canvas.width = Math.round(bounds.width * pixelRatio);
    canvas.height = Math.round(bounds.height * pixelRatio);
    context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    queueFrame();
  }

  stage.firstElementChild.hidden = true;
  updateControls();
  resize();
  new ResizeObserver(resize).observe(hero);
  new IntersectionObserver(([entry]) => {
    onScreen = entry.isIntersecting;
    queueFrame();
  }).observe(hero);
  document.addEventListener("visibilitychange", queueFrame);

  enter.addEventListener("click", () => {
    const focused = document.activeElement === enter;
    setMode("gathering");
    if (focused) explore.focus({ preventScroll: true });
  });
  replay.addEventListener("click", () => {
    if (mode === "formed") {
      replayOffset = performance.now() - phaseStart;
      setMode("replaying");
    }
  });
  reducedMotion.addEventListener("change", () => setMode("formed"));
  hero.addEventListener("pointermove", ({ clientX, clientY, pointerType }) => {
    if (pointerType !== "mouse" || reducedMotion.matches) return;
    const bounds = hero.getBoundingClientRect();
    targetPointer.x = (clientX - bounds.left) / bounds.width * 2 - 1;
    targetPointer.y = (clientY - bounds.top) / bounds.height * 2 - 1;
  });
  hero.addEventListener("pointerleave", () => {
    targetPointer.x = 0;
    targetPointer.y = 0;
  });
}
