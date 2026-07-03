/**
 * Tic Tac Toe Server
 * Express + Socket.IO backend with server-authoritative game logic
 */

const express = require('express');
const http = require('http');
const path = require('path');
const { Server } = require('socket.io');

const PORT = process.env.PORT || 3000;
const RECONNECT_WINDOW_MS = 60000;

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST']
  }
});

// Serve static frontend files from project root
app.use(express.static(path.join(__dirname, '..')));

app.get('/health', (_req, res) => {
  res.json({ status: 'ok', timestamp: Date.now() });
});

// ─── Game Logic (pure, server-side) ─────────────────────────────────────────

const WIN_LINES = [
  [0, 1, 2], [3, 4, 5], [6, 7, 8],
  [0, 3, 6], [1, 4, 7], [2, 5, 8],
  [0, 4, 8], [2, 4, 6]
];

function createEmptyBoard() {
  return Array(9).fill(null);
}

function checkWinner(board) {
  for (const [a, b, c] of WIN_LINES) {
    if (board[a] && board[a] === board[b] && board[a] === board[c]) {
      return { winner: board[a], line: [a, b, c] };
    }
  }
  return null;
}

function isDraw(board) {
  return board.every(cell => cell !== null) && !checkWinner(board);
}

function generateRoomId() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let id = '';
  for (let i = 0; i < 6; i++) {
    id += chars[Math.floor(Math.random() * chars.length)];
  }
  return id;
}

// ─── Room Storage ───────────────────────────────────────────────────────────

/** @type {Map<string, Room>} */
const rooms = new Map();

/**
 * @typedef {Object} Player
 * @property {string} socketId
 * @property {string} symbol - 'X' or 'O'
 * @property {string} name
 * @property {string} avatar
 * @property {boolean} connected
 * @property {number} disconnectedAt
 */

/**
 * @typedef {Object} Room
 * @property {string} id
 * @property {string[]} board
 * @property {string|null} currentTurn
 * @property {string|null} winner
 * @property {number[]|null} winningLine
 * @property {boolean} gameOver
 * @property {boolean} started
 * @property {Player|null} playerX
 * @property {Player|null} playerO
 * @property {{ index: number, symbol: string }[]} moveHistory
 * @property {number} createdAt
 */

function createRoom(hostSocketId, name, avatar) {
  let roomId;
  do {
    roomId = generateRoomId();
  } while (rooms.has(roomId));

  const room = {
    id: roomId,
    board: createEmptyBoard(),
    currentTurn: 'X',
    winner: null,
    winningLine: null,
    gameOver: false,
    started: false,
    playerX: {
      socketId: hostSocketId,
      symbol: 'X',
      name: name || 'Player X',
      avatar: avatar || '🎮',
      connected: true,
      disconnectedAt: 0
    },
    playerO: null,
    moveHistory: [],
    createdAt: Date.now()
  };

  rooms.set(roomId, room);
  return room;
}

function getRoomState(room, forSymbol) {
  return {
    roomId: room.id,
    board: [...room.board],
    currentTurn: room.currentTurn,
    winner: room.winner,
    winningLine: room.winningLine,
    gameOver: room.gameOver,
    started: room.started,
    yourSymbol: forSymbol,
    moveHistory: [...room.moveHistory],
    playerX: room.playerX ? {
      name: room.playerX.name,
      avatar: room.playerX.avatar,
      connected: room.playerX.connected
    } : null,
    playerO: room.playerO ? {
      name: room.playerO.name,
      avatar: room.playerO.avatar,
      connected: room.playerO.connected
    } : null
  };
}

function findRoomBySocket(socketId) {
  for (const room of rooms.values()) {
    if (room.playerX?.socketId === socketId || room.playerO?.socketId === socketId) {
      return room;
    }
  }
  return null;
}

function getPlayerSymbol(room, socketId) {
  if (room.playerX?.socketId === socketId) return 'X';
  if (room.playerO?.socketId === socketId) return 'O';
  return null;
}

