import React from 'react';
import { PublicGameState, TOTAL_ROUNDS } from '@spades/shared';
import { useScreenSize } from '../hooks/useScreenSize';
import { isTeamGame, scoreLabel, teamTag } from '../lib/teams';
import './panels.css';

interface ScoreBoardProps {
  state: PublicGameState;
  onNextRound?: () => void;
}

const TEAM_COLORS = ['#93c5fd', '#fca5a5', '#86efac', '#fde68a', '#c4b5fd', '#f9a8d4', '#6ee7b7'];
const ME_COLOR = 'var(--accent)';


function getShortName(name: string, max: number): string {
  return name.length > max ? name.slice(0, max - 1) + '…' : name;
}

const TrophyIcon = () => (
  <svg className="sb-mark" viewBox="0 0 64 64" aria-hidden="true">
    <path d="M18 8h28v14c0 9-6 16-14 16s-14-7-14-16z" style={{ fill: 'var(--accent)' }} />
    <path d="M18 13H9c0 9 4 14 11 15M46 13h9c0 9-4 14-11 15" fill="none" style={{ stroke: 'var(--accent)' }} strokeWidth="4" strokeLinecap="round" />
    <path d="M24 14c0 6 2 10 5 12" style={{ stroke: 'color-mix(in srgb, var(--accent) 30%, #fff)' }} strokeWidth="3" strokeLinecap="round" opacity=".7" />
    <rect x="28" y="37" width="8" height="10" style={{ fill: 'var(--ink)' }} />
    <rect x="19" y="47" width="26" height="8" rx="3" style={{ fill: 'var(--ink)' }} />
  </svg>
);

const SpadeMark = () => (
  <svg className="sb-mark" viewBox="0 0 64 64" aria-hidden="true">
    <path d="M32 4C42 17 56 25 56 38a11 11 0 0 1-19 7.5c1 7 3.5 11 8 14H19c4.5-3 7-7 8-14A11 11 0 0 1 8 38C8 25 22 17 32 4z" style={{ fill: 'var(--ink)' }} />
  </svg>
);

const signed = (n: number) => `${n >= 0 ? '+' : ''}${n}`;

