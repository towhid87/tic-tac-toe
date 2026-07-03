/**
 * Tic Tac Toe SPA — Client Application
 * ES6 classes separating game logic from UI
 */

/* ─── Configuration ──────────────────────────────────────────────────────── */
const CONFIG = {
  // Override for split frontend/backend deployment (e.g. Vercel frontend + Render backend)
  SOCKET_URL: window.TTT_SOCKET_URL || undefined,
  AI_DELAY_MIN: 400,
  AI_DELAY_MAX: 900,
  AVATARS: ['🎮', '🎯', '🚀', '🦄', '🐱', '🐶', '🦊', '🐼', '🦁', '🐸', '👾', '🤖', '⚡', '🔥', '💎', '🎲']
};

const WIN_LINES = [
  [0, 1, 2], [3, 4, 5], [6, 7, 8],
  [0, 3, 6], [1, 4, 7], [2, 5, 8],
  [0, 4, 8], [2, 4, 6]
];

/* ═══════════════════════════════════════════════════════════════════════════
   GameEngine — Pure game logic (no DOM)
   ═══════════════════════════════════════════════════════════════════════════ */
class GameEngine {
  constructor() {
    this.reset();
  }

  reset() {
    this.board = Array(9).fill(null);
    this.currentTurn = 'X';
    this.winner = null;
    this.winningLine = null;
    this.gameOver = false;
    this.moveHistory = [];
  }

  /** Get copy of current board */
  getBoard() {
    return [...this.board];
  }

  /** Available cell indices */
  availableMoves(board = this.board) {
    return board.reduce((acc, cell, i) => {
      if (cell === null) acc.push(i);
      return acc;
    }, []);
  }

  /** Check winner on a board state */
  checkWinner(board = this.board) {
    for (const [a, b, c] of WIN_LINES) {
      if (board[a] && board[a] === board[b] && board[a] === board[c]) {
        return { winner: board[a], line: [a, b, c] };
      }
    }
    return null;
  }

  /** Check if board is a draw */
  isDraw(board = this.board) {
    return board.every(c => c !== null) && !this.checkWinner(board);
  }

  /**
   * Apply a move locally
   * @returns {{ success: boolean, error?: string }}
   */
  makeMove(index, symbol) {
    if (this.gameOver) return { success: false, error: 'Game is over.' };
    if (this.currentTurn !== symbol) return { success: false, error: 'Not your turn.' };
    if (index < 0 || index > 8 || !Number.isInteger(index)) return { success: false, error: 'Invalid cell.' };
    if (this.board[index] !== null) return { success: false, error: 'Cell taken.' };

    this.board[index] = symbol;
    this.moveHistory.push({ index, symbol });

    const result = this.checkWinner();
    if (result) {
      this.winner = result.winner;
      this.winningLine = result.line;
      this.gameOver = true;
    } else if (this.isDraw()) {
      this.gameOver = true;
    } else {
      this.currentTurn = symbol === 'X' ? 'O' : 'X';
    }

    return { success: true };
  }

  /** Undo last move (local mode only) */
  undo() {
    if (this.moveHistory.length === 0 || this.gameOver) return false;
    const last = this.moveHistory.pop();
    this.board[last.index] = null;
    this.currentTurn = last.symbol;
    return true;
  }

  /** Load external board state (online sync) */
  loadState({ board, currentTurn, winner, winningLine, gameOver, moveHistory }) {
    this.board = [...board];
    this.currentTurn = currentTurn;
    this.winner = winner;
    this.winningLine = winningLine;
    this.gameOver = gameOver;
    this.moveHistory = moveHistory ? [...moveHistory] : [];
  }
}

/* ═══════════════════════════════════════════════════════════════════════════
   AIPlayer — Robot opponent with difficulty levels
   ═══════════════════════════════════════════════════════════════════════════ */
class AIPlayer {
  constructor(symbol = 'O') {
    this.symbol = symbol;
    this.opponent = symbol === 'O' ? 'X' : 'O';
  }

  /**
   * Get best move for given difficulty
   * @param {string[]} board
   * @param {'easy'|'medium'|'hard'|'impossible'} difficulty
   * @returns {number} cell index
   */
  getMove(board, difficulty) {
    const moves = board.reduce((acc, c, i) => (c === null ? [...acc, i] : acc), []);

    switch (difficulty) {
      case 'easy':
        return moves[Math.floor(Math.random() * moves.length)];

      case 'medium':
        return this._mediumMove(board, moves);

      case 'hard':
        return Math.random() < 0.7
          ? this._minimax(board, this.symbol).index
          : this._mediumMove(board, moves);

      case 'impossible':
      default:
        return this._minimax(board, this.symbol).index;
    }
  }

  /** Medium: win if possible, block opponent, else random/heuristic */
  _mediumMove(board, moves) {
    const win = this._findWinningMove(board, this.symbol);
    if (win !== -1) return win;

    const block = this._findWinningMove(board, this.opponent);
    if (block !== -1) return block;

    // Prefer center, then corners, then edges
    if (board[4] === null) return 4;
    const corners = [0, 2, 6, 8].filter(i => board[i] === null);
    if (corners.length) return corners[Math.floor(Math.random() * corners.length)];

    return moves[Math.floor(Math.random() * moves.length)];
  }

  _findWinningMove(board, symbol) {
    for (let i = 0; i < 9; i++) {
      if (board[i] !== null) continue;
      board[i] = symbol;
      const won = WIN_LINES.some(([a, b, c]) => board[a] === symbol && board[b] === symbol && board[c] === symbol);
      board[i] = null;
      if (won) return i;
    }
    return -1;
  }

