import React, { useState } from 'react';
import { GameConfig, TeamMode } from '@spades/shared';
import './lobby.css';
import { RulesModal, BookIcon } from './RulesModal';

interface LobbyProps {
  onCreateRoom: (name: string, config: Partial<GameConfig> & { vsComputer?: boolean }) => void;
  onJoinRoom: (roomId: string, name: string) => void;
  error: string | null;
  connected: boolean;
}

// Same limits as before
const MIN_PLAYERS = 2;
const MAX_PLAYERS = 52;
// CPU games: you plus 1–9 computer players, everyone for themselves
const MIN_CPUS = 1;
const MAX_CPUS = 9;

// Unchanged from the previous version: builds the team formats for a player count
function getTeamOptions(count: number): { value: string; numTeams: number; teamSize: number; label: string; desc: string }[] {
  if (count < 2) return [];
  const opts: { value: string; numTeams: number; teamSize: number; label: string; desc: string }[] = [];
  for (let numTeams = 2; numTeams <= Math.floor(count / 2); numTeams++) {
    if (count % numTeams === 0) {
      const teamSize = count / numTeams;
      if (teamSize >= 2) {
        const desc = Array.from({ length: numTeams }, () => teamSize).join(' vs ');
        opts.push({ value: numTeams === 2 ? 'two_teams' : 'three_teams', numTeams, teamSize, label: `${numTeams} teams of ${teamSize}`, desc });
      }
    }
  }
  opts.push({ value: 'individual', numTeams: count, teamSize: 1, label: 'Individual', desc: 'Everyone for themselves' });
  return opts;
}

// ── Icons (inline SVG, theme colours) ─────────────────────────────────────────
const RobotIcon = () => (
  <svg viewBox="0 0 64 64" aria-hidden="true">
    <path d="M32 6v8" style={{ stroke: 'var(--accent)' }} strokeWidth="3" strokeLinecap="round" />
    <circle cx="32" cy="6" r="3.5" style={{ fill: 'var(--accent)' }} />
    <rect x="12" y="14" width="40" height="34" rx="11" style={{ fill: 'var(--ink)' }} />
    <rect x="18" y="22" width="28" height="16" rx="8" style={{ fill: 'var(--bg)' }} />
    <circle cx="26" cy="30" r="3.2" style={{ fill: 'var(--accent)' }} />
    <circle cx="38" cy="30" r="3.2" style={{ fill: 'var(--accent)' }} />
    <rect x="6" y="25" width="6" height="12" rx="3" style={{ fill: 'var(--muted)' }} />
    <rect x="52" y="25" width="6" height="12" rx="3" style={{ fill: 'var(--muted)' }} />
    <rect x="24" y="52" width="16" height="6" rx="3" style={{ fill: 'var(--muted)' }} />
  </svg>
);

const TargetIcon = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <circle cx="12" cy="12" r="10" fill="none" style={{ stroke: 'var(--accent)' }} strokeWidth="2" />
    <circle cx="12" cy="12" r="6" fill="none" style={{ stroke: 'var(--accent)' }} strokeWidth="2" />
    <circle cx="12" cy="12" r="2.4" style={{ fill: 'var(--accent)' }} />
  </svg>
);

const BouncingSpade = () => (
  <div className="lb-markwrap" aria-hidden="true">
    <span className="lb-mfloor" />
    <span className="lb-mshadow" />
    <svg className="lb-mark" viewBox="0 0 64 64">
      <defs>
        <radialGradient id="lb-spade-shade" cx="35%" cy="30%">
          <stop offset="0" style={{ stopColor: 'color-mix(in srgb, var(--ink) 60%, #fff)' }} />
          <stop offset=".5" style={{ stopColor: 'var(--ink)' }} />
          <stop offset="1" style={{ stopColor: 'color-mix(in srgb, var(--ink) 74%, var(--bg))' }} />
        </radialGradient>
      </defs>
      <path d="M32 4C42 17 56 25 56 38a11 11 0 0 1-19 7.5c1 7 3.5 11 8 14H19c4.5-3 7-7 8-14A11 11 0 0 1 8 38C8 25 22 17 32 4z" fill="url(#lb-spade-shade)" />
      <path d="M24 18c3-4 6-7 8-9" stroke="#fff" strokeWidth="3" strokeLinecap="round" opacity=".7" />
    </svg>
  </div>
);

