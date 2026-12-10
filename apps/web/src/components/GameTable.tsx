import React, { useState, useEffect, useRef, useMemo } from 'react';
import { PublicGameState, Card, Player } from '@spades/shared';
import { getPlayableCards } from '@spades/shared';
import { CardComponent, CardBack, CardSize } from './CardComponent';
import { BiddingPanel } from './BiddingPanel';
import { ScoreBoard } from './ScoreBoard';
import { useScreenSize } from '../hooks/useScreenSize';
import { Reactions } from '../hooks/useGame';
import { getRoomStart } from '../lib/roomTimer';
import { RulesModal, BookIcon } from './RulesModal';
import { avatarText, isTeamGame, teamName, teamTag } from '../lib/teams';
import { computeTableLayout, Pt } from '../lib/tableLayout';
import './table.css';

const REACTION_EMOJIS = ['😁', '😂', '😡', '😨', '😭', '🤭', '👍', '😯', '😝'];

interface GameTableProps {
  state: PublicGameState;
  onPlayCard: (cardId: string) => void;
  onBid: (bid: any) => void;
  onNextRound: () => void;
  onLeave: () => void;
  reactions: Reactions;
  onReaction: (emoji: string) => void;
}

const TEAM_COLORS = ['#93c5fd', '#fca5a5', '#86efac', '#fde68a', '#c4b5fd', '#f9a8d4', '#6ee7b7'];

// Avatar text: one letter normally, but a team tag ("T1", "T10") needs a smaller size
function AvText({ text }: { text: string }) {
  if (text.length < 2) return <>{text}</>;
  return <span className={`gt-avt${text.length > 2 ? ' long' : ''}`}>{text}</span>;
}

const ScoresIcon = () => (
  <svg viewBox="0 0 16 16" aria-hidden="true">
    <rect x="2" y="8" width="3" height="6" rx="1" style={{ fill: 'var(--accent)' }} />
    <rect x="6.5" y="4" width="3" height="10" rx="1" style={{ fill: 'var(--accent)' }} opacity=".8" />
    <rect x="11" y="6" width="3" height="8" rx="1" style={{ fill: 'var(--accent)' }} opacity=".6" />
  </svg>
);

const ClockIcon = () => (
  <svg viewBox="0 0 16 16" aria-hidden="true">
    <circle cx="8" cy="8" r="6.2" fill="none" style={{ stroke: 'var(--accent)' }} strokeWidth="1.8" />
    <path d="M8 4.6V8l2.3 1.5" fill="none" style={{ stroke: 'var(--accent)' }} strokeWidth="1.8" strokeLinecap="round" />
  </svg>
);

// ─── Game timer ──────────────────────────────────────────────────────────────
// Counts up from when this browser entered the room (hh:mm:ss). Stops when
// the game is finished. Re-renders only itself, once a second.
function GameTimer({ roomId, stopped }: { roomId: string; stopped: boolean }) {
  const fallbackStart = useRef(Date.now()); // used if the entry time wasn't saved
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (stopped) return;
    setNow(Date.now());
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [stopped]);

  const start = getRoomStart(roomId) ?? fallbackStart.current;
  const total = Math.max(0, Math.floor((now - start) / 1000));
  const pad = (n: number) => String(n).padStart(2, '0');
  const text = `${pad(Math.floor(total / 3600))}:${pad(Math.floor((total % 3600) / 60))}:${pad(total % 60)}`;

  return (
    <div className="gt-timer" role="timer" aria-label={`Time in this room: ${text}`} title="Time since you joined this room">
      <ClockIcon /><span>{text}</span>
    </div>
  );
}