function validateMove(room, symbol, index) {
  if (!room.started) return 'Game has not started yet.';
  if (room.gameOver) return 'Game is already over.';
  if (room.currentTurn !== symbol) return 'Not your turn.';
  if (index < 0 || index > 8 || !Number.isInteger(index)) return 'Invalid cell.';
  if (room.board[index] !== null) return 'Cell is already taken.';
  return null;
}

function applyMove(room, symbol, index) {
  room.board[index] = symbol;
  room.moveHistory.push({ index, symbol });

  const result = checkWinner(room.board);
  if (result) {
    room.winner = result.winner;
    room.winningLine = result.line;
    room.gameOver = true;
  } else if (isDraw(room.board)) {
    room.gameOver = true;
  } else {
    room.currentTurn = symbol === 'X' ? 'O' : 'X';
  }
}

function resetRoomGame(room) {
  room.board = createEmptyBoard();
  room.currentTurn = 'X';
  room.winner = null;
  room.winningLine = null;
  room.gameOver = false;
  room.moveHistory = [];
}

function cleanupStaleRooms() {
  const now = Date.now();
  const STALE_MS = 30 * 60 * 1000;
  for (const [id, room] of rooms.entries()) {
    const xGone = !room.playerX?.connected;
    const oGone = !room.playerO || !room.playerO.connected;
    const stale = now - room.createdAt > STALE_MS;
    if ((xGone && oGone) || stale) {
      rooms.delete(id);
    }
  }
}

setInterval(cleanupStaleRooms, 5 * 60 * 1000);

// ─── Socket.IO Events ───────────────────────────────────────────────────────

