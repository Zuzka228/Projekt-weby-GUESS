const WORD_API = "https://api.datamuse.com/words";
const MAX_TRIES = 7;
const WORD_LENGTH = 4;
const STORAGE_KEY = "guess-game-state";

const fallbackWords = [
  "able", "bake", "calm", "dawn", "echo", "film", "game", "hero",
  "idea", "jump", "kind", "lamp", "mind", "note", "open", "play",
  "quiz", "road", "star", "time", "unit", "view", "wind", "zone"
];

let secret = "";
let triesLeft = MAX_TRIES;
let score = 0;
let combo = 0;
let bestScore = 0;
let history = [];
let roundActive = false;
let cachedWords = [];

const usedWords = new Set();

const board = document.getElementById("board");
const input = document.getElementById("input");
const form = document.getElementById("guessForm");
const submitButton = document.getElementById("submit");
const restartButton = document.getElementById("restart");

const scoreEl = document.getElementById("score");
const comboEl = document.getElementById("combo");
const triesEl = document.getElementById("tries");
const bestScoreEl = document.getElementById("bestScore");
const message = document.getElementById("message");
const historyList = document.getElementById("historyList");

async function fetchJsonWithTimeout(url, timeout = 3500) {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeout);

  try {
    const response = await fetch(url, { signal: controller.signal });

    if (!response.ok) {
      throw new Error("Request failed.");
    }

    return await response.json();
  } finally {
    clearTimeout(timeoutId);
  }
}

function loadState() {
  const savedState = localStorage.getItem(STORAGE_KEY);

  if (!savedState) return;

  try {
    const data = JSON.parse(savedState);
    score = Number(data.score) || 0;
    combo = Number(data.combo) || 0;
    bestScore = Number(data.bestScore) || 0;
    history = Array.isArray(data.history) ? data.history.slice(0, 5) : [];
  } catch {
    localStorage.removeItem(STORAGE_KEY);
  }
}

function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify({
    score,
    combo,
    bestScore,
    history
  }));
}

async function fetchWordList() {
  const data = await fetchJsonWithTimeout(`${WORD_API}?sp=????&max=1000`);
  return data
    .map((item) => item.word.toLowerCase())
    .filter((word) => /^[a-z]{4}$/.test(word));
}

async function isValidWord(word) {
  if (fallbackWords.includes(word) || cachedWords.includes(word)) {
    return true;
  }

  try {
    const data = await fetchJsonWithTimeout(`${WORD_API}?sp=${encodeURIComponent(word)}&max=1`, 2500);
    return data.some((item) => item.word.toLowerCase() === word);
  } catch {
    return false;
  }
}

async function getNewWord() {
  if (cachedWords.length === 0) {
    try {
      cachedWords = await fetchWordList();
    } catch {
      cachedWords = [...fallbackWords];
      setMessage("API je momentalne nedostupne, pouzivam zalozni slovnik.", true);
    }
  }

  const availableWords = cachedWords.filter((word) => !usedWords.has(word));

  if (availableWords.length === 0) {
    usedWords.clear();
    return cachedWords[Math.floor(Math.random() * cachedWords.length)];
  }

  const word = availableWords[Math.floor(Math.random() * availableWords.length)];
  usedWords.add(word);
  return word;
}

async function newGame() {
  setLoading(true);
  try {
    secret = await getNewWord();
    triesLeft = MAX_TRIES;
    roundActive = true;
    board.innerHTML = "";
    input.value = "";

    updateStats();
    setMessage("Nove slovo je pripravene.");
    console.log("SECRET:", secret);
  } catch {
    setMessage("Nepodarilo se pripravit nove slovo.", true);
  } finally {
    setLoading(false);
    input.focus();
  }
}

function createEmptyBoard() {
  for (let rowIndex = 0; rowIndex < MAX_TRIES; rowIndex++) {
    const row = document.createElement("div");
    row.className = "row";

    for (let cellIndex = 0; cellIndex < WORD_LENGTH; cellIndex++) {
      const cell = document.createElement("div");
      cell.className = "cell";
      row.appendChild(cell);
    }

    board.appendChild(row);
  }
}

