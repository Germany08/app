const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statsEl = document.getElementById('stats');
const tooltip = document.getElementById('tooltip');

const TILE = 24;
const W = Math.floor(canvas.width / TILE);
const H = Math.floor(canvas.height / TILE);

const Cell = {
  ROCK: 0,
  EMPTY: 1,
  TILE: 2,
  GENERATOR: 3,
  FARM: 4,
  BATTERY: 5,
  WIRE: 6,
};

const COLORS = {
  [Cell.ROCK]: '#334155',
  [Cell.EMPTY]: '#0b1222',
  [Cell.TILE]: '#64748b',
  [Cell.GENERATOR]: '#22d3ee',
  [Cell.FARM]: '#22c55e',
  [Cell.BATTERY]: '#f59e0b',
  [Cell.WIRE]: '#facc15',
};

const world = Array.from({ length: H }, (_, y) =>
  Array.from({ length: W }, (_, x) => {
    const cave = y > 4 && y < H - 4 && x > 2 && x < W - 3;
    const noise = Math.sin(x * 0.7) + Math.cos(y * 0.45) + (Math.random() - 0.5) * 0.8;
    const type = cave && noise > -0.35 ? Cell.EMPTY : Cell.ROCK;
    return {
      type,
      o2: type === Cell.EMPTY ? 40 + Math.random() * 20 : 0,
      co2: type === Cell.EMPTY ? Math.random() * 8 : 0,
      temp: 20 + Math.random() * 4,
      task: null,
      power: 0,
      progress: Math.random(),
    };
  })
);

const colony = {
  calories: 18000,
  algae: 1000,
  water: 500,
  power: 0,
  batteryCapacity: 0,
};

const dupes = Array.from({ length: 5 }, (_, i) => ({
  x: 6 + i,
  y: 8 + (i % 2),
  tx: 0,
  ty: 0,
  stress: 0,
  breath: 100,
  task: 'idle',
}));

let selectedTool = 'dig';
let mouse = { x: 0, y: 0, tileX: 0, tileY: 0 };

document.querySelectorAll('button[data-tool]').forEach((btn) => {
  btn.addEventListener('click', () => {
    selectedTool = btn.dataset.tool;
    document.querySelectorAll('button').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
  });
});

canvas.addEventListener('mousemove', (e) => {
  const r = canvas.getBoundingClientRect();
  mouse.x = e.clientX;
  mouse.y = e.clientY;
  mouse.tileX = Math.floor((e.clientX - r.left) / TILE);
  mouse.tileY = Math.floor((e.clientY - r.top) / TILE);
});

canvas.addEventListener('contextmenu', (e) => {
  e.preventDefault();
  const c = getCell(mouse.tileX, mouse.tileY);
  if (!c) return;
  tooltip.style.display = 'block';
  tooltip.style.left = `${e.clientX}px`;
  tooltip.style.top = `${e.clientY}px`;
  tooltip.innerHTML = `Type: ${Object.keys(Cell).find((k) => Cell[k] === c.type)}<br>O₂: ${c.o2.toFixed(1)} | CO₂: ${c.co2.toFixed(1)}<br>Temp: ${c.temp.toFixed(1)}°C`;
});

document.addEventListener('click', () => (tooltip.style.display = 'none'));

canvas.addEventListener('mousedown', (e) => {
  if (e.button !== 0) return;
  const c = getCell(mouse.tileX, mouse.tileY);
  if (!c) return;

  const canPlace = c.type === Cell.EMPTY || c.type === Cell.ROCK || c.type === Cell.TILE || c.type === Cell.WIRE;
  if (!canPlace) return;

  switch (selectedTool) {
    case 'dig':
      if (c.type === Cell.ROCK) c.task = 'dig';
      break;
    case 'build':
      if (c.type === Cell.EMPTY) c.task = 'buildTile';
      break;
    case 'gen':
      if (c.type === Cell.EMPTY) c.task = 'buildGen';
      break;
    case 'farm':
      if (c.type === Cell.EMPTY) c.task = 'buildFarm';
      break;
    case 'battery':
      if (c.type === Cell.EMPTY) c.task = 'buildBattery';
      break;
    case 'wire':
      if (c.type === Cell.EMPTY || c.type === Cell.TILE) c.task = 'buildWire';
      break;
    case 'cancel':
      c.task = null;
      break;
  }
});

