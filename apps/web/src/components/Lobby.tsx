import React, { useEffect, useRef, useState } from 'react';
import { GameConfig, TeamMode } from '@spades/shared';
import './lobby.css';

interface LobbyProps {
  onCreateRoom: (name: string, config: Partial<GameConfig> & { vsComputer?: boolean }) => void;
  onJoinRoom: (roomId: string, name: string) => void;
  error: string | null;
  connected: boolean;
}

// Same limits as before
const MIN_PLAYERS = 2;
const MAX_PLAYERS = 52;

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
const BookIcon = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M4 4.5C4 3.7 4.7 3 5.5 3H11v16H5.5c-.8 0-1.5.7-1.5 1.5z" fill="#ff6a4d" />
    <path d="M20 4.5c0-.8-.7-1.5-1.5-1.5H13v16h5.5c.8 0 1.5.7 1.5 1.5z" fill="#ff6a4d" opacity=".75" />
    <path d="M6.5 7h3M6.5 10h3M14.5 7h3M14.5 10h3" stroke="#13110f" strokeWidth="1.3" strokeLinecap="round" />
  </svg>
);

const RobotIcon = () => (
  <svg viewBox="0 0 64 64" aria-hidden="true">
    <path d="M32 6v8" stroke="#ff6a4d" strokeWidth="3" strokeLinecap="round" />
    <circle cx="32" cy="6" r="3.5" fill="#ff6a4d" />
    <rect x="12" y="14" width="40" height="34" rx="11" fill="#f3ede3" />
    <rect x="18" y="22" width="28" height="16" rx="8" fill="#13110f" />
    <circle cx="26" cy="30" r="3.2" fill="#ff6a4d" />
    <circle cx="38" cy="30" r="3.2" fill="#ff6a4d" />
    <rect x="6" y="25" width="6" height="12" rx="3" fill="#a39a8c" />
    <rect x="52" y="25" width="6" height="12" rx="3" fill="#a39a8c" />
    <rect x="24" y="52" width="16" height="6" rx="3" fill="#a39a8c" />
  </svg>
);

const TargetIcon = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <circle cx="12" cy="12" r="10" fill="none" stroke="#ff6a4d" strokeWidth="2" />
    <circle cx="12" cy="12" r="6" fill="none" stroke="#ff6a4d" strokeWidth="2" />
    <circle cx="12" cy="12" r="2.4" fill="#ff6a4d" />
  </svg>
);

const BouncingSpade = () => (
  <div className="lb-markwrap" aria-hidden="true">
    <span className="lb-mfloor" />
    <span className="lb-mshadow" />
    <svg className="lb-mark" viewBox="0 0 64 64">
      <defs>
        <radialGradient id="lb-spade-shade" cx="35%" cy="30%">
          <stop offset="0" stopColor="#fff8ef" />
          <stop offset=".5" stopColor="#f3ede3" />
          <stop offset="1" stopColor="#b8ad9d" />
        </radialGradient>
      </defs>
      <path d="M32 4C42 17 56 25 56 38a11 11 0 0 1-19 7.5c1 7 3.5 11 8 14H19c4.5-3 7-7 8-14A11 11 0 0 1 8 38C8 25 22 17 32 4z" fill="url(#lb-spade-shade)" />
      <path d="M24 18c3-4 6-7 8-9" stroke="#fff" strokeWidth="3" strokeLinecap="round" opacity=".7" />
    </svg>
  </div>
);

// ── Rules modal ───────────────────────────────────────────────────────────────
// Suit icons as SVG: font glyphs for ♠ ♣ ♦ ♥ render at different sizes
// depending on which font the browser falls back to.
const SuitIcon = ({ suit }: { suit: 'spade' | 'club' | 'diamond' | 'heart' }) => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    {suit === 'spade' && <path d="M12 1.5C9 6.2 2.5 9.3 2.5 14.2a5 5 0 0 0 8.4 3.6c-.3 2.1-1.2 3.6-2.9 5h8c-1.7-1.4-2.6-2.9-2.9-5a5 5 0 0 0 8.4-3.6c0-4.9-6.5-8-9.5-12.7z" />}
    {suit === 'club' && <><circle cx="12" cy="6.6" r="4.6" /><circle cx="6.4" cy="13.6" r="4.6" /><circle cx="17.6" cy="13.6" r="4.6" /><path d="M10.6 11h2.8l1 7.6c.3 1.9 1.3 3.1 2.6 4h-10c1.3-.9 2.3-2.1 2.6-4z" /></>}
    {suit === 'diamond' && <path d="M12 1.5 20.5 12 12 22.5 3.5 12z" />}
    {suit === 'heart' && <path d="M12 21.6 10.5 20.2C5.1 15.3 1.6 12.1 1.6 8.2 1.6 5 4.1 2.5 7.3 2.5c1.8 0 3.5.8 4.7 2.2 1.2-1.4 2.9-2.2 4.7-2.2 3.2 0 5.7 2.5 5.7 5.7 0 3.9-3.5 7.1-8.9 12z" />}
  </svg>
);

