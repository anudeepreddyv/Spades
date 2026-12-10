import React from 'react';
import ReactDOM from 'react-dom/client';
import { Analytics, type BeforeSendEvent } from '@vercel/analytics/react';
import App from './App';
import './index.css';

// ── Private visitor analytics (Vercel Web Analytics) ─────────────────────────
// Stats are only visible in the Vercel dashboard; nothing shows in the game.
//
// Opt-out for my own devices: open spades.anudeep.space/?me once per browser.
// That sets localStorage "va-disable" and removes "?me" from the address bar.
// From then on, beforeSend drops every analytics event from that browser.

const OPT_OUT_KEY = 'va-disable';

try {
  const url = new URL(window.location.href);
  if (url.searchParams.has('me')) {
    localStorage.setItem(OPT_OUT_KEY, '1');
    url.searchParams.delete('me');
    window.history.replaceState(window.history.state, '', url.pathname + url.search + url.hash);
  }
} catch {
  // localStorage can be unavailable (e.g. some private-browsing modes); ignore
}

function beforeSend(event: BeforeSendEvent): BeforeSendEvent | null {
  try {
    if (localStorage.getItem(OPT_OUT_KEY)) return null;
  } catch {
    // If storage can't be read, send the event as normal
  }
  return event;
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
    <Analytics beforeSend={beforeSend} />
  </React.StrictMode>
);