function getCell(x, y) {
  if (x < 0 || y < 0 || x >= W || y >= H) return null;
  return world[y][x];
}

function neighbors(x, y) {
  return [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]].map(([nx, ny]) => [nx, ny, getCell(nx, ny)]);
}

function updateGases() {
  const nextO2 = world.map((r) => r.map((c) => c.o2));
  const nextCO2 = world.map((r) => r.map((c) => c.co2));

  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const c = world[y][x];
      if (c.type === Cell.ROCK || c.type === Cell.TILE) continue;

      for (const [nx, ny, n] of neighbors(x, y)) {
        if (!n || n.type === Cell.ROCK || n.type === Cell.TILE) continue;
        const o2flow = (c.o2 - n.o2) * 0.07;
        const co2flow = (c.co2 - n.co2) * 0.07;
        nextO2[y][x] -= o2flow;
        nextO2[ny][nx] += o2flow;
        nextCO2[y][x] -= co2flow;
        nextCO2[ny][nx] += co2flow;
      }

      if (c.type === Cell.GENERATOR && colony.algae > 0 && colony.power > 0.1) {
        nextO2[y][x] += 0.9;
        colony.algae -= 0.04;
        colony.power -= 0.1;
      }
      if (c.type === Cell.FARM && c.o2 > 10 && colony.water > 0.05) {
        c.progress += 0.003;
        colony.water -= 0.02;
        if (c.progress >= 1) {
          colony.calories += 160;
          c.progress = 0;
        }
      }
      c.temp += (22 - c.temp) * 0.002;
    }
  }

  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const c = world[y][x];
      c.o2 = Math.max(0, Math.min(150, nextO2[y][x] * 0.998));
      c.co2 = Math.max(0, Math.min(150, nextCO2[y][x] * 0.998));
    }
  }
}

function runPowerGrid() {
  let generators = 0;
  let batteries = 0;
  for (const row of world) {
    for (const c of row) {
      if (c.type === Cell.GENERATOR) generators++;
      if (c.type === Cell.BATTERY) batteries++;
    }
  }
  colony.batteryCapacity = batteries * 30;
  colony.power = Math.min(colony.batteryCapacity, colony.power + generators * 0.08);
}

function updateDupes() {
  let breathable = 0;
  for (const d of dupes) {
    const c = getCell(Math.round(d.x), Math.round(d.y));
    if (!c) continue;
    if (c.o2 > 8) {
      d.breath = Math.min(100, d.breath + 0.7);
      breathable++;
    } else {
      d.breath -= 0.8;
      d.stress += 0.4;
    }

    let nearest = null;
    let best = 1e9;
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const t = world[y][x].task;
        if (!t) continue;
        const dist = Math.abs(d.x - x) + Math.abs(d.y - y);
        if (dist < best) {
          best = dist;
          nearest = { x, y, t };
        }
      }
    }

    if (nearest) {
      d.task = nearest.t;
      const dx = Math.sign(nearest.x - d.x) * 0.1;
      const dy = Math.sign(nearest.y - d.y) * 0.1;
      d.x += dx;
      d.y += dy;
      if (Math.abs(nearest.x - d.x) < 0.5 && Math.abs(nearest.y - d.y) < 0.5) {
        const cell = world[nearest.y][nearest.x];
        if (cell.task === 'dig') {
          cell.type = Cell.EMPTY;
          cell.o2 = 10;
          colony.algae += 4;
        } else if (cell.task === 'buildTile') {
          cell.type = Cell.TILE;
        } else if (cell.task === 'buildGen') {
          cell.type = Cell.GENERATOR;
        } else if (cell.task === 'buildFarm') {
          cell.type = Cell.FARM;
          cell.progress = 0;
        } else if (cell.task === 'buildBattery') {
          cell.type = Cell.BATTERY;
        } else if (cell.task === 'buildWire') {
          cell.type = Cell.WIRE;
        }
        cell.task = null;
      }
    } else {
      d.task = 'idle';
      d.x += (Math.random() - 0.5) * 0.05;
      d.y += (Math.random() - 0.5) * 0.05;
    }

    if (d.breath <= 0) {
      d.breath = 45;
      d.stress += 20;
      colony.calories = Math.max(0, colony.calories - 120);
    }
    colony.calories = Math.max(0, colony.calories - 0.11);
  }

  if (breathable < dupes.length) {
    colony.calories = Math.max(0, colony.calories - 0.2);
  }
}