  /**
   * Minimax with alpha-beta pruning
   * @returns {{ index: number, score: number }}
   */
  _minimax(board, player, depth = 0, alpha = -Infinity, beta = Infinity) {
    const winner = this._checkWinner(board);
    if (winner === this.symbol) return { index: -1, score: 10 - depth };
    if (winner === this.opponent) return { index: -1, score: depth - 10 };
    if (board.every(c => c !== null)) return { index: -1, score: 0 };

    const moves = board.reduce((acc, c, i) => (c === null ? [...acc, i] : acc), []);
    let bestMove = { index: moves[0], score: player === this.symbol ? -Infinity : Infinity };

    for (const index of moves) {
      board[index] = player;
      const next = player === this.symbol ? this.opponent : this.symbol;
      const result = this._minimax(board, next, depth + 1, alpha, beta);
      board[index] = null;

      if (player === this.symbol) {
        if (result.score > bestMove.score) bestMove = { index, score: result.score };
        alpha = Math.max(alpha, result.score);
      } else {
        if (result.score < bestMove.score) bestMove = { index, score: result.score };
        beta = Math.min(beta, result.score);
      }

      if (beta <= alpha) break;
    }

    return bestMove;
  }

  _checkWinner(board) {
    for (const [a, b, c] of WIN_LINES) {
      if (board[a] && board[a] === board[b] && board[a] === board[c]) return board[a];
    }
    return null;
  }
}

/* ═══════════════════════════════════════════════════════════════════════════
   SoundManager — Web Audio synthesized sounds
   ═══════════════════════════════════════════════════════════════════════════ */
class SoundManager {
  constructor() {
    this.enabled = true;
    this.ctx = null;
  }

  _ensureContext() {
    if (!this.ctx) {
      this.ctx = new (window.AudioContext || window.webkitAudioContext)();
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
    return this.ctx;
  }

  setEnabled(val) {
    this.enabled = val;
  }

  _playTone(frequency, duration, type = 'sine', volume = 0.15) {
    if (!this.enabled) return;
    try {
      const ctx = this._ensureContext();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.value = frequency;
      gain.gain.setValueAtTime(volume, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + duration);
    } catch (_) { /* audio not available */ }
  }

  click() { this._playTone(800, 0.08, 'sine', 0.1); }
  win() {
    this._playTone(523, 0.15, 'sine', 0.12);
    setTimeout(() => this._playTone(659, 0.15, 'sine', 0.12), 100);
    setTimeout(() => this._playTone(784, 0.25, 'sine', 0.12), 200);
  }
  lose() {
    this._playTone(400, 0.2, 'sawtooth', 0.08);
    setTimeout(() => this._playTone(300, 0.3, 'sawtooth', 0.08), 150);
  }
  draw() {
    this._playTone(440, 0.2, 'triangle', 0.1);
    setTimeout(() => this._playTone(440, 0.2, 'triangle', 0.1), 200);
  }
}

/* ═══════════════════════════════════════════════════════════════════════════
   Storage — LocalStorage wrapper
   ═══════════════════════════════════════════════════════════════════════════ */
class Storage {
  static KEY = 'ttt_data';

  static defaults() {
    return {
      scores: { player: 0, robot: 0, friend: 0, draws: 0 },
      settings: { sound: true, animations: true, theme: 'dark' },
      rejoinToken: null,
      roomId: null
    };
  }

  static load() {
    try {
      const raw = localStorage.getItem(this.KEY);
      if (!raw) return this.defaults();
      return { ...this.defaults(), ...JSON.parse(raw) };
    } catch {
      return this.defaults();
    }
  }

  static save(data) {
    localStorage.setItem(this.KEY, JSON.stringify(data));
  }

  static getScores() { return this.load().scores; }
  static getSettings() { return this.load().settings; }

  static updateScores(updater) {
    const data = this.load();
    updater(data.scores);
    this.save(data);
  }

  static updateSettings(settings) {
    const data = this.load();
    data.settings = { ...data.settings, ...settings };
    this.save(data);
  }

  static resetScores() {
    const data = this.load();
    data.scores = this.defaults().scores;
    this.save(data);
  }

  static setRejoin(roomId, token) {
    const data = this.load();
    data.roomId = roomId;
    data.rejoinToken = token;
    this.save(data);
  }

  static clearRejoin() {
    const data = this.load();
    data.roomId = null;
    data.rejoinToken = null;
    this.save(data);
  }
}

/* ═══════════════════════════════════════════════════════════════════════════
   Confetti — Canvas particle effect
   ═══════════════════════════════════════════════════════════════════════════ */
class Confetti {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.particles = [];
    this.animating = false;
  }

  burst() {
    this.canvas.width = window.innerWidth;
    this.canvas.height = window.innerHeight;
    const colors = ['#6366f1', '#a855f7', '#ec4899', '#22c55e', '#f59e0b', '#818cf8'];
    this.particles = [];

    for (let i = 0; i < 120; i++) {
      this.particles.push({
        x: this.canvas.width / 2,
        y: this.canvas.height / 2,
        vx: (Math.random() - 0.5) * 12,
        vy: (Math.random() - 1) * 12 - 4,
        color: colors[Math.floor(Math.random() * colors.length)],
        size: Math.random() * 8 + 4,
        rotation: Math.random() * 360,
        rotSpeed: (Math.random() - 0.5) * 10,
        life: 1
      });
    }

    if (!this.animating) {
      this.animating = true;
      this._animate();
    }
  }

  _animate() {
    this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    let alive = false;

    for (const p of this.particles) {
      if (p.life <= 0) continue;
      alive = true;
      p.x += p.vx;
      p.y += p.vy;
      p.vy += 0.15;
      p.rotation += p.rotSpeed;
      p.life -= 0.012;

      this.ctx.save();
      this.ctx.translate(p.x, p.y);
      this.ctx.rotate((p.rotation * Math.PI) / 180);
      this.ctx.globalAlpha = Math.max(0, p.life);
      this.ctx.fillStyle = p.color;
      this.ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size);
      this.ctx.restore();
    }

