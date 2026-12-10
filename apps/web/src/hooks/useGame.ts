import { useState, useEffect, useCallback, useRef } from 'react';
import { PublicGameState, BidValue, GameConfig } from '@spades/shared';
import { getSocket } from '../lib/socket';
import { markRoomStart, clearRoomStart } from '../lib/roomTimer';

export interface GameSession {
  roomId: string | null;
  playerId: string | null;
  gameState: PublicGameState | null;
  error: string | null;
  connected: boolean;
}

export type Reactions = Record<string, { emoji: string; name: string }>;

const ROOM_KEY = 'spades_room';
const PLAYER_KEY = 'spades_player';

// Errors that mean the saved room/player no longer exists on the server
// (e.g. the server restarted or redeployed). Retrying will never succeed.
const STALE_SESSION_ERRORS = new Set(['Room not found', 'Player not found']);

export function useGame() {
  const [session, setSession] = useState<GameSession>({
    roomId: null,
    playerId: null,
    gameState: null,
    error: null,
    connected: false,
  });
  const [reactions, setReactions] = useState<Reactions>({});
  const reactionTimers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  // True while an automatic rejoin is waiting for the server's answer, so its
  // errors can be told apart from errors the player caused (e.g. a wrong code)
  const rejoinPending = useRef(false);

  useEffect(() => {
    const socket = getSocket();

    // Re-attach this browser to its game. Socket.io gives every reconnect a NEW
    // socket id, which the server doesn't know about, so we must rejoin after
    // every (re)connect — not just on page load — or we stop receiving updates.
    const rejoin = () => {
      const savedRoom = localStorage.getItem(ROOM_KEY);
      const savedPlayer = localStorage.getItem(PLAYER_KEY);
      if (savedRoom && savedPlayer) {
        rejoinPending.current = true;
        socket.emit('rejoin_room', savedRoom, savedPlayer);
      }
    };

    const onConnect = () => {
      setSession(s => ({ ...s, connected: true }));
      rejoin(); // first connect AND every automatic reconnect
    };

    const onDisconnect = () => {
      setSession(s => ({ ...s, connected: false }));
    };

    const onJoinedRoom = (roomId: string, playerId: string) => {
      rejoinPending.current = false;
      markRoomStart(roomId); // starts the in-game timer (only the first time for this room)
      localStorage.setItem(ROOM_KEY, roomId);
      localStorage.setItem(PLAYER_KEY, playerId);
      setSession(s => ({ ...s, roomId, playerId, error: null }));
    };

    const onGameState = (state: PublicGameState) => {
      setSession(s => ({ ...s, gameState: state }));
    };

    const onError = (msg: string) => {
      const fromRejoin = rejoinPending.current;
      rejoinPending.current = false;

      if (fromRejoin && STALE_SESSION_ERRORS.has(msg)) {
        // The remembered game no longer exists (the server restarted or
        // redeployed). Forget it. Only tell the player if they were actually
        // looking at that game; in the lobby, say nothing.
        localStorage.removeItem(ROOM_KEY);
        localStorage.removeItem(PLAYER_KEY);
        clearRoomStart();
        setSession(s => ({
          ...s,
          roomId: null,
          playerId: null,
          gameState: null,
          error: s.gameState ? 'That game has ended because the server restarted.' : s.error,
        }));
        return;
      }
      // Anything else (e.g. a wrong room code on the Join tab) is shown as before
      setSession(s => ({ ...s, error: msg }));
    };

    const onPlayerReaction = (playerId: string, playerName: string, emoji: string) => {
      if (reactionTimers.current[playerId]) {
        clearTimeout(reactionTimers.current[playerId]);
      }
      setReactions(prev => ({ ...prev, [playerId]: { emoji, name: playerName } }));
      reactionTimers.current[playerId] = setTimeout(() => {
        setReactions(prev => {
          const next = { ...prev };
          delete next[playerId];
          return next;
        });
        delete reactionTimers.current[playerId];
      }, 2500);
    };

    // When the player comes back to the tab/app (phone unlocked, switched back
    // from another app), reconnect if needed, or pull the latest state right away.
    const onVisibilityChange = () => {
      if (document.visibilityState !== 'visible') return;
      if (!socket.connected) {
        socket.connect(); // onConnect will rejoin once connected
      } else {
        rejoin(); // still connected — resync in case we missed anything
      }
    };

    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    socket.on('joined_room', onJoinedRoom);
    socket.on('game_state', onGameState);
    socket.on('error', onError);
    socket.on('player_reaction', onPlayerReaction);
    document.addEventListener('visibilitychange', onVisibilityChange);

    // If the socket connected before this effect ran, 'connect' already fired
    // and we'd miss it — handle that case here.
    if (socket.connected) {
      onConnect();
    }

    return () => {
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
      socket.off('joined_room', onJoinedRoom);
      socket.off('game_state', onGameState);
      socket.off('error', onError);
      socket.off('player_reaction', onPlayerReaction);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      Object.values(reactionTimers.current).forEach(clearTimeout);
    };
  }, []);

  const createRoom = useCallback((playerName: string, config: Partial<GameConfig> & { vsComputer?: boolean }) => {
    getSocket().emit('create_room', playerName, config);
  }, []);

  const joinRoom = useCallback((roomId: string, playerName: string) => {
    getSocket().emit('join_room', roomId.toUpperCase(), playerName);
  }, []);

  const startGame = useCallback(() => {
    getSocket().emit('start_game');
  }, []);

  const placeBid = useCallback((bid: BidValue) => {
    getSocket().emit('place_bid', bid);
  }, []);

  const playCard = useCallback((cardId: string) => {
    getSocket().emit('play_card', cardId);
  }, []);

  const nextRound = useCallback(() => {
    getSocket().emit('next_round');
  }, []);

  const leaveGame = useCallback(() => {
    // Tell the server, so a waiting-room seat is freed straight away
    getSocket().emit('leave_room');
    localStorage.removeItem(ROOM_KEY);
    localStorage.removeItem(PLAYER_KEY);
    clearRoomStart();
    setSession({ roomId: null, playerId: null, gameState: null, error: null, connected: getSocket().connected });
  }, []);

  const sendReaction = useCallback((emoji: string) => {
    getSocket().emit('reaction', emoji);
  }, []);

  return { session, reactions, createRoom, joinRoom, startGame, placeBid, playCard, nextRound, leaveGame, sendReaction };
}