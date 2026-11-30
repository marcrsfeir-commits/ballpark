const GAME_ID = 'scratch';
const GRID_SIZE = 4;
const CELL_COUNT = GRID_SIZE * GRID_SIZE;

let gameState = {
	mode: 'daily',
	grid: [],
	scratched: new Set(),
	pairs: 0,
	moves: 0,
	startTime: 0,
	gameActive: false,
	revealed: new Map(),
};

const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');
let canvasRect = null;

function initGame(mode) {
	gameState.mode = mode;
	gameState.scratched.clear();
	gameState.pairs = 0;
	gameState.moves = 0;
	gameState.revealed.clear();
	gameState.gameActive = true;

	const seed = mode === 'daily' ? Ballpark.deviceSeed() : Math.random();
	const rng = Ballpark.rng(seed);

	gameState.grid = generateGrid(rng);
	gameState.startTime = Date.now();

	document.getElementById('results').classList.add('hidden');

	resizeCanvas();
	draw();
	updateInfo();
}

function generateGrid(rng) {
	const numbers = [];
	// Create pairs: each number 1-8 appears twice
	for (let i = 1; i <= CELL_COUNT / 2; i++) {
		numbers.push(i, i);
	}

	// Fisher-Yates shuffle
	for (let i = numbers.length - 1; i > 0; i--) {
		const j = Math.floor(rng() * (i + 1));
		[numbers[i], numbers[j]] = [numbers[j], numbers[i]];
	}

	return numbers;
}

function resizeCanvas() {
	const size = Math.min(400, canvas.parentElement.offsetWidth - 20);
	canvas.width = size;
	canvas.height = size;
	canvasRect = canvas.getBoundingClientRect();
}

function draw() {
	const cellSize = canvas.width / GRID_SIZE;
	const padding = 8;

	ctx.fillStyle = '#fff';
	ctx.fillRect(0, 0, canvas.width, canvas.height);

	ctx.strokeStyle = '#ddd';
	ctx.lineWidth = 2;
	for (let i = 0; i <= GRID_SIZE; i++) {
		ctx.beginPath();
		ctx.moveTo(i * cellSize, 0);
		ctx.lineTo(i * cellSize, canvas.height);
		ctx.stroke();

		ctx.beginPath();
		ctx.moveTo(0, i * cellSize);
		ctx.lineTo(canvas.width, i * cellSize);
		ctx.stroke();
	}

	// Draw numbers or scratch effect
	gameState.grid.forEach((num, idx) => {
		const row = Math.floor(idx / GRID_SIZE);
		const col = idx % GRID_SIZE;
		const x = col * cellSize + cellSize / 2;
		const y = row * cellSize + cellSize / 2;

		if (gameState.scratched.has(idx)) {
			// Draw checkmark
			ctx.strokeStyle = '#667eea';
			ctx.lineWidth = 4;
			ctx.lineCap = 'round';

			const checkSize = cellSize * 0.25;
			const checkX = x - checkSize;
			const checkY = y;

			ctx.beginPath();
			ctx.moveTo(checkX, checkY);
			ctx.lineTo(x - checkSize * 0.3, y + checkSize * 0.4);
			ctx.lineTo(x + checkSize * 0.5, y - checkSize * 0.4);
			ctx.stroke();
		} else {
			// Draw number
			ctx.fillStyle = '#333';
			ctx.font = `bold ${cellSize * 0.4}px system-ui`;
			ctx.textAlign = 'center';
			ctx.textBaseline = 'middle';
			ctx.fillText(num, x, y);
		}
	});
}

function getClickedCell(e) {
	const rect = canvasRect;
	const x = e.clientX - rect.left;
	const y = e.clientY - rect.top;

	const cellSize = canvas.width / GRID_SIZE;
	const col = Math.floor(x / cellSize);
	const row = Math.floor(y / cellSize);

	if (col < 0 || col >= GRID_SIZE || row < 0 || row >= GRID_SIZE) {
		return -1;
	}

	return row * GRID_SIZE + col;
}

canvas.addEventListener('click', (e) => {
	if (!gameState.gameActive) return;

	const idx = getClickedCell(e);
	if (idx < 0 || gameState.scratched.has(idx)) return;

	const num = gameState.grid[idx];

	if (gameState.revealed.has(idx)) {
		// Second click on same cell - shouldn't happen
		return;
	} else if (gameState.revealed.size > 0) {
		// Second click on a different cell
		const [firstIdx, firstNum] = gameState.revealed.entries().next().value;

		if (firstNum === num) {
			// Match found!
			gameState.scratched.add(firstIdx);
			gameState.scratched.add(idx);
			gameState.pairs++;
			gameState.revealed.clear();

			if (gameState.pairs === CELL_COUNT / 2) {
				endGame();
			}
		} else {
			// No match - clear revealed
			gameState.revealed.clear();
		}

		gameState.moves++;
	} else {
		// First click
		gameState.revealed.set(idx, num);
		gameState.moves++;
	}

	updateInfo();
	draw();
});

function updateInfo() {
	const elapsed = Math.floor((Date.now() - gameState.startTime) / 1000);
	const mins = Math.floor(elapsed / 60);
	const secs = elapsed % 60;
	const timeStr = `${mins}:${secs.toString().padStart(2, '0')}`;

	document.getElementById('timer').textContent = timeStr;
	document.getElementById('moves').textContent = `${gameState.pairs}/${CELL_COUNT / 2}`;
}

function endGame() {
	gameState.gameActive = false;
	const elapsed = Math.floor((Date.now() - gameState.startTime) / 1000);
	const mins = Math.floor(elapsed / 60);
	const secs = elapsed % 60;
	const timeStr = `${mins}:${secs.toString().padStart(2, '0')}`;

	document.getElementById('resultTime').textContent = timeStr;
	document.getElementById('resultPairs').textContent = `${gameState.pairs}/${CELL_COUNT / 2}`;
	document.getElementById('resultMoves').textContent = gameState.moves;

	const shareText = `SCRATCH: ${gameState.pairs}/${CELL_COUNT / 2} · ${timeStr} · ${gameState.moves} moves`;
	document.getElementById('shareText').value = shareText;

	Ballpark.report(GAME_ID, {
		score: gameState.pairs,
		max: CELL_COUNT / 2,
		label: `${timeStr}`,
	});

	document.getElementById('results').classList.remove('hidden');
}

document.getElementById('copyBtn').addEventListener('click', async () => {
	const text = document.getElementById('shareText').value;
	try {
		await navigator.clipboard.writeText(text);
		const btn = document.getElementById('copyBtn');
		const orig = btn.textContent;
		btn.textContent = 'Copied!';
		setTimeout(() => {
			btn.textContent = orig;
		}, 1500);
	} catch (e) {
		console.error('Copy failed:', e);
	}
});

document.getElementById('newBtn').addEventListener('click', () => {
	initGame(gameState.mode);
});

document.querySelectorAll('.mode-btn').forEach((btn) => {
	btn.addEventListener('click', () => {
		document.querySelectorAll('.mode-btn').forEach((b) => b.classList.remove('active'));
		btn.classList.add('active');
		initGame(btn.dataset.mode);
	});
});

window.addEventListener('resize', () => {
	resizeCanvas();
	draw();
});

// Test hooks for puppeteer
window.__scratch = {
	getGrid: () => gameState.grid,
	getScratchedCount: () => gameState.scratched.size,
	getPairs: () => gameState.pairs,
	getMoves: () => gameState.moves,
};

// Initialize on load
initGame('daily');