    if (alive) {
      requestAnimationFrame(() => this._animate());
    } else {
      this.animating = false;
      this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    }
  }
}

/* ═══════════════════════════════════════════════════════════════════════════
   OnlineClient — Socket.IO wrapper
   ═══════════════════════════════════════════════════════════════════════════ */
class OnlineClient {
  constructor(callbacks) {
    this.callbacks = callbacks;
    this.socket = null;
    this.roomId = null;
    this.symbol = null;
    this.connected = false;
    this.rejoinToken = null;
  }

  connect() {
    return new Promise((resolve, reject) => {
      if (typeof io === 'undefined') {
        reject(new Error('Socket.IO not loaded'));
        return;
      }

      const opts = CONFIG.SOCKET_URL ? { path: '/socket.io' } : {};
      this.socket = CONFIG.SOCKET_URL
        ? io(CONFIG.SOCKET_URL, opts)
        : io(opts);

      this.socket.on('connect', () => {
        this.connected = true;
        this.rejoinToken = this.socket.id;
        this.callbacks.onConnect?.();
        resolve();
      });

      this.socket.on('disconnect', () => {
        this.connected = false;
        this.callbacks.onDisconnect?.();
      });

      this.socket.on('connect_error', () => {
        this.callbacks.onConnectError?.();
        reject(new Error('Connection failed'));
      });

      this.socket.on('gameStart', (data) => this.callbacks.onGameStart?.(data));
      this.socket.on('stateUpdate', (data) => this.callbacks.onStateUpdate?.(data));
      this.socket.on('gameRestarted', (data) => this.callbacks.onGameRestarted?.(data));
      this.socket.on('opponentJoined', () => this.callbacks.onOpponentJoined?.());
      this.socket.on('opponentDisconnected', (data) => this.callbacks.onOpponentDisconnected?.(data));
      this.socket.on('opponentReconnected', (data) => this.callbacks.onOpponentReconnected?.(data));
      this.socket.on('opponentLeft', (data) => this.callbacks.onOpponentLeft?.(data));
      this.socket.on('emojiReaction', (data) => this.callbacks.onEmojiReaction?.(data));
    });
  }

  createRoom(name, avatar) {
    return new Promise((resolve, reject) => {
      this.socket.emit('createRoom', { name, avatar }, (res) => {
        if (res.success) {
          this.roomId = res.roomId;
          this.symbol = 'X';
          Storage.setRejoin(this.roomId, this.socket.id);
          resolve(res);
        } else {
          reject(new Error(res.error));
        }
      });
    });
  }

  joinRoom(roomId, name, avatar, rejoinToken) {
    return new Promise((resolve, reject) => {
      this.socket.emit('joinRoom', { roomId, name, avatar, rejoinToken }, (res) => {
        if (res.success) {
          this.roomId = roomId.toUpperCase();
          this.symbol = res.state.yourSymbol;
          Storage.setRejoin(this.roomId, this.socket.id);
          resolve(res);
        } else {
          reject(new Error(res.error));
        }
      });
    });
  }

  reconnectToRoom(roomId, rejoinToken) {
    return new Promise((resolve, reject) => {
      this.socket.emit('reconnectToRoom', { roomId, rejoinToken }, (res) => {
        if (res.success) {
          this.roomId = roomId.toUpperCase();
          this.symbol = res.state.yourSymbol;
          this.rejoinToken = res.rejoinToken;
          Storage.setRejoin(this.roomId, this.rejoinToken);
          resolve(res);
        } else {
          reject(new Error(res.error));
        }
      });
    });
  }

  sendMove(index) {
    return new Promise((resolve, reject) => {
      this.socket.emit('playerMove', { roomId: this.roomId, index }, (res) => {
        if (res?.success) resolve();
        else reject(new Error(res?.error || 'Move rejected'));
      });
    });
  }

  restartGame() {
    return new Promise((resolve, reject) => {
      this.socket.emit('restartGame', { roomId: this.roomId }, (res) => {
        if (res?.success) resolve();
        else reject(new Error(res?.error));
      });
    });
  }

  leaveGame() {
    if (this.socket && this.roomId) {
      this.socket.emit('leaveGame', { roomId: this.roomId });
    }
    Storage.clearRejoin();
    this.roomId = null;
    this.symbol = null;
  }

  sendEmoji(emoji) {
    if (this.socket && this.roomId) {
      this.socket.emit('emojiReaction', { roomId: this.roomId, emoji });
    }
  }

  disconnect() {
    this.leaveGame();
    this.socket?.disconnect();
    this.socket = null;
  }
}

/* ═══════════════════════════════════════════════════════════════════════════
   UIController — DOM rendering and interactions
   ═══════════════════════════════════════════════════════════════════════════ */
class UIController {
  constructor(sound, settings) {
    this.sound = sound;
    this.settings = settings;
    this.confetti = new Confetti(document.getElementById('confetti-canvas'));
    this.focusedCell = 4;
    this._cacheElements();
    this._bindRipple();
  }

  _cacheElements() {
    this.screens = {
      home: document.getElementById('screen-home'),
      difficulty: document.getElementById('screen-difficulty'),
      lobby: document.getElementById('screen-lobby'),
      game: document.getElementById('screen-game')
    };
    this.board = document.getElementById('board');
    this.turnIndicator = document.getElementById('turn-indicator');
    this.gameModeLabel = document.getElementById('game-mode-label');
    this.winLine = document.getElementById('win-line');
    this.resultPopup = document.getElementById('result-popup');
    this.resultTitle = document.getElementById('result-title');
    this.resultSubtitle = document.getElementById('result-subtitle');
    this.resultIcon = document.getElementById('result-icon');
    this.moveHistoryList = document.getElementById('move-history-list');
    this.toastContainer = document.getElementById('toast-container');
    this.connectionBanner = document.getElementById('connection-banner');
    this.connectionMessage = document.getElementById('connection-message');
    this.emojiBar = document.getElementById('emoji-bar');
    this.onlineStatus = document.getElementById('online-status');
    this.floatingEmoji = document.getElementById('floating-emoji');
    this.btnUndo = document.getElementById('btn-undo');
  }