// ── Lobby ─────────────────────────────────────────────────────────────────────
export function Lobby({ onCreateRoom, onJoinRoom, error, connected }: LobbyProps) {
  const [name, setName] = useState('');
  const [cpuCount, setCpuCount] = useState(1);
  const [roomCode, setRoomCode] = useState('');
  const [tab, setTab] = useState<'create' | 'join' | 'cpu'>('create');
  const [playerCountStr, setPlayerCountStr] = useState('4');
  const [teamMode, setTeamMode] = useState<TeamMode>('two_teams');
  const [showRules, setShowRules] = useState(false);

  const playerCount = parseInt(playerCountStr) || 0;
  const isValidCount = playerCount >= MIN_PLAYERS && playerCount <= MAX_PLAYERS;
  const teamOptions = isValidCount ? getTeamOptions(playerCount) : [];
  const hasTeamOptions = teamOptions.filter(o => o.value !== 'individual').length > 0;

  // Unchanged: typing a count also resets the game mode to the first team option
  const handlePlayerCountInput = (val: string) => {
    const cleaned = val.replace(/\D/g, '');
    setPlayerCountStr(cleaned);
    const n = parseInt(cleaned) || 0;
    if (n >= 2) {
      const opts = getTeamOptions(n);
      const first = opts.find(o => o.value !== 'individual');
      setTeamMode(first ? (first.value as TeamMode) : 'individual');
    }
  };

  // Stepper buttons reuse the same handler, clamped to the valid range
  const step = (delta: number) => {
    const base = isValidCount ? playerCount : Math.min(Math.max(playerCount, MIN_PLAYERS), MAX_PLAYERS);
    const next = Math.min(MAX_PLAYERS, Math.max(MIN_PLAYERS, base + delta));
    handlePlayerCountInput(String(next));
  };

  const handleCreate = () => {
    if (!name.trim() || !isValidCount) return;
    const opt = teamOptions.find(o => o.value === teamMode) || teamOptions[teamOptions.length - 1];
    onCreateRoom(name.trim(), { playerCount, teamMode, numTeams: opt?.numTeams });
  };

  const handleVsComputer = () => {
    if (!name.trim()) return;
    onCreateRoom(name.trim(), { vsComputer: true, playerCount: cpuCount + 1, teamMode: 'individual' });
  };

  const handleJoin = () => {
    if (!name.trim() || !roomCode.trim()) return;
    onJoinRoom(roomCode.trim(), name.trim());
  };

  // Same enable rules as before, per tab
  const canCreate = !!(name.trim() && isValidCount && connected);
  const canJoin = !!(name.trim() && roomCode.trim() && connected);
  const canCpu = !!(name.trim() && connected);

  const cta = {
    create: { label: 'Create room', enabled: canCreate, onClick: handleCreate },
    join: { label: 'Join room', enabled: canJoin, onClick: handleJoin },
    cpu: { label: 'Start vs CPU', enabled: canCpu, onClick: handleVsComputer },
  }[tab];

  let countHint: { text: string; tone: '' | 'muted' | 'bad' } | null = null;
  if (playerCountStr !== '') {
    if (!isValidCount) countHint = { text: playerCount < MIN_PLAYERS ? `Minimum ${MIN_PLAYERS} players.` : `Maximum ${MAX_PLAYERS} players.`, tone: 'bad' };
    else if (!hasTeamOptions) countHint = { text: `${playerCount} players. Individual mode only.`, tone: 'muted' };
    else countHint = { text: `${playerCount} players. Choose a format below.`, tone: '' };
  }

  return (
    <div className="lb">
      <span className="lb-suit lb-s1" aria-hidden="true">♠</span>
      <span className="lb-suit lb-s2" aria-hidden="true">♣</span>
      <span className="lb-suit lb-s3" aria-hidden="true">♥</span>
      <span className="lb-suit lb-s4" aria-hidden="true">♦</span>

      {/* Top bar */}
      <div className="lb-top">
        <a className="lb-home" href="https://anudeep.space">
          ← <span className="lb-back">Back to </span><span className="lb-brand"><i className="lb-ball" />anudeep.space</span>
        </a>
        <button className="lb-rules" type="button" onClick={() => setShowRules(true)}>
          <BookIcon />Rules
        </button>
      </div>

      {/* Header */}
      <header className="lb-head">
        <BouncingSpade />
        <h1 className="lb-title">Spades</h1>
        <p className="lb-sub">13 rounds, classic rules. Grab your friends.</p>
        <div className={`lb-status${connected ? ' on' : ''}`} role="status">
          <b /><span>{connected ? 'Connected' : 'Connecting to the table…'}</span>
        </div>
      </header>

      {/* Lobby card */}
      <main className="lb-main">
        <form className="lb-card" onSubmit={e => { e.preventDefault(); if (cta.enabled) cta.onClick(); }}>
          <label className="lb-label" htmlFor="lb-name">Your name</label>
          <input
            id="lb-name" className="lb-field" type="text" value={name} maxLength={20}
            placeholder="What should we call you?" autoComplete="nickname"
            onChange={e => setName(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); tab === 'create' ? handleCreate() : handleJoin(); } }}
          />

          <div className="lb-seg" role="group" aria-label="How do you want to play">
            <button type="button" aria-pressed={tab === 'create'} onClick={() => setTab('create')}>New game</button>
            <button type="button" aria-pressed={tab === 'join'} onClick={() => setTab('join')}>Join</button>
            <button type="button" aria-pressed={tab === 'cpu'} onClick={() => setTab('cpu')}>CPU</button>
          </div>

          {/* NEW GAME */}
          {tab === 'create' && (
            <>
              <label className="lb-label" htmlFor="lb-count">Number of players</label>
              <div className="lb-stepper">
                <button type="button" aria-label="Fewer players" onClick={() => step(-1)} disabled={isValidCount && playerCount <= MIN_PLAYERS}>−</button>
                <input
                  id="lb-count" className="lb-count" type="text" inputMode="numeric" value={playerCountStr}
                  aria-label="Number of players" onChange={e => handlePlayerCountInput(e.target.value)}
                />
                <button type="button" aria-label="More players" onClick={() => step(1)} disabled={isValidCount && playerCount >= MAX_PLAYERS}>+</button>
              </div>
              {countHint ? <p className={`lb-hint ${countHint.tone}`}>{countHint.text}</p> : <div style={{ height: 22 }} />}

              {isValidCount && teamOptions.length > 0 && (
                <>
                  <span className="lb-label">Game mode</span>
                  <div className="lb-modes" role="radiogroup" aria-label="Game mode">
                    {teamOptions.map(opt => {
                      // Same selection logic as before
                      const active = teamMode === opt.value && !(opt.value !== 'individual' && teamMode === 'individual');
                      const indActive = opt.value === 'individual' && teamMode === 'individual';
                      const isActive = active || indActive;
                      return (
                        <button
                          key={`${opt.value}-${opt.numTeams}`} type="button" className="lb-mode"
                          role="radio" aria-checked={isActive} onClick={() => setTeamMode(opt.value as TeamMode)}
                        >
                          <span><strong>{opt.label}</strong><small>{opt.desc}</small></span>
                          <span className="lb-radio" />
                        </button>
                      );
                    })}
                  </div>
                </>
              )}

              <div className="lb-facts">
                <div><b>13</b><span>Rounds</span></div>
                <div><b>×10</b><span>Per bid</span></div>
                <div><b>Bags</b><span>Tracked</span></div>
              </div>
            </>
          )}

          {/* JOIN */}
          {tab === 'join' && (
            <>
              <label className="lb-label" htmlFor="lb-code">Room code</label>
              <input
                id="lb-code" className="lb-field lb-code" type="text" value={roomCode} maxLength={5}
                placeholder="ABC12" autoComplete="off"
                onChange={e => setRoomCode(e.target.value.toUpperCase())}
                onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); handleJoin(); } }}
              />
              <p className="lb-hint muted">Ask the host for the 5-character room code.</p>
            </>
          )}

          {/* CPU */}
          {tab === 'cpu' && (
            <>
              <div className="lb-cpuhero">
                <RobotIcon />
                <h3>Play vs Computer</h3>
                <p>{cpuCount === 1 ? '1-on-1 match · Full 13 rounds · All rules apply' : 'Everyone for themselves · Full 13 rounds'}</p>
              </div>
              <label className="lb-label" htmlFor="lb-cpus">CPU opponents</label>
              <div className="lb-stepper">
                <button type="button" aria-label="Fewer CPU opponents" onClick={() => setCpuCount(c => Math.max(MIN_CPUS, c - 1))} disabled={cpuCount <= MIN_CPUS}>−</button>
                <input id="lb-cpus" className="lb-count" type="text" value={cpuCount} readOnly aria-label="CPU opponents" />
                <button type="button" aria-label="More CPU opponents" onClick={() => setCpuCount(c => Math.min(MAX_CPUS, c + 1))} disabled={cpuCount >= MAX_CPUS}>+</button>
              </div>
              <p className="lb-hint muted">You + {cpuCount} CPU{cpuCount !== 1 ? 's' : ''} · {cpuCount + 1}-player game</p>
              <div className="lb-cpuai">
                <TargetIcon />
                <div><strong>Smart AI opponent</strong><small>Bids based on hand strength · Plays strategically</small></div>
              </div>
            </>
          )}

          <button className="lb-cta" type="submit" disabled={!cta.enabled}>{cta.label}</button>

          {error && <div className="lb-error" role="alert">{error}</div>}
        </form>
      </main>

      <p className="lb-foot">
        Share the room code with friends. New here? Tap{' '}
        <button type="button" className="lb-link" onClick={() => setShowRules(true)}>Rules</button>{' '}
        to learn how to play.
      </p>

      <RulesModal open={showRules} onClose={() => setShowRules(false)} />
    </div>
  );
}
