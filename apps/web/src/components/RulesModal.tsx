import React, { useEffect, useRef } from 'react';
import './rules.css';

// The "How to play" popup. Used on the lobby and inside the game.

export const BookIcon = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M4 4.5C4 3.7 4.7 3 5.5 3H11v16H5.5c-.8 0-1.5.7-1.5 1.5z" style={{ fill: 'var(--accent)' }} />
    <path d="M20 4.5c0-.8-.7-1.5-1.5-1.5H13v16h5.5c.8 0 1.5.7 1.5 1.5z" style={{ fill: 'var(--accent)' }} opacity=".75" />
    <path d="M6.5 7h3M6.5 10h3M14.5 7h3M14.5 10h3" style={{ stroke: 'var(--bg)' }} strokeWidth="1.3" strokeLinecap="round" />
  </svg>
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
  { icon: '13', title: '13 rounds', body: 'Round 1: 1 card each, up to 13 cards each in round 13. More than 4 players adds a deck for every 4 extra players. If two identical cards meet in a trick, the one played first wins.' },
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

export function RulesModal({ open, onClose }: { open: boolean; onClose: () => void }) {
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
      className="rm"
      aria-labelledby="rm-title"
      onClick={e => { if (e.target === e.currentTarget) onClose(); }} // backdrop click
    >
      <button className="rm-x" type="button" aria-label="Close rules" onClick={onClose}>✕</button>
      <div className="rm-body">
        <div className="rm-head">
          <span className="rm-sp">♠</span>
          <h2 id="rm-title">How to play Spades</h2>
        </div>
        <div className="rm-list">
          {RULES.map(r => (
            <section key={r.title}>
              <span className="rm-icon">{r.icon}</span>
              <div><h3>{r.title}</h3><p>{r.body}</p></div>
            </section>
          ))}
        </div>
        <div className="rm-qref">
          <h3>Quick reference</h3>
          <dl>
            {QUICK_REF.map(([rule, pts, pos]) => (
              <div key={rule}><dt>{rule}</dt><dd className={pos ? 'rm-pos' : 'rm-neg'}>{pts}</dd></div>
            ))}
          </dl>
        </div>
      </div>
      <div className="rm-foot">
        <button className="rm-cta" type="button" onClick={onClose}>Got it, let's play!</button>
      </div>
    </dialog>
  );
}
