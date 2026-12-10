import express from 'express';
import { createServer } from 'http';
import { Server } from 'socket.io';
import cors from 'cors';
import { v4 as uuidv4 } from 'uuid';
import {
  GameState, GameConfig, Player, TeamMode,
  createInitialState, dealCards, placeBid, playCard,
  isValidBid, isValidPlay, startNextRound, BidValue,
  assignTeams, getTeamCount,
} from '@spades/shared';
import { getComputerBid, getComputerPlay } from './computer';
import { notify, isOnlyIgnoredPlayers } from './notify';

const app = express();
app.use(cors());
app.use(express.json());

const httpServer = createServer(app);
const io = new Server(httpServer, {
  cors: { origin: '*', methods: ['GET', 'POST'] },
  // Detect dead connections (locked phones, lost signal) in ~18s instead of ~45s
  pingInterval: 10000,
  pingTimeout: 8000,
});

const rooms = new Map<string, GameState>();
const MAX_CPUS = 9;
const socketToRoom = new Map<string, string>();
const socketToPlayer = new Map<string, string>();

// Track which players are computers (by playerId)
const computerPlayers = new Set<string>();

// Track which rooms have already sent a notification (so each fires once per game)
const notifiedStart = new Set<string>();
const notifiedFinish = new Set<string>();

function getPublicState(state: GameState, playerId: string) {
  const { hands, ...rest } = state;
  return { ...rest, myHand: hands[playerId] || [], myPlayerId: playerId };
}

// ── Owner notifications (Telegram) ────────────────────────────────────────────
// Called on every broadcast, so it catches state changes from humans AND the CPU
// (the CPU can play the final card of a game inside scheduleComputerAction).

function playerLabel(p: Player): string {
  return p.name; // CPUs are named "CPU" or "CPU 1", "CPU 2", ...
}

function checkNotifications(roomId: string, state: GameState) {
  const humanNames = state.players.filter(p => !computerPlayers.has(p.id)).map(p => p.name);
  if (isOnlyIgnoredPlayers(humanNames)) return; // e.g. only you testing

  const time = new Date().toLocaleString('en-US', { timeZone: 'America/New_York' });

  // Game started: first bidding phase of round 1
  if (state.phase === 'bidding' && state.round === 1 && !notifiedStart.has(roomId)) {
    notifiedStart.add(roomId);
    const names = state.players.map(playerLabel).join(', ');
    void notify(
      `♠ Spades game started\n` +
      `Room: ${roomId}\n` +
      `Mode: ${state.config.teamMode}\n` +
      `Players (${state.players.length}): ${names}\n` +
      `${time}`
    );
  }

  // Game finished
  if (state.phase === 'finished' && !notifiedFinish.has(roomId)) {
    notifiedFinish.add(roomId);

    // Label each team by its players' names (works for team and individual modes)
    const teamNames = (teamIndex: number) =>
      state.players.filter(p => p.teamIndex === teamIndex).map(playerLabel).join(' & ') || `Team ${teamIndex + 1}`;

    const scores = state.teamScores
      .map((t, i) => `${teamNames(i)}: ${t.score}`)
      .join('\n');

    const winnerLine = state.winner !== null && state.winner !== undefined
      ? `Winner: ${teamNames(state.winner)}`
      : 'Result: tie';

    void notify(
      `🏆 Spades game over\n` +
      `Room: ${roomId}\n` +
      `${winnerLine}\n\n` +
      `${scores}\n\n` +
      `${time}`
    );
  }
}

function broadcastState(roomId: string) {
  const state = rooms.get(roomId);
  if (!state) return;
  checkNotifications(roomId, state);
  io.in(roomId).fetchSockets().then(sockets => {
    for (const s of sockets) {
      const pid = socketToPlayer.get(s.id);
      if (pid) s.emit('game_state', getPublicState(state, pid));
    }
  });
}

// ── Waiting room seats ────────────────────────────────────────────────────────
// Before a game starts, a player who leaves gives their seat back. "Leave room"
// frees it at once; a dropped connection frees it after a grace period, so a
// quick refresh or a phone locking for a moment doesn't lose the seat.