io.on('connection', (socket) => {
  console.log(`Client connected: ${socket.id}`);

  socket.on('createRoom', ({ name, avatar }, callback) => {
    try {
      const room = createRoom(socket.id, name, avatar);
      socket.join(room.id);
      callback({ success: true, roomId: room.id, state: getRoomState(room, 'X') });
    } catch (err) {
      callback({ success: false, error: 'Failed to create room.' });
    }
  });

  socket.on('joinRoom', ({ roomId, name, avatar, rejoinToken }, callback) => {
    const room = rooms.get(roomId?.toUpperCase());

    if (!room) {
      callback({ success: false, error: 'Game does not exist.' });
      return;
    }

    // Reconnect path: same socket or matching rejoin token
    const existingSymbol = getPlayerSymbol(room, rejoinToken || socket.id);
    if (existingSymbol) {
      const player = existingSymbol === 'X' ? room.playerX : room.playerO;
      player.socketId = socket.id;
      player.connected = true;
      player.disconnectedAt = 0;
      socket.join(room.id);
      callback({ success: true, reconnected: true, state: getRoomState(room, existingSymbol) });
      socket.to(room.id).emit('opponentReconnected', { symbol: existingSymbol });
      return;
    }

    if (room.playerO) {
      callback({ success: false, error: 'Room is already full.' });
      return;
    }

    room.playerO = {
      socketId: socket.id,
      symbol: 'O',
      name: name || 'Player O',
      avatar: avatar || '🎯',
      connected: true,
      disconnectedAt: 0
    };
    room.started = true;
    socket.join(room.id);

    callback({ success: true, state: getRoomState(room, 'O') });

    io.to(room.id).emit('gameStart', {
      stateX: getRoomState(room, 'X'),
      stateO: getRoomState(room, 'O')
    });
  });

  socket.on('playerMove', ({ roomId, index }, callback) => {
    const room = rooms.get(roomId?.toUpperCase());
    if (!room) {
      callback?.({ success: false, error: 'Game does not exist.' });
      return;
    }

    const symbol = getPlayerSymbol(room, socket.id);
    if (!symbol) {
      callback?.({ success: false, error: 'You are not in this game.' });
      return;
    }

    const error = validateMove(room, symbol, index);
    if (error) {
      callback?.({ success: false, error });
      return;
    }

    applyMove(room, symbol, index);

    const payload = {
      board: [...room.board],
      currentTurn: room.currentTurn,
      winner: room.winner,
      winningLine: room.winningLine,
      gameOver: room.gameOver,
      moveHistory: [...room.moveHistory],
      lastMove: { index, symbol }
    };

    io.to(room.id).emit('stateUpdate', payload);
    callback?.({ success: true });
  });

  socket.on('restartGame', ({ roomId }, callback) => {
    const room = rooms.get(roomId?.toUpperCase());
    if (!room) {
      callback?.({ success: false, error: 'Game does not exist.' });
      return;
    }

    if (!getPlayerSymbol(room, socket.id)) {
      callback?.({ success: false, error: 'You are not in this game.' });
      return;
    }

    resetRoomGame(room);
    io.to(room.id).emit('gameRestarted', {
      stateX: getRoomState(room, 'X'),
      stateO: getRoomState(room, 'O')
    });
    callback?.({ success: true });
  });

  socket.on('leaveGame', ({ roomId }) => {
    handlePlayerLeave(socket, roomId);
  });

  socket.on('emojiReaction', ({ roomId, emoji }) => {
    const room = rooms.get(roomId?.toUpperCase());
    if (!room) return;
    const symbol = getPlayerSymbol(room, socket.id);
    if (!symbol) return;
    socket.to(room.id).emit('emojiReaction', { emoji, symbol });
  });

  socket.on('reconnectToRoom', ({ roomId, rejoinToken }, callback) => {
    const room = rooms.get(roomId?.toUpperCase());
    if (!room) {
      callback?.({ success: false, error: 'Game does not exist.' });
      return;
    }

    let symbol = null;
    if (room.playerX?.socketId === rejoinToken) symbol = 'X';
    else if (room.playerO?.socketId === rejoinToken) symbol = 'O';

    if (!symbol) {
      callback?.({ success: false, error: 'Cannot reconnect to this game.' });
      return;
    }

    const player = symbol === 'X' ? room.playerX : room.playerO;
    const elapsed = Date.now() - (player.disconnectedAt || 0);
    if (player.disconnectedAt && elapsed > RECONNECT_WINDOW_MS) {
      callback?.({ success: false, error: 'Reconnect window expired.' });
      return;
    }

    player.socketId = socket.id;
    player.connected = true;
    player.disconnectedAt = 0;
    socket.join(room.id);

    callback?.({ success: true, rejoinToken: socket.id, state: getRoomState(room, symbol) });
    socket.to(room.id).emit('opponentReconnected', { symbol });
  });

  socket.on('disconnect', () => {
    const room = findRoomBySocket(socket.id);
    if (!room) return;

    const symbol = getPlayerSymbol(room, socket.id);
    if (!symbol) return;

    const player = symbol === 'X' ? room.playerX : room.playerO;
    if (player) {
      player.connected = false;
      player.disconnectedAt = Date.now();
    }

    socket.to(room.id).emit('opponentDisconnected', {
      symbol,
      message: 'Opponent disconnected. Waiting for reconnect...'
    });

    // Notify after reconnect window if still disconnected
    setTimeout(() => {
      const currentRoom = rooms.get(room.id);
      if (!currentRoom) return;
      const p = symbol === 'X' ? currentRoom.playerX : currentRoom.playerO;
      if (p && !p.connected) {
        io.to(room.id).emit('opponentLeft', { symbol, message: 'Opponent Left' });
      }
    }, RECONNECT_WINDOW_MS);
  });
});

function handlePlayerLeave(socket, roomId) {
  const room = rooms.get(roomId?.toUpperCase());
  if (!room) return;

  const symbol = getPlayerSymbol(room, socket.id);
  if (!symbol) return;

  if (symbol === 'X') {
    room.playerX = null;
  } else {
    room.playerO = null;
  }

  socket.leave(room.id);
  socket.to(room.id).emit('opponentLeft', { symbol, message: 'Opponent Left' });

  if (!room.playerX && !room.playerO) {
    rooms.delete(room.id);
  }
}

server.listen(PORT, () => {
  console.log(`Tic Tac Toe server running on http://localhost:${PORT}`);
});
