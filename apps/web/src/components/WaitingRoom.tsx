import React from 'react';
import { PublicGameState, TOTAL_ROUNDS } from '@spades/shared';
import './panels.css';

interface WaitingRoomProps {
  state: PublicGameState;
  onStartGame: () => void;
  onLeave: () => void;
}

const TEAM_COLORS = ['#93c5fd', '#fca5a5', '#86efac', '#fde68a', '#c4b5fd', '#f9a8d4'];
const TEAM_NAMES = ['Team Blue', 'Team Red', 'Team Green', 'Team Gold', 'Team Purple', 'Team Pink'];

function teamLabel(state: PublicGameState, teamIdx: number): string {
  if (state.config.teamMode === 'individual') return 'Individual';
  return TEAM_NAMES[teamIdx] || `Team ${teamIdx + 1}`;
}

export function WaitingRoom({ state, onStartGame, onLeave }: WaitingRoomProps) {
  const isHost = state.players[0]?.id === state.myPlayerId;
  const spotsLeft = state.config.playerCount - state.players.length;
  // The game can only start once every seat is filled and everyone is online
  const offline = state.players.filter(p => !p.connected);
  const canStart = spotsLeft <= 0 && offline.length === 0;
  const waitingText = spotsLeft > 0
    ? `Waiting for ${spotsLeft} more player${spotsLeft !== 1 ? 's' : ''}…`
    : offline.length > 0
      ? `Waiting for ${offline.map(p => p.name).join(', ')} to reconnect…`
      : null;

  const modeLabel = {
    individual: 'Individual',
    two_teams: '2 teams',
    three_teams: '3 teams',
  }[state.config.teamMode];

  return (
    <div className="wr">
      <div className="wr-wrap">
        {/* Header */}
        <div className="wr-head">
          <div className="wr-sp" aria-hidden="true">♠</div>
          <h1>Waiting room</h1>
          <div className="wr-code">
            <span>Room code</span>
            <b>{state.id}</b>
          </div>
        </div>

        {/* Main card */}
        <div className="wr-card">
          {/* Game info */}
          <div className="wr-facts">
            <div><b>{TOTAL_ROUNDS}</b><span>Rounds</span></div>
            <div><b>{modeLabel}</b><span>Mode</span></div>
            <div><b>{state.config.playerCount}</b><span>Players</span></div>
          </div>

          {/* Players */}
          <div className="wr-ph">
            <b>Players ({state.players.length}/{state.config.playerCount})</b>
            {spotsLeft > 0 && <span>{spotsLeft} spot{spotsLeft !== 1 ? 's' : ''} left</span>}
          </div>
          <div className="wr-players">
            {state.players.map(player => {
              const color = TEAM_COLORS[player.teamIndex] || 'var(--muted)';
              const isMe = player.id === state.myPlayerId;
              return (
                <div key={player.id} className={`wr-p${isMe ? ' me' : ''}`}>
                  <div className="wr-av" style={{ color }}>{/^CPU \d+$/.test(player.name) ? `C${player.name.slice(4)}` : player.name[0].toUpperCase()}</div>
                  <div className="info">
                    <div className="n">{player.name}{isMe ? ' (you)' : ''}</div>
                    {state.config.teamMode !== 'individual' && (
                      <div className="t" style={{ color }}>{teamLabel(state, player.teamIndex)}</div>
                    )}
                  </div>
                  <span className="wr-dot" title={player.connected ? 'Connected' : 'Disconnected'} style={{ background: player.connected ? 'var(--ok)' : 'var(--accent)' }} />
                </div>
              );
            })}
            {/* Empty slots */}
            {Array.from({ length: spotsLeft }).map((_, i) => (
              <div key={`empty-${i}`} className="wr-p empty">
                <div className="wr-av">?</div>
                <div className="info"><div className="n">Waiting…</div></div>
              </div>
            ))}
          </div>

          {isHost ? (
            <button type="button" className="wr-cta" onClick={onStartGame} disabled={!canStart}>
              {canStart ? `Start game (${state.players.length} players)` : waitingText}
            </button>
          ) : (
            <div className="wr-wait"><i />{waitingText ?? 'Waiting for the host to start…'}</div>
          )}
        </div>

        <button type="button" className="wr-leave" onClick={onLeave}>← Leave room</button>
      </div>
    </div>
  );
}