const WAITING_GRACE_MS = 20_000;
const pendingRemoval = new Map<string, ReturnType<typeof setTimeout>>(); // playerId -> timer

function cancelPendingRemoval(playerId: string) {
  const t = pendingRemoval.get(playerId);
  if (t) { clearTimeout(t); pendingRemoval.delete(playerId); }
}

// Re-number seats and teams after someone joins or leaves the waiting room,
// using the same team split the game uses when it starts
function reseat(state: GameState): GameState {
  const seated = state.players.map((p, i) => ({ ...p, seatIndex: i }));
  return {
    ...state,
    players: assignTeams(seated, state.config.teamMode, state.config.playerCount, state.config.numTeams),
  };
}

function removeFromWaitingRoom(roomId: string, playerId: string) {
  cancelPendingRemoval(playerId);
  const state = rooms.get(roomId);
  if (!state || state.phase !== 'waiting') return;
  if (!state.players.some(p => p.id === playerId)) return;

  const remaining = state.players.filter(p => p.id !== playerId);
  // No people left (only CPUs, or nobody): close the room
  if (!remaining.some(p => !computerPlayers.has(p.id))) {
    for (const p of remaining) computerPlayers.delete(p.id);
    rooms.delete(roomId);
    return;
  }
  rooms.set(roomId, reseat({ ...state, players: remaining }));
  broadcastState(roomId);
}

function generateRoomCode(): string {
  return Math.random().toString(36).substring(2, 7).toUpperCase();
}

// ── Computer player action loop ───────────────────────────────────────────────
// After every state change, check if the current turn belongs to a computer.
// Add a short delay so the human can see what's happening.

function scheduleComputerAction(roomId: string, delayMs = 900) {
  setTimeout(() => {
    const state = rooms.get(roomId);
    if (!state) return;

    const currentPlayer = state.players[state.currentPlayerIndex];
    if (!currentPlayer || !computerPlayers.has(currentPlayer.id)) return;

    let newState: GameState | null = null;

    if (state.phase === 'bidding') {
      const bid = getComputerBid(state, currentPlayer.id);
      if (isValidBid(state, currentPlayer.id, bid)) {
        newState = placeBid(state, currentPlayer.id, bid);
      }
    } else if (state.phase === 'playing') {
      const cardId = getComputerPlay(state, currentPlayer.id);
      if (cardId && isValidPlay(state, currentPlayer.id, cardId)) {
        newState = playCard(state, currentPlayer.id, cardId);
      }
    }

    if (newState) {
      rooms.set(roomId, newState);
      broadcastState(roomId);
      // If trick just completed (currentTrick reset to []), wait 3.5s for client freeze to show
      // Otherwise chain quickly if next player is also computer
      const trickJustDone = state.phase === 'playing' &&
        state.currentTrick.length === state.players.length - 1 &&
        newState.currentTrick.length === 0;
      scheduleComputerAction(roomId, trickJustDone ? 3500 : 900);
    }
  }, delayMs);
}

