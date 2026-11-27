const WIDTH = 780;
const HEIGHT = 480;
const TAU = Math.PI * 2;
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

  const stage = hero.querySelector(".artwork-stage");
  const copy = hero.querySelector(".hero-copy");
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
    if (mode === "replaying" && elapsed >= 2100) setMode("gathering", now);
    if (mode === "gathering" && elapsed >= 2250) setMode("formed", now);

    const time = reducedMotion.matches ? 0 : now / 1000;
    pointer.x = mix(pointer.x, targetPointer.x, 0.07);
    pointer.y = mix(pointer.y, targetPointer.y, 0.07);
    const { width, height, stageX, stageY, scale, copyBounds } = layout;
    context.clearRect(0, 0, width, height);

    for (const card of cards) {
      const { depth, phase, lane, order } = card;
      const gather = mode === "gathering"
        ? ease(clamp((now - phaseStart - lane * 390 - order * 790) / 1010))
        : mode === "replaying" ? 1 - ease(clamp(elapsed / 800)) : Number(mode === "formed");
      if (!card.visible && gather < 0.18) continue;

      const orbit = phase + time * (0.29 + depth * 0.2);
      const driftX = card.x * width + Math.sin(orbit) * (13 + 21 * depth) - pointer.x * depth * 29;
      const driftY = card.y * height + Math.cos(orbit) * (11 + 17 * depth) - pointer.y * depth * 20;
      const driftWidth = mix(14, Math.min(145, width * 0.19), depth ** 2.4) * (0.78 + card.size * 0.38);
      const insideCopy = driftX > copyBounds.left - 32 && driftX < copyBounds.right + 32
        && driftY > copyBounds.top - 25 && driftY < copyBounds.bottom + 25;
      const driftAlpha = card.visible ? (insideCopy ? 0.15 : mix(0.4, 0.83, depth)) : 0;

      const motion = reducedMotion.matches ? 0 : Math.sin(time * 0.68 + phase) * 0.021;
      const movingOrder = clamp(order + motion);
      const point = movingOrder * 480;
      const index = Math.min(479, Math.floor(point));
      const [x, y, normalX, normalY] = card.stroke[index];
      const [nextX, nextY] = card.stroke[index + 1];
      const swell = 0.53 + 0.47 * Math.sin(order * TAU * 1.65 + lane * 1.9) ** 2;
      const shimmer = reducedMotion.matches ? 1 : 0.88 + Math.sin(time * 1.9 - order * 21 + lane) * 0.27;
      const edge = (card.offset * 18 + Math.sin(orbit) * 4) * swell;
      const trailX = stageX + (mix(x, nextX, point - index) + normalX * edge) * scale;
      const trailY = stageY + (mix(y, nextY, point - index) + normalY * edge) * scale;
      const trailWidth = mix(8, 64, card.size ** 1.8) * swell * shimmer * scale;

      // A perpendicular sweep keeps the same card visible as it joins the stroke.
      const arc = Math.sin(Math.PI * gather) * (0.45 + depth * 0.55);
      const cardX = mix(driftX, trailX, gather) + arc * (trailY - driftY) * 0.48;
      const cardY = mix(driftY, trailY, gather) - arc * (trailX - driftX) * 0.48;
      const cardWidth = mix(driftWidth, trailWidth, gather);
      const cardHeight = cardWidth * card.ratio;
      const softness = gather < 0.54 && (depth > 0.72 || depth < 0.17);
      const image = softness ? photos[card.photo].soft : photos[card.photo].photo;
      context.globalAlpha = mix(driftAlpha, mix(0.60, 1, depth), gather);
      context.drawImage(image, cardX - cardWidth / 2, cardY - cardHeight / 2, cardWidth, cardHeight);
    }

    if (onScreen && !document.hidden && !reducedMotion.matches) queueFrame();
  }

  function resize() {
    const bounds = hero.getBoundingClientRect();
    const art = stage.getBoundingClientRect();
    const text = copy.getBoundingClientRect();
    const pixelRatio = Math.min(devicePixelRatio, 2);
    const scale = Math.min(art.width / WIDTH, art.height / HEIGHT);

    layout = {
      width: bounds.width,
      height: bounds.height,
      stageX: art.left - bounds.left + (art.width - WIDTH * scale) / 2,
      stageY: art.top - bounds.top + (art.height - HEIGHT * scale) / 2,
      scale,
      copyBounds: {
        left: text.left - bounds.left,
        right: text.right - bounds.left,
        top: text.top - bounds.top,
        bottom: text.bottom - bounds.top,
      },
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
    if (mode === "formed") setMode("replaying");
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