  /* ─── Screen Navigation ──────────────────────────────────────────────── */
  showScreen(name) {
    Object.values(this.screens).forEach(s => s.classList.remove('active'));
    this.screens[name]?.classList.add('active');
  }

  applySettings(settings) {
    document.documentElement.setAttribute('data-theme', settings.theme);
    document.body.classList.toggle('no-animations', !settings.animations);
    this.sound.setEnabled(settings.sound);

    document.getElementById('setting-sound').classList.toggle('active', settings.sound);
    document.getElementById('setting-sound').setAttribute('aria-checked', settings.sound);
    document.getElementById('setting-animations').classList.toggle('active', settings.animations);
    document.getElementById('setting-animations').setAttribute('aria-checked', settings.animations);

    document.querySelectorAll('.theme-btn').forEach(btn => {
      const active = btn.dataset.theme === settings.theme;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-pressed', active);
    });
  }

  updateHomeStats(scores) {
    document.getElementById('home-stat-player').textContent = scores.player;
    document.getElementById('home-stat-robot').textContent = scores.robot;
    document.getElementById('home-stat-friend').textContent = scores.friend;
    document.getElementById('home-stat-draws').textContent = scores.draws;
  }

  /* ─── Board Rendering ────────────────────────────────────────────────── */
  initBoard(onCellClick) {
    this.onCellClick = onCellClick;
    this.board.innerHTML = '';
    for (let i = 0; i < 9; i++) {
      const cell = document.createElement('button');
      cell.className = 'cell';
      cell.dataset.index = i;
      cell.setAttribute('role', 'gridcell');
      cell.setAttribute('aria-label', `Cell ${i + 1}, empty`);
      cell.setAttribute('tabindex', i === 4 ? '0' : '-1');
      cell.addEventListener('click', () => this.onCellClick?.(i));
      this.board.appendChild(cell);
    }
    this.board.addEventListener('keydown', (e) => this._handleBoardKeydown(e));
  }

  renderBoard(boardState, { disabled = false, winningLine = null, lastMove = null } = {}) {
    const cells = this.board.querySelectorAll('.cell');
    const animate = !document.body.classList.contains('no-animations');

    cells.forEach((cell, i) => {
      const val = boardState[i] || '';
      const prev = cell.dataset.val || '';

      // Only update cell content when the mark actually changes
      if (val !== prev) {
        cell.dataset.val = val;
        cell.replaceChildren();
        if (val) {
          const mark = document.createElement('span');
          mark.className = `cell-mark mark-${val.toLowerCase()}`;
          mark.textContent = val;
          if (animate) mark.classList.add('just-placed');
          cell.appendChild(mark);
        }
      }

      cell.classList.toggle('filled', !!val);
      cell.classList.toggle('disabled', disabled || !!val);
      cell.classList.toggle('winning', !!winningLine?.includes(i));

      if (val) {
        cell.setAttribute('aria-label', `Cell ${i + 1}, ${val}`);
      } else {
        cell.setAttribute('aria-label', `Cell ${i + 1}, empty`);
      }
    });

    if (winningLine) {
      this._drawWinLine(winningLine);
    } else {
      this._clearWinLine();
    }
  }

  _drawWinLine(cells) {
    const boardRect = this.board.getBoundingClientRect();
    const cellEls = cells.map(i => this.board.children[i]);
    const centers = cellEls.map(el => {
      const r = el.getBoundingClientRect();
      return {
        x: r.left + r.width / 2 - boardRect.left,
        y: r.top + r.height / 2 - boardRect.top
      };
    });

    const line = this.winLine.querySelector('line');
    line.setAttribute('x1', centers[0].x);
    line.setAttribute('y1', centers[0].y);
    line.setAttribute('x2', centers[2].x);
    line.setAttribute('y2', centers[2].y);
    this.winLine.classList.add('visible');
  }

  _clearWinLine() {
    this.winLine.classList.remove('visible');
  }

  setTurnIndicator(turn, label) {
    const markClass = turn === 'X' ? 'mark-x' : 'mark-o';
    this.turnIndicator.innerHTML = `${label || 'Player'} <span class="${markClass}">${turn}</span> Turn`;
  }

  setGameModeLabel(text) {
    this.gameModeLabel.textContent = text;
  }

  setupScoreboard(mode, scores) {
    const label1 = document.getElementById('score-label-1');
    const label2 = document.getElementById('score-label-2');
    const score1 = document.getElementById('score-1');
    const score2 = document.getElementById('score-2');
    const scoreDraws = document.getElementById('score-draws');

    if (mode === 'robot') {
      label1.textContent = 'You (X)';
      label2.textContent = 'Robot (O)';
      score1.textContent = scores.player;
      score2.textContent = scores.robot;
    } else if (mode === 'online') {
      label1.textContent = 'You';
      label2.textContent = 'Friend';
      score1.textContent = scores.player;
      score2.textContent = scores.friend;
    } else {
      label1.textContent = 'Player X';
      label2.textContent = 'Player O';
      score1.textContent = scores.player;
      score2.textContent = scores.friend;
    }
    scoreDraws.textContent = scores.draws;
  }

  updateMoveHistory(history) {
    this.moveHistoryList.innerHTML = history
      .map((m, i) => `<li>Move ${i + 1}: ${m.symbol} → Cell ${m.index + 1}</li>`)
      .join('');
  }

  showUndo(show) {
    this.btnUndo.classList.toggle('hidden', !show);
  }

  showOnlineUI(show) {
    this.emojiBar.classList.toggle('hidden', !show);
    this.onlineStatus.classList.toggle('hidden', !show);
  }