// ── Round History Table ───────────────────────────────────────────────────────
function RoundHistoryTable({ state, compact }: { state: PublicGameState; compact: boolean }) {
  const myTeamIdx = state.players.find(p => p.id === state.myPlayerId)?.teamIndex ?? 0;

  // Use roundHistory if available, otherwise fall back to roundScores
  const hasHistory = (state.teamScores[0]?.roundHistory?.length ?? 0) > 0;
  const roundCount = hasHistory
    ? state.teamScores[0].roundHistory.length
    : (state.teamScores[0]?.roundScores?.length ?? 0);

  if (roundCount === 0) {
    return <div className="sb-tablewrap"><div className="sb-empty">No rounds completed yet</div></div>;
  }

  const teamCount = state.teamScores.length;

  return (
    <div className="sb-tablewrap">
      <table style={{ minWidth: teamCount > 2 ? 320 : undefined }}>
        <thead>
          <tr>
            <th className="rn">R#</th>
            {state.teamScores.map((_, ti) => {
              const color = ti === myTeamIdx ? ME_COLOR : TEAM_COLORS[ti % TEAM_COLORS.length];
              // Team games: "Team 1" ("T1" on phones). Individual: the player's name.
              const name = isTeamGame(state)
                ? (compact ? teamTag(ti) : scoreLabel(state, ti))
                : getShortName(scoreLabel(state, ti), compact ? 4 : 8);
              return (
                <React.Fragment key={ti}>
                  <th className="grp" style={{ color }}>{name}<br />B/W</th>
                  <th style={{ color }}>Score</th>
                </React.Fragment>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {Array.from({ length: roundCount }, (_, rIdx) => (
            <tr key={rIdx}>
              <td className="rn">{rIdx + 1}</td>
              {state.teamScores.map((ts, ti) => {
                const h = hasHistory ? ts.roundHistory?.[rIdx] : null;
                const fallbackDelta = !hasHistory ? (ts.roundScores?.[rIdx] ?? null) : null;
                if (!h && fallbackDelta === null) {
                  return <React.Fragment key={ti}><td className="grp dash">-</td><td className="dash">-</td></React.Fragment>;
                }

                if (h) {
                  // Compute pure round score from bids/tricks (not h.scoreDelta which includes bag penalties)
                  const madeBid = h.tricks >= h.bids;
                  const pureScore = madeBid ? h.bids * 10 : -(h.bids * 10);
                  const bagsEarned = madeBid ? h.tricks - h.bids : 0;
                  return (
                    <React.Fragment key={ti}>
                      <td className="grp">
                        <span>{h.bids}</span>
                        <span className="slash">/</span>
                        <span className={madeBid ? 'pos' : 'neg'}>{h.tricks}</span>
                      </td>
                      <td>
                        <span className={pureScore >= 0 ? 'pos' : 'neg'}>{signed(pureScore)}</span>
                        {bagsEarned > 0 && <span className="bag">+{bagsEarned}B</span>}
                      </td>
                    </React.Fragment>
                  );
                }

                // Fallback: only have score delta from roundScores
                return (
                  <React.Fragment key={ti}>
                    <td className="grp dash">-</td>
                    <td><span className={fallbackDelta! >= 0 ? 'pos' : 'neg'}>{signed(fallbackDelta!)}</span></td>
                  </React.Fragment>
                );
              })}
            </tr>
          ))}
          {/* Totals row */}
          <tr className="total">
            <td className="rn">∑</td>
            {state.teamScores.map((ts, ti) => (
              <React.Fragment key={ti}>
                <td className="grp">{ts.bags > 0 && <span className="bag">{ts.bags}B</span>}</td>
                <td className={`sum${ts.score < 0 ? ' neg' : ''}`} style={ts.score < 0 ? undefined : { color: ti === myTeamIdx ? ME_COLOR : TEAM_COLORS[ti % TEAM_COLORS.length] }}>
                  {ts.score}
                </td>
              </React.Fragment>
            ))}
          </tr>
        </tbody>
      </table>
    </div>
  );
}

export function ScoreBoard({ state, onNextRound }: ScoreBoardProps) {
  const isFinished = state.phase === 'finished';
  const myTeamIdx = state.players.find(p => p.id === state.myPlayerId)?.teamIndex ?? 0;
  const iAmWinner = state.winner === myTeamIdx;
  const roundsLeft = TOTAL_ROUNDS - state.round;
  const { isMobile } = useScreenSize();
  const compact = isMobile;

  // ── FINISHED SCREEN ──────────────────────────────────────────────────────────
  if (isFinished) {
    return (
      <div className={`sb${compact ? ' compact' : ''}`}>
        <div className="sb-head">
          {iAmWinner ? <TrophyIcon /> : <SpadeMark />}
          <h3>Final results</h3>
          <p>All 13 rounds played</p>
        </div>

        {/* Winner */}
        {state.winner !== null && (
          <div className={`sb-win${iAmWinner ? ' mine' : ''}`} style={{ color: iAmWinner ? ME_COLOR : TEAM_COLORS[state.winner] }}>
            {scoreLabel(state, state.winner)} wins!
          </div>
        )}

        {/* Full round history table */}
        <RoundHistoryTable state={state} compact={compact} />

        <div className="sb-foot">Thanks for playing! Refresh to start a new game.</div>
      </div>
    );
  }

  // ── ROUND COMPLETE SCREEN — with history table ──────────────────────────────
  // If no onNextRound, this is the inline score popup during gameplay
  const isInlinePopup = !onNextRound && state.phase === 'playing';

  return (
    <div className={`sb${compact ? ' compact' : ''}${isInlinePopup ? ' popup' : ''}`}>
      {/* Header */}
      <div className="sb-head">
        <h3>{isInlinePopup ? 'Score history' : `Round ${state.round} complete`}</h3>
        {!isInlinePopup && <p>{roundsLeft} round{roundsLeft !== 1 ? 's' : ''} remaining</p>}
      </div>

      {/* Current round result (only for round-complete overlay) */}
      {!isInlinePopup && (
        <div className="sb-results">
          {state.teamScores.map((ts, ti) => {
            const isMe = ti === myTeamIdx;
            const madeBid = ts.tricks >= ts.bids;
            const bidScore = madeBid ? ts.bids * 10 : -(ts.bids * 10);
            const bagsThisRound = madeBid ? ts.tricks - ts.bids : 0;

            return (
              <div key={ti} className={`sb-res${isMe ? ' me' : ''}`}>
                <div>
                  <div className="name" style={{ color: isMe ? undefined : TEAM_COLORS[ti % TEAM_COLORS.length] }}>
                    {scoreLabel(state, ti)}
                    {isMe && <span className="sb-you">You</span>}
                  </div>
                  <div className="bw">Bid {ts.bids} · Won {ts.tricks}</div>
                </div>
                <div className={`delta ${bidScore >= 0 ? 'pos' : 'neg'}`}>
                  {signed(bidScore)}
                  {bagsThisRound > 0 && <span className="bag">+{bagsThisRound}B</span>}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Full round history table */}
      <RoundHistoryTable state={state} compact={compact} />

      {/* Next round button */}
      {onNextRound && (
        <button type="button" className="sb-cta" onClick={onNextRound}>
          Round {state.round + 1} → Deal {state.round + 1} cards
        </button>
      )}
    </div>
  );
}
