const WIDTH = 780;
const HEIGHT = 480;
const COLUMNS = 24;
const ROWS = 14;
const CELL_WIDTH = WIDTH / COLUMNS;
const CELL_HEIGHT = HEIGHT / ROWS;

const silhouette = new Path2D(`
  M 13 144
  C 19 67 73 22 169 22
  C 273 22 335 71 335 150
  C 335 210 294 252 226 300
  L 131 370 H 343 V 458 H 15 V 380
  L 166 259
  C 220 216 247 190 247 153
  C 247 122 222 102 172 102
  C 127 102 102 116 95 144 Z

  M 578 22
  C 690 22 765 96 765 208
  V 272 C 765 384 690 458 578 458
  C 466 458 391 384 391 272
  V 208 C 391 96 466 22 578 22 Z

  M 578 110
  C 523 110 482 147 482 210
  V 270 C 482 333 523 370 578 370
  C 633 370 674 333 674 270
  V 210 C 674 147 633 110 578 110 Z
`);

function seededRandom() {
  let seed = 20062026;
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function placeTiles(context) {
  const random = seededRandom();
  const sampleOffsets = [0.1, 0.5, 0.9];
  const coverage = Array.from({ length: ROWS }, (_, row) =>
    Array.from({ length: COLUMNS }, (_, column) => {
      let hits = 0;
      for (const y of sampleOffsets) {
        for (const x of sampleOffsets) {
          if (context.isPointInPath(silhouette, (column + x) * CELL_WIDTH, (row + y) * CELL_HEIGHT, "evenodd")) {
            hits += 1;
          }
        }
      }
      return hits;
    }),
  );

  const taken = Array.from({ length: ROWS }, () => Array(COLUMNS).fill(false));
  const sizes = [[4, 3], [3, 3], [3, 2], [2, 3], [2, 2], [3, 1], [1, 3], [2, 1], [1, 2]];
  const tiles = [];

  function fits(column, row, width, height) {
    if (column + width > COLUMNS || row + height > ROWS) return false;

    for (let y = row; y < row + height; y += 1) {
      for (let x = column; x < column + width; x += 1) {
        if (taken[y][x] || coverage[y][x] < 5) return false;
      }
    }
    return true;
  }

  for (let row = 0; row < ROWS; row += 1) {
    for (let column = 0; column < COLUMNS; column += 1) {
      if (taken[row][column] || !coverage[row][column]) continue;

      const start = Math.floor(random() ** 1.7 * (sizes.length + 2));
      const size = sizes.slice(start).find(([width, height]) => fits(column, row, width, height));
      const [width, height] = size ?? [1, 1];

      for (let y = row; y < row + height; y += 1) {
        for (let x = column; x < column + width; x += 1) {
          taken[y][x] = true;
        }
      }

      tiles.push({
        x: column * CELL_WIDTH + 0.8,
        y: row * CELL_HEIGHT + 0.8,
        width: width * CELL_WIDTH - 1.6,
        height: height * CELL_HEIGHT - 1.6,
        photo: Math.floor(random() * 12),
        scatterX: (random() - 0.5) * 530,
        scatterY: (random() - 0.5) * 350,
      });
    }
  }
  return tiles;
}

function drawTile(context, sheet, tile, x, y, scale = 1) {
  const cellWidth = sheet.naturalWidth / 4;
  const cellHeight = sheet.naturalHeight / 3;
  const centerX = (tile.photo % 4 + 0.5) * cellWidth;
  const centerY = (Math.floor(tile.photo / 4) + 0.5) * cellHeight;
  const cropScale = Math.min((cellWidth - 6) / tile.width, (cellHeight - 6) / tile.height);
  const sourceWidth = tile.width * cropScale;
  const sourceHeight = tile.height * cropScale;

  context.drawImage(
    sheet,
    centerX - sourceWidth / 2, centerY - sourceHeight / 2, sourceWidth, sourceHeight,
    x, y, tile.width * scale, tile.height * scale,
  );
}

export async function initializeMosaic(canvas, replay, source) {
  const context = canvas.getContext("2d");
  if (!context) return;

  const sheet = new Image();
  sheet.src = source;
  try {
    await sheet.decode();
  } catch {
    return;
  }

  const tiles = placeTiles(context);
  const motionPreference = matchMedia("(prefers-reduced-motion: reduce)");
  const pointerPreference = matchMedia("(hover: hover) and (pointer: fine)");
  const placeholder = canvas.previousElementSibling;
  let frame = null;
  let animation = null;
  let pointer = null;

  function queueFrame() {
    if (frame === null) frame = requestAnimationFrame(draw);
  }

  function draw(now) {
    frame = null;
    let spread = 0;

    if (animation && !motionPreference.matches) {
      const progress = Math.min(1, Math.max(0, (now - animation.start) / animation.duration));
      spread = animation.replay ? Math.sin(progress * Math.PI) ** 2 : (1 - progress) ** 2;
      if (progress < 1) queueFrame();
      else animation = null;
    }

    context.clearRect(0, 0, WIDTH, HEIGHT);
    context.save();
    context.clip(silhouette, "evenodd");
    context.globalAlpha = 1 - 0.96 * Math.min(1, spread * 1.7);
    for (const tile of tiles) {
      let offsetX = 0;
      let offsetY = 0;

      if (pointer && spread === 0 && !motionPreference.matches) {
        const dx = tile.x + tile.width / 2 - pointer.x;
        const dy = tile.y + tile.height / 2 - pointer.y;
        const proximity = Math.max(0, 1 - Math.hypot(dx, dy) / 115);
        offsetX = dx * proximity * 0.14;
        offsetY = dy * proximity * 0.14;
      }

      drawTile(context, sheet, tile, tile.x + offsetX, tile.y + offsetY);
    }
    context.restore();

    if (spread > 0) {
      context.save();
      context.globalAlpha = Math.min(0.8, spread * 1.15);
      for (const tile of tiles) {
        drawTile(
          context, sheet, tile,
          tile.x + tile.scatterX * spread,
          tile.y + tile.scatterY * spread,
          1 - spread * 0.35,
        );
      }
      context.restore();
    }
  }

  function resize() {
    const bounds = canvas.getBoundingClientRect();
    const ratio = Math.min(devicePixelRatio, 2);
    canvas.width = Math.round(bounds.width * ratio);
    canvas.height = Math.round(bounds.height * ratio);
    context.setTransform(canvas.width / WIDTH, 0, 0, canvas.height / HEIGHT, 0, 0);
    context.imageSmoothingQuality = "high";
    queueFrame();
  }

  function play(replaying) {
    animation = {
      replay: replaying,
      start: performance.now(),
      duration: replaying ? 1500 : 1120,
    };
    queueFrame();
  }

  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  resize();

  placeholder.hidden = true;
  replay.hidden = motionPreference.matches;
  if (!motionPreference.matches) play(false);

  replay.addEventListener("click", () => play(true));
  motionPreference.addEventListener("change", () => {
    replay.hidden = motionPreference.matches;
    animation = null;
    pointer = null;
    queueFrame();
  });

  canvas.addEventListener("pointermove", (event) => {
    if (motionPreference.matches || !pointerPreference.matches || animation) return;
    const bounds = canvas.getBoundingClientRect();
    pointer = {
      x: (event.clientX - bounds.left) / bounds.width * WIDTH,
      y: (event.clientY - bounds.top) / bounds.height * HEIGHT,
    };
    queueFrame();
  });

  canvas.addEventListener("pointerleave", () => {
    pointer = null;
    queueFrame();
  });
}