const RULES: { icon: React.ReactNode; title: string; body: string }[] = [
  { icon: <SuitIcon suit="spade" />, title: 'The basics', body: 'Spades is a trick-taking card game. Predict how many tricks you will win each round. Spades are always trump: they beat every other suit.' },
  { icon: '13', title: '13 rounds', body: 'Round 1: 1 card each. Round 2: 2 cards each. Up to round 13: 13 cards each.' },
  { icon: '?', title: 'Bidding', body: 'Before each round, bid how many tricks you expect to win. You can bid 0 up to how many cards you hold.' },
  { icon: <SuitIcon suit="club" />, title: 'Playing', body: "Follow the led suit if you can. If you can't, play any card, including a spade. The highest card of the led suit wins, unless a spade was played, in which case the highest spade wins. Spades can't be led until broken." },
  { icon: '✓', title: 'Scoring', body: 'Make your bid: +10 × bid. Miss your bid: −10 × bid.' },
  { icon: <SuitIcon suit="diamond" />, title: 'Bags', body: 'Winning more tricks than you bid earns a bag. Every 3 bags is a −30 point penalty, and bags reset.' },
  { icon: <SuitIcon suit="heart" />, title: 'Winning', body: 'Highest score after 13 rounds wins.' },
];

const QUICK_REF: [string, string, boolean][] = [
  ['Make your bid', '+10 × bid', true],
  ['Miss your bid', '−10 × bid', false],
  ['Each overtrick', '+1 bag', true],
  ['Every 3 bags', '−30 pts (bags reset)', false],
];

function RulesModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);

  // Drive the native <dialog> from React state
  useEffect(() => {
    const dlg = ref.current;
    if (!dlg) return;
    if (open && !dlg.open) dlg.showModal();
    if (!open && dlg.open) dlg.close();
  }, [open]);

  // Esc closes the dialog natively; keep React state in sync
  useEffect(() => {
    const dlg = ref.current;
    if (!dlg) return;
    const handleClose = () => onClose();
    dlg.addEventListener('close', handleClose);
    return () => dlg.removeEventListener('close', handleClose);
  }, [onClose]);

  return (
    <dialog
      ref={ref}
      className="lb-dialog"
      aria-labelledby="lb-rules-title"
      onClick={e => { if (e.target === e.currentTarget) onClose(); }} // backdrop click
    >
      <button className="lb-x" type="button" aria-label="Close rules" onClick={onClose}>✕</button>
      <div className="lb-rbody">
        <div className="lb-rhead">
          <span className="lb-rsp">♠</span>
          <h2 id="lb-rules-title">How to play Spades</h2>
        </div>
        <div className="lb-rlist">
          {RULES.map(r => (
            <section key={r.title}>
              <span className="lb-ricon">{r.icon}</span>
              <div><h3>{r.title}</h3><p>{r.body}</p></div>
            </section>
          ))}
        </div>
        <div className="lb-qref">
          <h3>Quick reference</h3>
          <dl>
            {QUICK_REF.map(([rule, pts, pos]) => (
              <div key={rule}><dt>{rule}</dt><dd className={pos ? 'lb-pos' : 'lb-neg'}>{pts}</dd></div>
            ))}
          </dl>
        </div>
      </div>
      <div className="lb-rfoot">
        <button className="lb-cta" type="button" onClick={onClose}>Got it, let's play!</button>
      </div>
    </dialog>
  );
}

// ── Lobby ─────────────────────────────────────────────────────────────────────
export function Lobby({ onCreateRoom, onJoinRoom, error, connected }: LobbyProps) {
  const [name, setName] = useState('');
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
    onCreateRoom(name.trim(), { vsComputer: true, playerCount: 2, teamMode: 'individual' });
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
          ← Back to <span className="lb-brand"><i className="lb-ball" />anudeep.space</span>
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
                <p>1-on-1 match · Full 13 rounds · All rules apply</p>
              </div>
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