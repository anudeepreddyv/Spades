import { useEffect, useRef, useState } from 'react';
import { applyRandomTheme } from '../lib/theme';
import './themeblob.css';

// Wobbly rainbow button, fixed top-right on the lobby and waiting room.
// Each click switches to a random theme and shows "Theme: <name>" briefly.
export function ThemeBlob() {
  const [toast, setToast] = useState<string | null>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>();

  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  const onClick = () => {
    const theme = applyRandomTheme();

    // Restart the one-turn spin (CSS turns it off for reduced motion)
    const el = btn.current;
    if (el) { el.classList.remove('spin'); void el.offsetWidth; el.classList.add('spin'); }

    setToast(`Theme: ${theme.name}`);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setToast(null), 1600);
  };

  return (
    <div className="tb">
      <button
        ref={btn}
        type="button"
        className="tb-blob"
        onClick={onClick}
        onAnimationEnd={e => { if (e.animationName === 'tb-spin') e.currentTarget.classList.remove('spin'); }}
        aria-label="Change colour theme"
        title="Change colour theme"
      >
        <span className="tb-hole" />
      </button>
      <div className={`tb-toast${toast ? ' show' : ''}`} role="status" aria-live="polite">{toast}</div>
    </div>
  );
}