io.on('connection', (socket) => {
  console.log(`Connected: ${socket.id}`);

  socket.on('create_room', (playerName: string, configPartial: Partial<GameConfig> & { vsComputer?: boolean }) => {
    const roomId = generateRoomCode();
    const playerId = uuidv4();
    const vsComputer = configPartial.vsComputer ?? false;

    // vs Computer: you plus 1–9 CPUs, always individual
    const playerCount = vsComputer
      ? Math.min(MAX_CPUS + 1, Math.max(2, Math.floor(Number(configPartial.playerCount) || 2)))
      : (configPartial.playerCount || 4);
    const teamMode: TeamMode = vsComputer ? 'individual' : (configPartial.teamMode || (playerCount % 2 === 1 ? 'individual' : 'two_teams'));

    const config: GameConfig = {
      ...(vsComputer ? {} : configPartial),
      playerCount,
      teamMode,
      numTeams: vsComputer ? undefined : configPartial.numTeams,
    };

    const state = createInitialState(roomId, config, playerCount);
    const humanPlayer: Player = { id: playerId, name: playerName, teamIndex: 0, seatIndex: 0, connected: true };
    state.players.push(humanPlayer);

    // Add the computer players: "CPU" for a 1-on-1, otherwise "CPU 1", "CPU 2", ...
    if (vsComputer) {
      const cpus = playerCount - 1;
      for (let i = 1; i <= cpus; i++) {
        const computerId = uuidv4();
        const name = cpus === 1 ? 'CPU' : `CPU ${i}`;
        state.players.push({ id: computerId, name, teamIndex: i, seatIndex: i, connected: true });
        computerPlayers.add(computerId);
      }
    }

    rooms.set(roomId, state);
    socketToRoom.set(socket.id, roomId);
    socketToPlayer.set(socket.id, playerId);

    socket.join(roomId);
    socket.emit('joined_room', roomId, playerId);
    broadcastState(roomId);
  });

  socket.on('join_room', (roomId: string, playerName: string) => {
    const state = rooms.get(roomId);
    if (!state) { socket.emit('error', 'Room not found'); return; }
    if (state.phase !== 'waiting') { socket.emit('error', 'Game already in progress'); return; }
    if (state.players.length >= state.config.playerCount) { socket.emit('error', 'Room is full'); return; }

    const playerId = uuidv4();
    const seatIndex = state.players.length;
    const player: Player = { id: playerId, name: playerName, teamIndex: seatIndex % 2, seatIndex, connected: true };
    rooms.set(roomId, reseat({ ...state, players: [...state.players, player] }));

    socketToRoom.set(socket.id, roomId);
    socketToPlayer.set(socket.id, playerId);
    socket.join(roomId);
    socket.emit('joined_room', roomId, playerId);
    broadcastState(roomId);
  });

  socket.on('rejoin_room', (roomId: string, playerId: string) => {
    const state = rooms.get(roomId);
    if (!state) { socket.emit('error', 'Room not found'); return; }
    const player = state.players.find(p => p.id === playerId);
    if (!player) { socket.emit('error', 'Player not found'); return; }
    cancelPendingRemoval(playerId);

    // Forget any older socket this player used before reconnecting. Otherwise,
    // when the server finally notices the old socket died, its disconnect
    // handler would wrongly mark the (now reconnected) player as offline.
    for (const [sid, pid] of socketToPlayer) {
      if (pid === playerId && sid !== socket.id) {
        socketToPlayer.delete(sid);
        socketToRoom.delete(sid);
      }
    }

    player.connected = true;
    socketToRoom.set(socket.id, roomId);
    socketToPlayer.set(socket.id, playerId);
    socket.join(roomId);
    socket.emit('joined_room', roomId, playerId);
    broadcastState(roomId);
  });

  socket.on('start_game', () => {
    const roomId = socketToRoom.get(socket.id);
    if (!roomId) return;
    const state = rooms.get(roomId);
    if (!state) return;
    if (state.phase !== 'waiting') { socket.emit('error', 'Game already started'); return; }
    if (state.players.length < 2) { socket.emit('error', 'Need at least 2 players'); return; }
    // Every seat must be filled, and everyone online, before the game can start
    if (state.players.length < state.config.playerCount) {
      const left = state.config.playerCount - state.players.length;
      socket.emit('error', `Waiting for ${left} more player${left !== 1 ? 's' : ''}`);
      return;
    }
    if (state.players.some(p => !p.connected)) { socket.emit('error', 'Waiting for everyone to reconnect'); return; }

    const assignedPlayers = assignTeams(state.players, state.config.teamMode, state.players.length, state.config.numTeams);
    const teamCount = getTeamCount(state.config.teamMode, state.players.length, state.config.numTeams);

    const dealt = dealCards({
      ...state,
      players: assignedPlayers,
      teamScores: Array.from({ length: teamCount }, () => ({ score: 0, bags: 0, bids: 0, tricks: 0, roundScores: [], roundHistory: [] as any[] })),
    });
    rooms.set(roomId, dealt);
    broadcastState(roomId);
    scheduleComputerAction(roomId);
  });

  socket.on('place_bid', (bid: BidValue) => {
    const roomId = socketToRoom.get(socket.id);
    const playerId = socketToPlayer.get(socket.id);
    if (!roomId || !playerId) return;
    const state = rooms.get(roomId);
    if (!state) return;
    if (!isValidBid(state, playerId, bid)) { socket.emit('error', 'Invalid bid'); return; }
    const newState = placeBid(state, playerId, bid);
    rooms.set(roomId, newState);
    broadcastState(roomId);
    scheduleComputerAction(roomId);
  });

  socket.on('play_card', (cardId: string) => {
    const roomId = socketToRoom.get(socket.id);
    const playerId = socketToPlayer.get(socket.id);
    if (!roomId || !playerId) return;
    const state = rooms.get(roomId);
    if (!state) return;
    if (!isValidPlay(state, playerId, cardId)) { socket.emit('error', 'Invalid play'); return; }
    const newState = playCard(state, playerId, cardId);
    rooms.set(roomId, newState);
    broadcastState(roomId);
    scheduleComputerAction(roomId);
  });

  socket.on('next_round', () => {
    const roomId = socketToRoom.get(socket.id);
    if (!roomId) return;
    const state = rooms.get(roomId);
    if (!state || state.phase !== 'scoring') return;
    const newState = startNextRound(state);
    rooms.set(roomId, newState);
    broadcastState(roomId);
    scheduleComputerAction(roomId);
  });

  socket.on('reaction', (emoji: string) => {
    const roomId = socketToRoom.get(socket.id);
    const playerId = socketToPlayer.get(socket.id);
    if (!roomId || !playerId) return;
    const state = rooms.get(roomId);
    if (!state) return;
    const player = state.players.find(p => p.id === playerId);
    if (!player) return;
    io.in(roomId).emit('player_reaction', playerId, player.name, emoji);
  });

  // "Leave room": before the game starts this frees the seat straight away;
  // during a game the player is shown as offline
  socket.on('leave_room', () => {
    const roomId = socketToRoom.get(socket.id);
    const playerId = socketToPlayer.get(socket.id);
    socketToRoom.delete(socket.id);
    socketToPlayer.delete(socket.id);
    if (!roomId || !playerId) return;
    socket.leave(roomId);
    const state = rooms.get(roomId);
    if (!state) return;
    if (state.phase === 'waiting') { removeFromWaitingRoom(roomId, playerId); return; }
    const player = state.players.find(p => p.id === playerId);
    const stillConnected = [...socketToPlayer.values()].includes(playerId);
    if (player && !stillConnected) { player.connected = false; broadcastState(roomId); }
  });

  socket.on('disconnect', (reason) => {
    const roomId = socketToRoom.get(socket.id);
    const playerId = socketToPlayer.get(socket.id);
    socketToRoom.delete(socket.id);
    socketToPlayer.delete(socket.id);

    if (roomId && playerId) {
      const state = rooms.get(roomId);
      const player = state?.players.find(p => p.id === playerId);
      // Visible in Koyeb logs — shows who dropped mid-game and why
      console.log(`Disconnect: ${player?.name ?? playerId} from room ${roomId} (${reason})`);

      // Only mark offline if this player has no other live socket (e.g. they
      // already reconnected on a new socket before this old one timed out)
      const stillConnected = [...socketToPlayer.values()].includes(playerId);
      if (state && player && !stillConnected) {
        player.connected = false;
        broadcastState(roomId);
        // In the waiting room, give the seat back if they don't return soon
        if (state.phase === 'waiting') {
          cancelPendingRemoval(playerId);
          pendingRemoval.set(playerId, setTimeout(() => {
            pendingRemoval.delete(playerId);
            const now = rooms.get(roomId);
            const p = now?.players.find(x => x.id === playerId);
            if (now && now.phase === 'waiting' && p && !p.connected) removeFromWaitingRoom(roomId, playerId);
          }, WAITING_GRACE_MS));
        }
      }
    }
  });
});

app.get('/rooms', (req, res) => {
  const list = Array.from(rooms.entries())
    .filter(([, s]) => s.phase === 'waiting')
    .map(([id, s]) => ({ id, players: s.players.length, maxPlayers: s.config.playerCount, teamMode: s.config.teamMode }));
  res.json(list);
});

const PORT = process.env.PORT || 3001;
httpServer.listen(Number(PORT), '0.0.0.0', () => console.log(`🃏 Spades server on port ${PORT}`));