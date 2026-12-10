// Remembers when this browser entered its current room, so the in-game timer
// keeps counting across page refreshes. Stored per browser (localStorage).

const KEY = 'spades_room_start';

/** Record the entry time, but only the first time we see this room. */
export function markRoomStart(roomId: string): void {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (saved?.roomId === roomId) return;
    localStorage.setItem(KEY, JSON.stringify({ roomId, t: Date.now() }));
  } catch { /* storage unavailable: the timer falls back to when the table opened */ }
}

/** The entry time for this room, or null if unknown. */
export function getRoomStart(roomId: string): number | null {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || 'null');
    return saved?.roomId === roomId && typeof saved.t === 'number' ? saved.t : null;
  } catch {
    return null;
  }
}

export function clearRoomStart(): void {
  try { localStorage.removeItem(KEY); } catch { /* ignore */ }
}