function updateStats() {
  bestScore = Math.max(bestScore, score);
  scoreEl.textContent = score;
  comboEl.textContent = combo;
  triesEl.textContent = triesLeft;
  bestScoreEl.textContent = bestScore;
  renderHistory();
  saveState();
}

function renderHistory() {
  if (!historyList) return;

  historyList.innerHTML = "";

  if (history.length === 0) {
    const item = document.createElement("li");
    item.textContent = "Zatim zadna odehrana kola.";
    historyList.appendChild(item);
    return;
  }

  history.forEach((game) => {
    const item = document.createElement("li");
    item.innerHTML = `<span>${game.word.toUpperCase()}</span><strong>${game.result}</strong>`;
    historyList.appendChild(item);
  });
}

function setMessage(text, isError = false) {
  message.textContent = text;
  message.classList.toggle("error", isError);
}

function setLoading(isLoading) {
  submitButton.disabled = isLoading;
  restartButton.disabled = isLoading;
  input.disabled = isLoading;
}

function createRow(word, result) {
  const row = document.createElement("div");
  row.className = "row";

  word.split("").forEach((letter, index) => {
    const cell = document.createElement("div");
    cell.className = `cell filled ${result[index]}`;
    cell.textContent = letter.toUpperCase();
    row.appendChild(cell);
  });

  board.appendChild(row);
}

function checkGuess(guess) {
  const result = Array(WORD_LENGTH).fill("wrong");
  const secretLetters = secret.split("");

  for (let i = 0; i < WORD_LENGTH; i++) {
    if (guess[i] === secret[i]) {
      result[i] = "correct";
      secretLetters[i] = null;
    }
  }

  for (let i = 0; i < WORD_LENGTH; i++) {
    if (result[i] === "correct") continue;

    const index = secretLetters.indexOf(guess[i]);
    if (index !== -1) {
      result[i] = "present";
      secretLetters[index] = null;
    }
  }

  return result;
}

function addHistory(result) {
  history.unshift({
    word: secret,
    result
  });
  history = history.slice(0, 5);
}

async function submitGuess(event) {
  event.preventDefault();

  if (!roundActive) return;

  const guess = input.value.toLowerCase().trim();

  if (!/^[a-z]{4}$/.test(guess)) {
    setMessage("Zadej presne 4 anglicka pismena.", true);
    return;
  }

  setLoading(true);
  const valid = await isValidWord(guess);
  setLoading(false);

  if (!valid) {
    setMessage("This word doesnt exist.", true);
    return;
  }

  const result = checkGuess(guess);
  createRow(guess, result);
  triesLeft--;
  input.value = "";

  if (guess === secret) {
    roundActive = false;
    combo++;
    score += 10 * combo;
    addHistory("win");
    setMessage(`Spravne! Ziskavas ${10 * combo} bodu.`);
    updateStats();
    setTimeout(newGame, 2000);
    return;
  }

  if (triesLeft === 0) {
    roundActive = false;
    combo = 0;
    addHistory("loss");
    setMessage(`Konec hry. Hledane slovo bylo ${secret.toUpperCase()}.`, true);
    updateStats();
    setTimeout(newGame, 3000);
    return;
  }

  setMessage("Zkus dalsi tip.");
  updateStats();
}

function restartGame() {
  combo = 0;
  updateStats();
  newGame();
}

function registerServiceWorker() {
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("service-worker.js?v=3");
  }
}

form.addEventListener("submit", submitGuess);
restartButton.addEventListener("click", restartGame);

input.addEventListener("input", () => {
  input.value = input.value.toLowerCase().replace(/[^a-z]/g, "").slice(0, WORD_LENGTH);
});

loadState();
updateStats();
newGame();
registerServiceWorker();