  setOnlineAvatars(playerX, playerO) {
    if (playerX) {
      document.getElementById('avatar-x').textContent = playerX.avatar;
      document.getElementById('status-x').classList.toggle('online', playerX.connected);
      document.getElementById('status-x').classList.toggle('offline', !playerX.connected);
    }
    if (playerO) {
      document.getElementById('avatar-o').textContent = playerO.avatar;
      document.getElementById('status-o').classList.toggle('online', playerO.connected);
      document.getElementById('status-o').classList.toggle('offline', !playerO.connected);
    }
  }

  /* ─── Lobby ──────────────────────────────────────────────────────────── */
  setupLobby(roomId) {
    const link = `${window.location.origin}${window.location.pathname}?game=${roomId}`;
    document.getElementById('game-id').textContent = roomId;
    document.getElementById('game-link').value = link;
    document.getElementById('qr-code').src =
      `https://api.qrserver.com/v1/create-qr-code/?size=160x160&data=${encodeURIComponent(link)}`;
    document.getElementById('lobby-waiting').classList.remove('hidden');
    document.getElementById('lobby-create').classList.remove('hidden');
    document.getElementById('lobby-join').classList.add('hidden');
  }

  showLobbyJoining() {
    document.getElementById('lobby-create').classList.add('hidden');
    document.getElementById('lobby-waiting').classList.add('hidden');
    document.getElementById('lobby-join').classList.remove('hidden');
  }

  hideWaiting() {
    document.getElementById('lobby-waiting').classList.add('hidden');
  }

  /* ─── Result Popup ───────────────────────────────────────────────────── */
  showResult({ title, subtitle, icon, isWin }) {
    this.resultTitle.textContent = title;
    this.resultSubtitle.textContent = subtitle || '';
    this.resultIcon.textContent = icon;
    this.resultPopup.classList.remove('hidden');
    this._savedScrollY = window.scrollY;
    document.body.classList.add('result-open');
    document.body.style.overflow = 'hidden';
    document.body.style.position = 'fixed';
    document.body.style.width = '100%';
    document.body.style.top = `-${this._savedScrollY}px`;
    if (isWin) this.confetti.burst();
    requestAnimationFrame(() => document.getElementById('btn-play-again')?.focus());
  }

  hideResult() {
    this.resultPopup.classList.add('hidden');
    document.body.classList.remove('result-open');
    document.body.style.overflow = '';
    document.body.style.position = '';
    document.body.style.width = '';
    document.body.style.top = '';
    if (this._savedScrollY != null) {
      window.scrollTo(0, this._savedScrollY);
      this._savedScrollY = null;
    }
  }

  /* ─── Modals ─────────────────────────────────────────────────────────── */
  showModal(id) {
    document.getElementById(id)?.classList.remove('hidden');
  }

  hideModals() {
    document.querySelectorAll('.modal-overlay').forEach(m => m.classList.add('hidden'));
  }

  /* ─── Toasts & Connection ────────────────────────────────────────────── */
  toast(message, type = 'info') {
    const el = document.createElement('div');
    el.className = `toast ${type}`;
    el.textContent = message;
    this.toastContainer.appendChild(el);
    setTimeout(() => el.remove(), 3000);
  }

  showConnectionBanner(message) {
    this.connectionMessage.textContent = message;
    this.connectionBanner.classList.remove('hidden');
  }

  hideConnectionBanner() {
    this.connectionBanner.classList.add('hidden');
  }

  showFloatingEmoji(emoji) {
    const el = document.createElement('div');
    el.className = 'floating-emoji';
    el.textContent = emoji;
    el.style.left = `${40 + Math.random() * 20}%`;
    el.style.top = '60%';
    this.floatingEmoji.appendChild(el);
    setTimeout(() => el.remove(), 2000);
  }

  /* ─── Keyboard Navigation ────────────────────────────────────────────── */
  _handleBoardKeydown(e) {
    const nav = { ArrowUp: -3, ArrowDown: 3, ArrowLeft: -1, ArrowRight: 1 };
    if (nav[e.key] !== undefined) {
      e.preventDefault();
      this.focusedCell = Math.max(0, Math.min(8, this.focusedCell + nav[e.key]));
      this._focusCell(this.focusedCell);
    }
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      this.onCellClick?.(this.focusedCell);
    }
  }

  _focusCell(index) {
    this.board.querySelectorAll('.cell').forEach((c, i) => {
      c.setAttribute('tabindex', i === index ? '0' : '-1');
    });
    this.board.children[index]?.focus();
  }

  _bindRipple() {
    document.addEventListener('click', (e) => {
      const btn = e.target.closest('.ripple');
      if (!btn) return;
    });
  }
}

/* ═══════════════════════════════════════════════════════════════════════════
   App — Main orchestrator
   ═══════════════════════════════════════════════════════════════════════════ */
class App {
  constructor() {
    this.engine = new GameEngine();
    this.ai = new AIPlayer('O');
    this.sound = new SoundManager();
    this.settings = Storage.getSettings();
    this.scores = Storage.getScores();
    this.ui = new UIController(this.sound, this.settings);
    this.online = null;

    this.mode = null;       // 'robot' | 'local' | 'online'
    this.difficulty = 'medium';
    this.playerSymbol = 'X';
    this.isLocked = false;
    this.replayMoves = [];
    this.replayIndex = 0;
    this.sessionScores = { p1: 0, p2: 0, draws: 0 };
    this.avatar = this._randomAvatar();
    this.playerName = 'Player';

    this._init();
  }

  _randomAvatar() {
    return CONFIG.AVATARS[Math.floor(Math.random() * CONFIG.AVATARS.length)];
  }

  _init() {
    this.ui.applySettings(this.settings);
    this.ui.updateHomeStats(this.scores);
    this.ui.initBoard((i) => this.handleCellClick(i));
    this._bindEvents();
    this._handleUrlParams();
  }