// ─── Dealer Splash ───────────────────────────────────────────────────────────
function DealerSplash({ dealer, label, round, onDone }: { dealer?: Player; label: string; round: number; onDone: () => void }) {
  useEffect(() => { const t = setTimeout(onDone, 2200); return () => clearTimeout(t); }, []);
  return (
    <div className="gt-deal">
      <div className="drop"><CardBack size="lg" /></div>
      <div className="txt">
        <h2>Round {round} of 13</h2>
        <div className="chip">
          <div className="gt-av"><AvText text={label} /></div>
          <div>
            <b>{dealer?.name ?? 'Dealer'} deals</b>
            <span>{round} card{round !== 1 ? 's' : ''} each</span>
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── Table card ───────────────────────────────────────────────────────────────
function TableCard({ card, animKey, win, size }: { card: Card; animKey: string; win?: boolean; size: CardSize }) {
  return (
    <div key={animKey} className="gt-tcard">
      <CardComponent card={card} size={size} win={win} />
    </div>
  );
}

// ─── Reaction Bubble ──────────────────────────────────────────────────────────
function ReactionBubble({ emoji, compact }: { emoji: string; compact: boolean }) {
  return (
    <div className="gt-react" style={{ top: compact ? -38 : -52 }}>
      <div style={{ fontSize: compact ? 30 : 48 }}>{emoji}</div>
    </div>
  );
}

// ─── Opponent seat ────────────────────────────────────────────────────────────
function OpponentSeat({ player, state, pos, compact, reaction }: { player: Player; state: PublicGameState; pos: Pt; compact: boolean; reaction?: string }) {
  const [showInfo, setShowInfo] = React.useState(false);
  const seatRef = useRef<HTMLDivElement>(null);
  const isActive = state.players[state.currentPlayerIndex]?.id === player.id;
  const isDealer = state.players[state.dealerIndex]?.id === player.id;
  const bid = state.bids[player.id];
  const won = state.completedTricks.filter(t => t.winnerId === player.id).length;
  const color = TEAM_COLORS[player.teamIndex % TEAM_COLORS.length];
  const cardsLeft = state.round - state.completedTricks.length;

  // Close info popup on outside click
  useEffect(() => {
    if (!showInfo) return;
    const handler = (e: MouseEvent) => {
      if (seatRef.current && !seatRef.current.contains(e.target as Node)) {
        setShowInfo(false);
      }
    };
    document.addEventListener('pointerdown', handler);
    return () => document.removeEventListener('pointerdown', handler);
  }, [showInfo]);

  // Compute team-level bid/win for the popup
  const teamMembers = state.players.filter(p => p.teamIndex === player.teamIndex);
  const teamBid = teamMembers.reduce((s, p) => s + ((state.bids[p.id] as number) || 0), 0);
  const teamWon = teamMembers.reduce((s, p) => s + state.completedTricks.filter(t => t.winnerId === p.id).length, 0);

  const fanCount = Math.min(Math.max(cardsLeft, 0), 5);

  return (
    <div ref={seatRef} className="gt-seat" style={{ left: pos.x, top: pos.y, transform: 'translate(-50%, -50%)', gap: compact ? 1 : 3, zIndex: showInfo ? 40 : 5 }}>
      {reaction && <ReactionBubble emoji={reaction} compact={compact} />}
      {/* Card fan — skip on very compact */}
      {!compact && (
        <div className="gt-fan" style={{ width: Math.max(16, Math.min(cardsLeft, 5) * 6 + 12) }}>
          {Array.from({ length: fanCount }).map((_, i, arr) => (
            <div key={i} style={{ left: i * 6, transform: `rotate(${(i - (arr.length - 1) / 2) * 5}deg)` }}>
              <CardBack size="fan" />
            </div>
          ))}
        </div>
      )}
      {/* Avatar — tappable */}
      <div onClick={() => setShowInfo(v => !v)} className={`gt-av opp${compact ? ' compact' : ''}${isActive ? ' turn' : ''}`} style={{ color }}>
        <AvText text={avatarText(state, player)} />
        {isDealer && <div className="gt-d">D</div>}
      </div>
      {/* Name + bid */}
      <div onClick={() => setShowInfo(v => !v)} className={`gt-chip${compact ? ' compact' : ''}${isActive ? ' turn' : ''}`}>
        <div className="n">{player.name.length > (compact ? 4 : 8) ? player.name.slice(0, compact ? 3 : 7) + '…' : player.name}</div>
        {!compact && bid !== null && bid !== undefined && (
          <div className="bw">Bid <b>{bid}</b> · Won <b>{won}</b></div>
        )}
      </div>
      {/* Info popup */}
      {showInfo && (
        <div className="gt-pop" onClick={() => setShowInfo(false)}>
          <div className="t" style={{ color }}>{player.name}</div>
          {bid !== null && bid !== undefined && (
            <div className="r">Bid <b>{bid}</b> · Won <b>{won}</b></div>
          )}
          {teamMembers.length > 1 && (
            <div className="team">
              <span>{teamName(player.teamIndex)}</span>
              <div className="r">Bid <b>{teamBid}</b> · Won <b>{teamWon}</b></div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ─── My panel ─────────────────────────────────────────────────────────────────
// A column on the left on wide screens; a row above the table on narrow ones.
function MyPanel({ player, state, isMyTurn, asRow, onRules }: { player: Player; state: PublicGameState; isMyTurn: boolean; asRow: boolean; onRules: () => void }) {
  const bid = state.bids[player.id];
  const won = state.completedTricks.filter(t => t.winnerId === player.id).length;
  const isDealer = state.players[state.dealerIndex]?.id === player.id;
  const color = TEAM_COLORS[player.teamIndex % TEAM_COLORS.length];
  const score = state.teamScores[player.teamIndex]?.score ?? 0;
  const bags = state.teamScores[player.teamIndex]?.bags ?? 0;
  const inPlay = state.phase === 'bidding' || state.phase === 'playing';

  return (
    <aside className={`gt-me${asRow ? ' row' : ''}`}>
      <div className="gt-me-main">
      <div className={`gt-av me${isMyTurn ? ' turn' : ''}`} style={{ color }}>
        <AvText text={avatarText(state, player)} />
        {isDealer && <span className="gt-d">D</span>}
      </div>
      <div className="who">
        <div className="pname">{player.name}</div>
        <div className="ptag">{state.config.teamMode === 'individual' ? 'Individual' : `Team ${player.teamIndex + 1}`} · You</div>
      </div>
      {inPlay && <div className={`gt-pill${isMyTurn ? '' : ' wait'}`}>{isMyTurn ? 'Your turn' : 'Waiting…'}</div>}
      {bid !== null && bid !== undefined && (
        <div className="gt-bw">
          <div><span>Bid</span><b>{bid as number}</b></div>
          <div><span>Won</span><b>{won}</b></div>
        </div>
      )}
      <div className="gt-score">
        <span>{isTeamGame(state) ? 'Team score' : 'Score'}</span>
        <b>{score}</b>{bags > 0 && <small>+{bags}B</small>}
      </div>
      </div>
      {/* Rules tile: on narrow screens this lives in the top bar instead */}
      {!asRow && (
        <button type="button" className="gt-rtile" onClick={onRules}>
          <BookIcon />
          <span><b>Rules</b><small>How to play</small></span>
        </button>
      )}
    </aside>
  );
}

// ─── Main GameTable ───────────────────────────────────────────────────────────
export function GameTable({ state, onPlayCard, onBid, onNextRound, onLeave, reactions, onReaction }: GameTableProps) {
  const [selectedCard, setSelectedCard] = useState<string | null>(null);
  const [showScore, setShowScore] = useState(false);
  const [showDealing, setShowDealing] = useState(false);
  const [scoreVisible, setScoreVisible] = useState(false);
  const [emojiPickerOpen, setEmojiPickerOpen] = useState(false);
  const [showRules, setShowRules] = useState(false);
  const { w, h, isMobile, isTablet } = useScreenSize();

  const [cpuBidToast, setCpuBidToast] = useState<{ name: string; tag: string; bid: number } | null>(null);
  const [frozenTrick, setFrozenTrick] = useState<Record<string, Card> | null>(null);
  const freezeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isFrozen = frozenTrick !== null;

  const prevPhase = useRef(state.phase);
  const prevRound = useRef(state.round);
  const prevBids = useRef<Record<string, any>>(Object.fromEntries(state.players.map(p => [p.id, state.bids[p.id]])));

  // Bid toast
  useEffect(() => {
    for (const player of state.players) {
      if (player.id === state.myPlayerId) continue;
      const prevBid = prevBids.current[player.id];
      const currBid = state.bids[player.id];
      if ((prevBid === null || prevBid === undefined) && currBid !== null && currBid !== undefined) {
        setCpuBidToast({ name: player.name, tag: avatarText(state, player), bid: currBid as number });
        const t = setTimeout(() => setCpuBidToast(null), 2000);
        prevBids.current = Object.fromEntries(state.players.map(p => [p.id, state.bids[p.id]]));
        return () => clearTimeout(t);
      }
    }
    prevBids.current = Object.fromEntries(state.players.map(p => [p.id, state.bids[p.id]]));
  }, [JSON.stringify(state.bids)]);

  // Trick freeze
  const completedTricksCount = state.completedTricks.length;
  const prevCompletedCount = useRef(state.completedTricks.length);
  useEffect(() => {
    const prev = prevCompletedCount.current;
    prevCompletedCount.current = completedTricksCount;
    if (prev === completedTricksCount) return;
    if (completedTricksCount > prev) {
      const done = state.completedTricks[completedTricksCount - 1];
      if (done?.cards.length > 0) {
        const m: Record<string, Card> = {};
        done.cards.forEach(tc => { m[tc.playerId] = tc.card; });
        if (freezeTimerRef.current) clearTimeout(freezeTimerRef.current);
        setFrozenTrick(m);
        freezeTimerRef.current = setTimeout(() => setFrozenTrick(null), 3000);
      }
    }
  }, [completedTricksCount]);

  // Clear freeze when new trick starts
  useEffect(() => {
    if (state.currentTrick.length > 0 && frozenTrick !== null) {
      if (freezeTimerRef.current) clearTimeout(freezeTimerRef.current);
      setFrozenTrick(null);
    }
  }, [state.currentTrick.length]);

  // Dealer splash
  useEffect(() => {
    const phaseChanged = prevPhase.current !== state.phase;
    const roundChanged = prevRound.current !== state.round;
    if (state.phase === 'bidding' && (roundChanged || (phaseChanged && prevPhase.current === 'waiting'))) {
      setShowDealing(true);
      setFrozenTrick(null);
      if (freezeTimerRef.current) clearTimeout(freezeTimerRef.current);
    }
    prevPhase.current = state.phase;
    prevRound.current = state.round;
  }, [state.phase, state.round]);

  // Delay scoring overlay by 2.5s after last trick
  useEffect(() => {
    if (state.phase === 'scoring' || state.phase === 'finished') {
      const t = setTimeout(() => setScoreVisible(true), 2500);
      return () => clearTimeout(t);
    } else {
      setScoreVisible(false);
    }
  }, [state.phase]);

  // Play loss sound when my team misses their bid
  const lossRoundPlayed = useRef(0);
  const gameLossPlayed = useRef(false);
  useEffect(() => {
    if ((state.phase === 'scoring' || state.phase === 'finished') && state.round > lossRoundPlayed.current) {
      const myTeamIdx = state.players.find(p => p.id === state.myPlayerId)?.teamIndex ?? 0;
      const myTeam = state.teamScores[myTeamIdx];
      if (myTeam && myTeam.tricks < myTeam.bids) {
        lossRoundPlayed.current = state.round;
        const audio = new Audio('/sounds/faaa.mp3');
        audio.volume = 0.7;
        audio.play().catch(() => { });
      }
    }
    // Play game-over loss sound for the losing team
    if (state.phase === 'finished' && state.winner !== null && !gameLossPlayed.current) {
      const myTeamIdx = state.players.find(p => p.id === state.myPlayerId)?.teamIndex ?? 0;
      if (myTeamIdx !== state.winner) {
        gameLossPlayed.current = true;
        const audio = new Audio('/sounds/lost.mp3');
        audio.volume = 0.8;
        audio.play().catch(() => { });
      }
    }
  }, [state.phase, state.round]);

  // Size of the table area, kept up to date as the window or panel changes
  const areaRef = useRef<HTMLDivElement>(null);
  const [areaSize, setAreaSize] = useState<{ w: number; h: number } | null>(null);
  useEffect(() => {
    const el = areaRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(([entry]) => {
      const r = entry.contentRect;
      setAreaSize(prev => (prev && prev.w === Math.round(r.width) && prev.h === Math.round(r.height)) ? prev : { w: Math.round(r.width), h: Math.round(r.height) });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const myPlayer = state.players.find(p => p.id === state.myPlayerId)!;
  // Opponents in play order, starting with the player after me (on my left)
  const myIdx = state.players.findIndex(p => p.id === state.myPlayerId);
  const opponents = myIdx < 0
    ? state.players.filter(p => p.id !== state.myPlayerId)
    : state.players.slice(myIdx + 1).concat(state.players.slice(0, myIdx));
  const isMyTurnServer = state.players[state.currentPlayerIndex]?.id === state.myPlayerId;
  const isMyTurn = isMyTurnServer && !isFrozen;

  // Playable cards
  const playableIds = new Set<string>();
  if (isMyTurnServer && state.phase === 'playing') {
    const fakeState = { hands: { [state.myPlayerId]: state.myHand }, currentTrick: state.currentTrick, spadesBroken: state.spadesBroken } as any;
    getPlayableCards(fakeState, state.myPlayerId).forEach(c => playableIds.add(c.id));
  }

  const handleCardClick = (card: Card) => {
    if (!isMyTurn || state.phase !== 'playing') return;
    if (!playableIds.has(card.id)) return;
    if (selectedCard === card.id) { onPlayCard(card.id); setSelectedCard(null); }
    else setSelectedCard(card.id);
  };

  const suitOrder = ['spades', 'hearts', 'diamonds', 'clubs'];
  const rankOrder = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];
  const sortedHand = [...state.myHand].sort((a, b) => {
    const si = suitOrder.indexOf(a.suit) - suitOrder.indexOf(b.suit);
    return si !== 0 ? si : rankOrder.indexOf(a.rank) - rankOrder.indexOf(b.rank);
  });

  const displayCardMap: Record<string, Card> = {};
  if (isFrozen && frozenTrick) Object.entries(frozenTrick).forEach(([pid, card]) => { displayCardMap[pid] = card as Card; });
  else state.currentTrick.forEach(tc => { displayCardMap[tc.playerId] = tc.card; });

  const prevTrickMap = useRef<Record<string, Card>>({});
  useEffect(() => { prevTrickMap.current = { ...displayCardMap }; });

  // ── Responsive sizing ──────────────────────────────────────────────────────
  // Under 760px the player panel becomes a row above the table.
  const narrow = w < 760;
  const panelW = narrow ? 0 : 180;
  const rowH = narrow ? (isMobile ? 64 : 72) : 0;
  const topBarH = narrow ? 50 : 58;
  // Hand area: card height + tip line + room for the selected card to lift
  const cardH = isMobile ? 80 : 100;
  const handAreaH = cardH + (isMobile ? 50 : 60);
  // Table: square that fills available space
  // Space for the table: measured from the table area itself (your panel can
  // wrap onto two lines on phones), with an estimate until the first measure.
  // On phones, keep the bottom-left corner clear for the emoji button.
  const scrollPad = isMobile ? 4 : 12;
  const emojiRoom = isMobile ? 46 : 0;
  const availW = areaSize ? areaSize.w - 2 * scrollPad - (isMobile ? 0 : 16) : w - panelW - (isMobile ? 8 : 40);
  const availH = (areaSize ? areaSize.h - 2 * scrollPad : h - topBarH - rowH - handAreaH - (isMobile ? 8 : 24)) - emojiRoom;
  // Seats spread evenly around the table; the table grows if they'd overlap.
  // Compact seats (no card fan) on phones, or when there are too many players.
  const layout = useMemo(
    () => computeTableLayout(opponents.length, availW, availH, isMobile, isMobile ? 300 : 520),
    [opponents.length, availW, availH, isMobile],
  );
  const compactOpponents = layout.dense;

  // While the finished trick is still shown, outline the card that won it
  const trickWinnerId = isFrozen ? state.completedTricks[state.completedTricks.length - 1]?.winnerId ?? null : null;

  // The top-bar score strip sits between the centred timer and the buttons;
  // with lots of players it won't fit there, so leave it out (Scores still works)
  const miniEntryW = isTeamGame(state) ? 100 : state.teamScores.length <= 4 ? 120 : 78;
  const showMini = state.teamScores.length * miniEntryW <= w / 2 - 90 - 230;

  // Score summary in the top bar: player names in individual mode, team numbers otherwise
  const teamLabel = (i: number) => {
    if (state.config.teamMode === 'individual') {
      const p = state.players.find(pl => pl.teamIndex === i);
      const n = p ? (p.id === state.myPlayerId ? 'You' : p.name) : `P${i + 1}`;
      return n.length > 8 ? n.slice(0, 7) + '…' : n;
    }
    return teamTag(i);
  };

  return (
    <div className="gt">
      {/* Bid announcement */}
      {cpuBidToast && (
        <div className="gt-toast-wrap">
          <div className={`gt-toast${isMobile ? ' compact' : ''}`}>
            <div className="gt-av"><AvText text={cpuBidToast.tag} /></div>
            <div className="who">{cpuBidToast.name} bids</div>
            <div className="num">{cpuBidToast.bid}</div>
          </div>
        </div>
      )}

      {/* Trick freeze banner */}
      {isFrozen && state.phase === 'playing' && !showScore && (
        <div className="gt-freeze" style={{ bottom: isMobile ? handAreaH + 14 : handAreaH + 24 }}>Next trick starting soon…</div>
      )}

      {showDealing && <DealerSplash dealer={state.players[state.dealerIndex]} label={avatarText(state, state.players[state.dealerIndex])} round={state.round} onDone={() => setShowDealing(false)} />}

      {/* ── Top bar ── */}
      <div className="gt-bar" style={{ height: topBarH }}>
        <div className="gt-logo"><span>♠</span>{!isMobile && 'Spades'}</div>
        <div className="gt-meta">
          <span>Round <b>{state.round}</b>/13</span>
          <span className="dealer">Dealer: <b>{state.players[state.dealerIndex]?.name}</b></span>
        </div>
        <div className="gt-sp" />
        <GameTimer roomId={state.id} stopped={state.phase === 'finished'} />
        {!narrow && showMini && (
          <div className="gt-mini" title="Scores">
            {state.teamScores.map((ts, i) => (
              <span key={i}>
                <i style={{ background: TEAM_COLORS[i % TEAM_COLORS.length] }} />
                {(isTeamGame(state) || state.teamScores.length <= 4) && teamLabel(i)}
                <b className={ts.score < 0 ? 'neg' : ''}>{ts.score}</b>
                {ts.bags > 0 && <small>+{ts.bags}B</small>}
              </span>
            ))}
          </div>
        )}
        {narrow && (
          <button type="button" className="gt-btn" onClick={() => setShowRules(true)} aria-label="Rules">
            <BookIcon />
          </button>
        )}
        <button type="button" className={`gt-btn${showScore ? ' on' : ''}`} onClick={() => setShowScore(s => !s)} aria-label="Scores">
          <ScoresIcon />{!isMobile && (showScore ? 'Hide' : 'Scores')}
        </button>
        <button type="button" className="gt-btn leave" onClick={onLeave} aria-label="Leave game">
          ✕{!isMobile && ' Leave'}
        </button>
      </div>

      {/* ── Body ── */}
      <div className="gt-body" style={{ flexDirection: narrow ? 'column' : 'row' }}>
        {myPlayer && <MyPanel player={myPlayer} state={state} isMyTurn={isMyTurn} asRow={narrow} onRules={() => setShowRules(true)} />}

        <div className="gt-main">

          {/* Table area wrapper — overlays position relative to this */}
          <div className="gt-area" ref={areaRef}>

            {/* Scrollable inner area — on desktop, scroll to see opponents above table */}
            <div className="gt-scroll" style={{
              overflow: isMobile ? 'hidden' : 'auto',
              padding: scrollPad,
            }}>
              {/* Room for the row of seats above the table */}
              <div style={{ flexShrink: 0, minHeight: layout.topRoom }} />

              {/* Felt table — pixel size from the seat layout */}
              <div className={`gt-felt${isMobile ? ' compact' : ''}`} style={{ width: layout.w, height: layout.h, marginTop: 'auto', marginBottom: 'auto' }}>
                {opponents.map((player, i) => (
                  <OpponentSeat key={player.id} player={player} state={state} pos={layout.seats[i]} compact={compactOpponents} reaction={reactions[player.id]?.emoji} />
                ))}
                {opponents.map((player, i) => {
                  const card = displayCardMap[player.id];
                  if (!card) return null;
                  const pos = layout.cards[i];
                  return (
                    <div key={player.id} className="gt-slot" style={{ left: pos.x, top: pos.y, transform: 'translate(-50%, -50%)' }}>
                      <TableCard card={card} animKey={`${player.id}-${card.id}`} win={trickWinnerId === player.id} size={layout.cardSize} />
                    </div>
                  );
                })}
                {(() => {
                  const card = displayCardMap[state.myPlayerId];
                  if (!card) return null;
                  return (
                    <div className="gt-slot" style={{ left: layout.me.x, top: layout.me.y, transform: 'translate(-50%, -50%)' }}>
                      <TableCard card={card} animKey={`me-${card.id}`} win={trickWinnerId === state.myPlayerId} size={layout.cardSize} />
                    </div>
                  );
                })()}
                {state.phase === 'playing' && Object.keys(displayCardMap).length === 0 && (
                  <div className={`gt-prompt${isMyTurn ? '' : ' quiet'}${isMobile ? ' compact' : ''}`}>
                    {isMyTurn ? <><b>✦</b> Your turn, play a card</> : `${state.players[state.currentPlayerIndex]?.name}'s turn`}
                  </div>
                )}
              </div>
              {emojiRoom > 0 && <div style={{ flexShrink: 0, minHeight: emojiRoom }} />}
            </div>

            {/* Bidding overlay */}
            {state.phase === 'bidding' && !showDealing && !cpuBidToast && (
              <div className={`gt-overlay${isMobile ? ' compact' : ''}`}>
                <BiddingPanel state={state} onBid={onBid} />
              </div>
            )}

            {/* Scoring overlay */}
            {(state.phase === 'scoring' || state.phase === 'finished') && scoreVisible && (
              <div className={`gt-overlay${isMobile ? ' compact' : ' top'}`}>
                <ScoreBoard state={state} onNextRound={state.phase === 'scoring' ? onNextRound : undefined} />
              </div>
            )}

            {showScore && state.phase === 'playing' && (
              <>
                <div className="gt-catch" style={{ zIndex: 29 }} onClick={() => setShowScore(false)} />
                <div className="gt-scorepop">
                  <ScoreBoard state={state} />
                </div>
              </>
            )}

            {/* Emoji picker button */}
            <div className={`gt-emo${isMobile ? ' compact' : ''}`}>
              <button type="button" className={emojiPickerOpen ? 'on' : ''} onClick={() => setEmojiPickerOpen(v => !v)} aria-label="Send a reaction">😄</button>
              {emojiPickerOpen && (
                <>
                  <div className="gt-catch" style={{ zIndex: 34 }} onClick={() => setEmojiPickerOpen(false)} />
                  <div className="gt-tray">
                    {REACTION_EMOJIS.map(emoji => (
                      <button key={emoji} type="button" onClick={() => { onReaction(emoji); setEmojiPickerOpen(false); }}>{emoji}</button>
                    ))}
                  </div>
                </>
              )}
            </div>

            {/* Self reaction bubble */}
            {reactions[state.myPlayerId] && (
              <div className="gt-react" style={{ top: 'auto', bottom: isMobile ? 10 : 16, zIndex: 35 }}>
                <div style={{ fontSize: isMobile ? 36 : 56 }}>{reactions[state.myPlayerId].emoji}</div>
              </div>
            )}
          </div>

          {/* ── My Hand ── */}
          <div className={`gt-hand${isMobile ? ' compact' : ''}`}>
            <p className={`gt-tip${isMyTurn && state.phase === 'playing' ? ' go' : ''}`}>
              {isMyTurn && state.phase === 'playing'
                ? <><b>✦</b> {isMobile ? 'Tap once to select · tap again to play' : 'Click once to select · click again to play'}</>
                : state.phase === 'playing'
                  ? `Waiting for ${state.players[state.currentPlayerIndex]?.name}…`
                  : ''}
            </p>
            <div className="gt-handrow" style={{ minHeight: cardH + (isMobile ? 20 : 24) }}>
              {sortedHand.map((card, i) => {
                const isDisabled = state.phase === 'playing' ? (isMyTurnServer ? !playableIds.has(card.id) : true) : false;
                return (
                  <div key={card.id} style={{ animationDelay: `${i * 18}ms` }}>
                    <CardComponent card={card} size={isMobile ? 'handSm' : 'hand'} selected={selectedCard === card.id} disabled={isDisabled} onClick={() => handleCardClick(card)} />
                  </div>
                );
              })}
            </div>
          </div>

        </div>
      </div>

      <RulesModal open={showRules} onClose={() => setShowRules(false)} />
    </div>
  );
}