function draw() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const c = world[y][x];
      const px = x * TILE;
      const py = y * TILE;

      ctx.fillStyle = COLORS[c.type];
      ctx.fillRect(px, py, TILE, TILE);

      if (c.type !== Cell.ROCK && c.type !== Cell.TILE) {
        const oxy = Math.min(1, c.o2 / 80);
        const co2 = Math.min(1, c.co2 / 80);
        ctx.fillStyle = `rgba(${Math.floor(80 + oxy * 50)}, ${Math.floor(110 + oxy * 120)}, ${Math.floor(180 + oxy * 40)}, 0.35)`;
        ctx.fillRect(px, py, TILE, TILE);
        if (co2 > 0.2) {
          ctx.fillStyle = `rgba(120, 120, 120, ${co2 * 0.25})`;
          ctx.fillRect(px, py + TILE * (1 - co2 * 0.6), TILE, TILE * co2 * 0.6);
        }
      }

      if (c.type === Cell.FARM) {
        ctx.fillStyle = '#16a34a';
        ctx.fillRect(px + 3, py + TILE - 4 - c.progress * 10, TILE - 6, 3 + c.progress * 8);
      }
      if (c.type === Cell.WIRE) {
        ctx.strokeStyle = '#fde047';
        ctx.beginPath();
        ctx.moveTo(px + 2, py + TILE / 2);
        ctx.lineTo(px + TILE - 2, py + TILE / 2);
        ctx.stroke();
      }

      if (c.task) {
        ctx.strokeStyle = '#f43f5e';
        ctx.setLineDash([4, 2]);
        ctx.strokeRect(px + 2, py + 2, TILE - 4, TILE - 4);
        ctx.setLineDash([]);
      }

      ctx.strokeStyle = 'rgba(100, 116, 139, 0.1)';
      ctx.strokeRect(px, py, TILE, TILE);
    }
  }

  for (const d of dupes) {
    const px = d.x * TILE + TILE / 2;
    const py = d.y * TILE + TILE / 2;
    ctx.beginPath();
    ctx.fillStyle = d.breath > 25 ? '#f9a8d4' : '#fb7185';
    ctx.arc(px, py, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'white';
    ctx.fillRect(px - 3, py - 2, 2, 2);
    ctx.fillRect(px + 1, py - 2, 2, 2);
  }

  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 2;
  ctx.strokeRect(mouse.tileX * TILE + 1, mouse.tileY * TILE + 1, TILE - 2, TILE - 2);
}

function updateStats() {
  const avgO2 = averageGas('o2');
  const avgCO2 = averageGas('co2');
  const genCount = countType(Cell.GENERATOR);
  const farmCount = countType(Cell.FARM);
  statsEl.innerHTML = [
    `Dupes: <strong>${dupes.length}</strong>`,
    `Calories: <strong>${Math.round(colony.calories)}</strong>`,
    `Algae: <strong>${Math.round(colony.algae)}</strong>`,
    `Water: <strong>${Math.round(colony.water)}</strong>`,
    `Power: <strong>${colony.power.toFixed(1)}/${colony.batteryCapacity}</strong>`,
    `Avg O₂: <strong>${avgO2.toFixed(1)}</strong>`,
    `Avg CO₂: <strong>${avgCO2.toFixed(1)}</strong>`,
    `Generators: <strong>${genCount}</strong> Farms: <strong>${farmCount}</strong>`,
  ].join(' | ');
}

function averageGas(name) {
  let total = 0;
  let tiles = 0;
  for (const row of world) {
    for (const c of row) {
      if (c.type !== Cell.ROCK && c.type !== Cell.TILE) {
        total += c[name];
        tiles++;
      }
    }
  }
  return tiles ? total / tiles : 0;
}

function countType(type) {
  let n = 0;
  for (const row of world) for (const c of row) if (c.type === type) n++;
  return n;
}

let tick = 0;
function loop() {
  tick++;
  runPowerGrid();
  updateGases();
  updateDupes();
  updateStats();
  draw();

  if (tick % 600 === 0) {
    colony.water += 30;
  }

  requestAnimationFrame(loop);
}
loop();
