# Tic Tac Toe — Play with Friends Anywhere

A production-ready, single-page Tic Tac Toe web game with Robot AI, local two-player mode, and real-time online multiplayer.

![Tech Stack](https://img.shields.io/badge/HTML5-E34F26?style=flat&logo=html5&logoColor=white)
![CSS3](https://img.shields.io/badge/CSS3-1572B6?style=flat&logo=css3&logoColor=white)
![JavaScript](https://img.shields.io/badge/JavaScript-F7DF1E?style=flat&logo=javascript&logoColor=black)
![Node.js](https://img.shields.io/badge/Node.js-339933?style=flat&logo=nodedotjs&logoColor=white)
![Socket.IO](https://img.shields.io/badge/Socket.IO-010101?style=flat&logo=socketdotio&logoColor=white)

## Features

- **Robot Mode** — Four difficulty levels (Easy, Medium, Hard, Impossible). Impossible uses the Minimax algorithm with alpha-beta pruning.
- **Local Two Player** — Play on the same device with undo support.
- **Online Multiplayer** — Share a link, no login required. Real-time sync via WebSocket (Socket.IO).
- **Modern UI** — Glassmorphism design, dark/light themes, smooth animations, confetti on win.
- **Sound Effects** — Synthesized click, win, lose, and draw sounds (Web Audio API).
- **Statistics** — Persistent scores stored in LocalStorage.
- **Accessibility** — Keyboard navigation, ARIA labels, focus management.
- **Extra** — QR code for joining, Share API, emoji reactions, move history, game replay.

## Quick Start

### Prerequisites

- [Node.js](https://nodejs.org/) 18 or higher

### Installation

```bash
npm install
```

### Run

```bash
npm start
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

## How Multiplayer Works

1. **Player X** clicks **Play with Friend (Online)**.
2. The server generates a unique 6-character Game ID (e.g. `AB12CD`).
3. A shareable link is created: `https://yourdomain.com/?game=AB12CD`
4. Player X shares the link (copy, share button, or QR code).
5. **Player O** opens the link and automatically joins the game.
6. Moves are synchronized in real-time via Socket.IO.
7. The server validates every move to prevent cheating.
8. If a player disconnects, they have 60 seconds to reconnect.
9. Either player can request a rematch after the game ends.

### Socket Events

| Event | Direction | Description |
|-------|-----------|-------------|
| `createRoom` | Client → Server | Create a new game room |
| `joinRoom` | Client → Server | Join an existing room |
| `playerMove` | Client → Server | Submit a move (server validates) |
| `restartGame` | Client → Server | Reset board for rematch |
| `leaveGame` | Client → Server | Leave the current game |
| `stateUpdate` | Server → Client | Broadcast board state after a move |
| `gameStart` | Server → Client | Both players connected, game begins |
| `opponentLeft` | Server → Client | Opponent permanently left |
| `opponentDisconnected` | Server → Client | Opponent lost connection (reconnect window) |
| `emojiReaction` | Bidirectional | Send/receive emoji reactions |

## Folder Structure

```
project/
├── index.html          # SPA markup (all screens and modals)
├── style.css           # Glassmorphism UI, themes, animations
├── script.js           # Game logic, AI, UI, Socket.IO client
├── server/
│   └── server.js       # Express + Socket.IO backend
├── package.json        # Dependencies and scripts
├── README.md           # Project overview and quick start
├── EasyDeploy.md       # Short deployment guide
├── server.md           # Full deployment guide (all platforms)
├── render.yaml         # Render deployment config
├── vercel.json         # Vercel frontend config
├── netlify.toml        # Netlify frontend config
└── .gitignore
```

## Architecture

```
┌─────────────┐     WebSocket      ┌─────────────┐
│   Browser   │ ◄──────────────►  │   Server    │
│  (script.js)│                   │ (server.js) │
├─────────────┤                   ├─────────────┤
│ GameEngine  │  Pure logic       │ Room Manager│
│ AIPlayer    │  Minimax AI       │ Validation  │
│ UIController│  DOM rendering    │ Broadcast   │
│ OnlineClient│  Socket wrapper   │ Reconnect   │
│ Storage     │  LocalStorage     │             │
└─────────────┘                   └─────────────┘
```

## Deployment

- **[EasyDeploy.md](EasyDeploy.md)** — short guide (Render or VPS + Apache)
- **[server.md](server.md)** — full guide (all platforms, troubleshooting, SSL, Nginx, split deploy)

**Quick summary:** online multiplayer needs Node.js running. Easiest: deploy to **Render** or **Railway**. On your own server: `pm2 start server/server.js` behind Apache/Nginx.

## Settings

All settings persist in LocalStorage:

| Setting | Default | Description |
|---------|---------|-------------|
| Sound | On | Toggle sound effects |
| Animations | On | Toggle UI animations |
| Theme | Dark | Dark or Light mode |

## Keyboard Controls

- **Tab / Arrow keys** — Navigate between board cells
- **Enter / Space** — Place your mark
- **Escape** — Close modals

## Error Handling

| Scenario | Message |
|----------|---------|
| Room not found | "Game does not exist." |
| Room full | "Room is already full." |
| Connection lost | Reconnect banner displayed |
| Opponent leaves | "Opponent Left" toast |

## License

MIT