  _bindEvents() {
    // Home actions
    document.querySelectorAll('[data-action]').forEach(btn => {
      btn.addEventListener('click', () => {
        const action = btn.dataset.action;
        if (action === 'robot') this.ui.showScreen('difficulty');
        else if (action === 'online') this.startOnlineCreate();
        else if (action === 'local') this.startLocal();
        else if (action === 'how-to-play') this.ui.showModal('modal-how-to-play');
        else if (action === 'settings') this.ui.showModal('modal-settings');
        else if (action === 'back-home') this.goHome();
        else if (action === 'close-modal') this.ui.hideModals();
      });
    });

    // Difficulty
    document.querySelectorAll('[data-difficulty]').forEach(btn => {
      btn.addEventListener('click', () => {
        this.difficulty = btn.dataset.difficulty;
        this.startRobot();
      });
    });

    // Game controls
    document.getElementById('btn-restart').addEventListener('click', () => this.restartGame());
    document.getElementById('btn-undo').addEventListener('click', () => this.undoMove());
    document.getElementById('btn-replay').addEventListener('click', () => this.startReplay());
    document.getElementById('btn-play-again').addEventListener('click', () => {
      this.ui.hideResult();
      this.restartGame();
    });
    document.getElementById('btn-back-home-popup').addEventListener('click', () => {
      this.ui.hideResult();
      this.goHome();
    });

    // Lobby
    document.getElementById('btn-copy-link').addEventListener('click', () => this.copyLink());
    document.getElementById('btn-share-link').addEventListener('click', () => this.shareLink());

    // Emoji
    document.querySelectorAll('.emoji-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        this.online?.sendEmoji(btn.dataset.emoji);
        this.ui.showFloatingEmoji(btn.dataset.emoji);
      });
    });

    // Settings
    document.getElementById('setting-sound').addEventListener('click', (e) => {
      this.settings.sound = !this.settings.sound;
      Storage.updateSettings({ sound: this.settings.sound });
      this.ui.applySettings(this.settings);
    });

    document.getElementById('setting-animations').addEventListener('click', () => {
      this.settings.animations = !this.settings.animations;
      Storage.updateSettings({ animations: this.settings.animations });
      this.ui.applySettings(this.settings);
    });

    document.querySelectorAll('.theme-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        this.settings.theme = btn.dataset.theme;
        Storage.updateSettings({ theme: this.settings.theme });
        this.ui.applySettings(this.settings);
      });
    });

    document.getElementById('btn-reset-stats').addEventListener('click', () => {
      Storage.resetScores();
      this.scores = Storage.getScores();
      this.ui.updateHomeStats(this.scores);
      this.ui.toast('Statistics reset!', 'success');
    });

    // Modal backdrop close
    document.querySelectorAll('.modal-overlay').forEach(modal => {
      modal.addEventListener('click', (e) => {
        if (e.target === modal) this.ui.hideModals();
      });
    });

    // Escape key closes modals
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') this.ui.hideModals();
    });
  }

  /* ─── URL Routing ────────────────────────────────────────────────────── */
  async _handleUrlParams() {
    const params = new URLSearchParams(window.location.search);
    const gameId = params.get('game');

    if (gameId) {
      await this.startOnlineJoin(gameId.toUpperCase());
    }

    // Attempt reconnect
    const data = Storage.load();
    if (data.roomId && data.rejoinToken && !gameId) {
      try {
        await this._initOnline();
        await this.online.reconnectToRoom(data.roomId, data.rejoinToken);
        this.mode = 'online';
        this.playerSymbol = this.online.symbol;
        this.ui.showScreen('game');
        this.ui.setGameModeLabel('Online Game');
        this.ui.showOnlineUI(true);
        this.ui.setupScoreboard('online', this.scores);
        this.ui.renderBoard(this.engine.getBoard());
      } catch {
        Storage.clearRejoin();
      }
    }
  }

  /* ─── Game Modes ─────────────────────────────────────────────────────── */
  startRobot() {
    this.mode = 'robot';
    this.playerSymbol = 'X';
    this.sessionScores = { p1: 0, p2: 0, draws: 0 };
    this.engine.reset();
    this.isLocked = false;
    this.ui.showScreen('game');
    this.ui.setGameModeLabel(`Robot — ${this.difficulty.charAt(0).toUpperCase() + this.difficulty.slice(1)}`);
    this.ui.showOnlineUI(false);
    this.ui.showUndo(false);
    this.ui.setupScoreboard('robot', this.scores);
    this.ui.setTurnIndicator('X', 'Your');
    this.ui.renderBoard(this.engine.getBoard());
    this.ui.updateMoveHistory([]);
    this.ui.hideResult();
    this._clearWinLine();
  }

  startLocal() {
    this.mode = 'local';
    this.playerSymbol = 'X';
    this.sessionScores = { p1: 0, p2: 0, draws: 0 };
    this.engine.reset();
    this.isLocked = false;
    this.ui.showScreen('game');
    this.ui.setGameModeLabel('Local Two Player');
    this.ui.showOnlineUI(false);
    this.ui.showUndo(true);
    this.ui.setupScoreboard('local', this.scores);
    this.ui.setTurnIndicator('X', 'Player');
    this.ui.renderBoard(this.engine.getBoard());
    this.ui.updateMoveHistory([]);
    this.ui.hideResult();
    this._clearWinLine();
  }

  async _initOnline() {
    if (this.online?.connected) return;

    this.online = new OnlineClient({
      onConnect: () => this.ui.hideConnectionBanner(),
      onDisconnect: () => this.ui.showConnectionBanner('Connection lost. Reconnecting...'),
      onConnectError: () => this.ui.toast('Unable to connect to server.', 'error'),
      onGameStart: (data) => this._onOnlineGameStart(data),
      onStateUpdate: (data) => this._onOnlineStateUpdate(data),
      onGameRestarted: (data) => this._onOnlineRestart(data),
      onOpponentJoined: () => {
        this.ui.hideWaiting();
        this.ui.toast('Opponent joined!', 'success');
      },
      onOpponentDisconnected: (data) => {
        this.ui.toast(data.message, 'error');
        this.ui.setOnlineAvatars(null, { avatar: document.getElementById('avatar-o').textContent, connected: false });
      },
      onOpponentReconnected: () => {
        this.ui.toast('Opponent reconnected!', 'success');
      },
      onOpponentLeft: (data) => {
        this.ui.toast(data.message, 'error');
        this.isLocked = true;
      },
      onEmojiReaction: (data) => this.ui.showFloatingEmoji(data.emoji)
    });

    await this.online.connect();
  }

  async startOnlineCreate() {
    try {
      await this._initOnline();
      const res = await this.online.createRoom(this.playerName, this.avatar);
      this.mode = 'online';
      this.playerSymbol = 'X';
      this.engine.loadState(res.state);
      this.ui.showScreen('lobby');
      this.ui.setupLobby(res.roomId);
      history.replaceState(null, '', `?game=${res.roomId}`);
    } catch (err) {
      this.ui.toast(err.message || 'Failed to create game.', 'error');
    }
  }

  async startOnlineJoin(roomId) {
    try {
      await this._initOnline();
      this.ui.showScreen('lobby');
      this.ui.showLobbyJoining();

      const data = Storage.load();
      const res = await this.online.joinRoom(roomId, this.playerName, this._randomAvatar(), data.rejoinToken);

      this.mode = 'online';
      this.playerSymbol = res.state.yourSymbol;
      this.engine.loadState(res.state);

      if (res.state.started) {
        this._enterOnlineGame(res.state);
      } else {
        this.ui.setupLobby(roomId);
      }
    } catch (err) {
      this.ui.toast(err.message, 'error');
      this.ui.showScreen('home');
      history.replaceState(null, '', window.location.pathname);
    }
  }

  _onOnlineGameStart(data) {
    const state = this.playerSymbol === 'X' ? data.stateX : data.stateO;
    this.engine.loadState(state);
    this._enterOnlineGame(state);
  }

  _enterOnlineGame(state) {
    this.ui.showScreen('game');
    this.ui.setGameModeLabel('Online Game');
    this.ui.showOnlineUI(true);
    this.ui.setupScoreboard('online', this.scores);
    this.ui.setOnlineAvatars(state.playerX, state.playerO);
    this.ui.setTurnIndicator(state.currentTurn, state.currentTurn === this.playerSymbol ? 'Your' : 'Opponent');
    this.ui.renderBoard(state.board, { disabled: state.currentTurn !== this.playerSymbol || state.gameOver });
    this.ui.updateMoveHistory(state.moveHistory);
    this.ui.showUndo(false);
    this.ui.hideResult();
    this.isLocked = state.gameOver || state.currentTurn !== this.playerSymbol;
  }

  _onOnlineStateUpdate(data) {
    this.engine.loadState({
      board: data.board,
      currentTurn: data.currentTurn,
      winner: data.winner,
      winningLine: data.winningLine,
      gameOver: data.gameOver,
      moveHistory: data.moveHistory
    });

    const myTurn = data.currentTurn === this.playerSymbol;
    this.isLocked = data.gameOver || !myTurn;
    this.ui.renderBoard(data.board, {
      disabled: this.isLocked,
      winningLine: data.winningLine
    });
    this.ui.setTurnIndicator(data.currentTurn, myTurn ? 'Your' : 'Opponent');
    this.ui.updateMoveHistory(data.moveHistory);
    this.sound.click();

    if (data.gameOver) this._handleGameEnd();
  }

  _onOnlineRestart(data) {
    const state = this.playerSymbol === 'X' ? data.stateX : data.stateO;
    this.engine.loadState(state);
    this.isLocked = state.currentTurn !== this.playerSymbol;
    this.ui.renderBoard(state.board, { disabled: this.isLocked });
    this.ui.setTurnIndicator(state.currentTurn, state.currentTurn === this.playerSymbol ? 'Your' : 'Opponent');
    this.ui.updateMoveHistory([]);
    this.ui.hideResult();
    this._clearWinLine();
  }

  /* ─── Cell Click Handler ─────────────────────────────────────────────── */
  async handleCellClick(index) {
    if (this.isLocked) return;

    if (this.mode === 'online') {
      try {
        this.isLocked = true;
        await this.online.sendMove(index);
      } catch (err) {
        this.isLocked = false;
        this.ui.toast(err.message, 'error');
      }
      return;
    }

    const symbol = this.engine.currentTurn;
    const result = this.engine.makeMove(index, symbol);
    if (!result.success) return;

    this.sound.click();
    this.ui.renderBoard(this.engine.getBoard());
    this.ui.updateMoveHistory(this.engine.moveHistory);
    this.ui.setTurnIndicator(this.engine.currentTurn, this.mode === 'robot' ? (this.engine.currentTurn === 'X' ? 'Your' : 'Robot') : 'Player');

    if (this.engine.gameOver) {
      this._handleGameEnd();
      return;
    }

    // Robot turn
    if (this.mode === 'robot' && this.engine.currentTurn === 'O') {
      this.isLocked = true;
      this.ui.renderBoard(this.engine.getBoard(), { disabled: true });
      const delay = CONFIG.AI_DELAY_MIN + Math.random() * (CONFIG.AI_DELAY_MAX - CONFIG.AI_DELAY_MIN);
      setTimeout(() => this._robotMove(), delay);
    }
  }

  _robotMove() {
    const move = this.ai.getMove(this.engine.getBoard(), this.difficulty);
    this.engine.makeMove(move, 'O');
    this.sound.click();
    this.ui.renderBoard(this.engine.getBoard());
    this.ui.updateMoveHistory(this.engine.moveHistory);
    this.ui.setTurnIndicator('X', 'Your');
    this.isLocked = false;

    if (this.engine.gameOver) this._handleGameEnd();
    else this.ui.renderBoard(this.engine.getBoard(), { disabled: false });
  }

  /* ─── Game End ───────────────────────────────────────────────────────── */
  _handleGameEnd() {
    this.isLocked = true;
    const { winner, winningLine, board } = this.engine;
    this.ui.renderBoard(board, { disabled: true, winningLine });

    if (winner) {
      if (this.mode === 'local') {
        this.sound.win();
        this.ui.showResult({
          title: `Player ${winner} Wins!`,
          subtitle: 'Great game!',
          icon: winner === 'X' ? '❌' : '⭕',
          isWin: true
        });
        this._updateGlobalScore('win');
      } else {
        const isPlayerWin = this._isPlayerWin(winner);
        if (isPlayerWin) {
          this.sound.win();
          this.ui.showResult({ title: 'You Win!', icon: '🏆', isWin: true });
          this._updateGlobalScore('win');
        } else {
          this.sound.lose();
          this.ui.showResult({ title: 'You Lose!', icon: '😔', isWin: false });
          this._updateGlobalScore('lose');
        }
      }
    } else {
      this.sound.draw();
      this.ui.showResult({ title: 'Draw!', subtitle: 'Well played!', icon: '🤝', isWin: false });
      this._updateGlobalScore('draw');
    }

    this.replayMoves = [...this.engine.moveHistory];
  }

  _isPlayerWin(winner) {
    if (this.mode === 'local') return false;
    if (this.mode === 'robot') return winner === 'X';
    return winner === this.playerSymbol;
  }

  _updateGlobalScore(result) {
    Storage.updateScores(s => {
      if (result === 'draw') {
        s.draws++;
        this.sessionScores.draws++;
      } else if (this.mode === 'robot') {
        if (result === 'win') { s.player++; this.sessionScores.p1++; }
        else { s.robot++; this.sessionScores.p2++; }
      } else if (this.mode === 'online') {
        if (result === 'win') { s.player++; this.sessionScores.p1++; }
        else { s.friend++; this.sessionScores.p2++; }
      } else {
        if (result === 'win') this.sessionScores.p1++;
        else this.sessionScores.p2++;
      }
    });
    this.scores = Storage.getScores();
    this.ui.updateHomeStats(this.scores);
    this.ui.setupScoreboard(this.mode, this.scores);
  }

  /* ─── Controls ───────────────────────────────────────────────────────── */
  async restartGame() {
    if (this.mode === 'online') {
      try {
        await this.online.restartGame();
      } catch (err) {
        this.ui.toast(err.message, 'error');
      }
      return;
    }

    this.engine.reset();
    this.isLocked = false;
    this.ui.renderBoard(this.engine.getBoard());
    this.ui.updateMoveHistory([]);
    this.ui.setTurnIndicator('X', this.mode === 'robot' ? 'Your' : 'Player');
    this.ui.hideResult();
    this._clearWinLine();
  }

  undoMove() {
    if (this.mode !== 'local' || this.engine.gameOver) return;
    // Undo two moves in robot mode isn't applicable; local undo one move at a time
    if (this.engine.undo()) {
      this.ui.renderBoard(this.engine.getBoard());
      this.ui.updateMoveHistory(this.engine.moveHistory);
      this.ui.setTurnIndicator(this.engine.currentTurn, 'Player');
    }
  }

  startReplay() {
    if (this.replayMoves.length === 0) {
      this.ui.toast('No moves to replay.', 'error');
      return;
    }

    this.engine.reset();
    this.isLocked = true;
    this.replayIndex = 0;
    this.ui.renderBoard(this.engine.getBoard());
    this.ui.hideResult();
    this._clearWinLine();
    this._playNextReplayMove();
  }

  _playNextReplayMove() {
    if (this.replayIndex >= this.replayMoves.length) {
      this.isLocked = false;
      if (this.engine.winningLine) {
        this.ui.renderBoard(this.engine.getBoard(), { winningLine: this.engine.winningLine });
      }
      return;
    }

    const move = this.replayMoves[this.replayIndex];
    this.engine.makeMove(move.index, move.symbol);
    this.ui.renderBoard(this.engine.getBoard());
    this.ui.updateMoveHistory(this.engine.moveHistory.slice(0, this.replayIndex + 1));
    this.replayIndex++;
    setTimeout(() => this._playNextReplayMove(), 600);
  }

  _clearWinLine() {
    document.getElementById('win-line').classList.remove('visible');
  }

  /* ─── Lobby Helpers ──────────────────────────────────────────────────── */
  async copyLink() {
    const link = document.getElementById('game-link').value;
    try {
      await navigator.clipboard.writeText(link);
      this.ui.toast('Link copied to clipboard!', 'success');
    } catch {
      document.getElementById('game-link').select();
      document.execCommand('copy');
      this.ui.toast('Link copied!', 'success');
    }
  }

  async shareLink() {
    const link = document.getElementById('game-link').value;
    if (navigator.share) {
      try {
        await navigator.share({ title: 'Tic Tac Toe', text: 'Join my Tic Tac Toe game!', url: link });
      } catch { /* user cancelled */ }
    } else {
      this.copyLink();
    }
  }

  /* ─── Navigation ─────────────────────────────────────────────────────── */
  goHome() {
    if (this.mode === 'online') {
      this.online?.leaveGame();
      this.online?.disconnect();
      this.online = null;
    }
    this.mode = null;
    this.engine.reset();
    this.isLocked = false;
    this.ui.hideResult();
    this.ui.hideModals();
    this.ui.hideConnectionBanner();
    this.ui.showScreen('home');
    history.replaceState(null, '', window.location.pathname);
  }
}

/* ─── Bootstrap ──────────────────────────────────────────────────────────── */
document.addEventListener('DOMContentLoaded', () => {
  window.app = new App();
});
