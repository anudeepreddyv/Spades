const TOKEN = process.env.TELEGRAM_BOT_TOKEN;
const CHAT_ID = process.env.TELEGRAM_CHAT_ID;

// Names to ignore, e.g. "Anudeep", so you don't get pinged when you're just testing
const IGNORE = (process.env.NOTIFY_IGNORE_NAMES ?? '')
  .split(',')
  .map(s => s.trim().toLowerCase())
  .filter(Boolean);

export function isOnlyIgnoredPlayers(names: string[]): boolean {
  return names.length > 0 && names.every(n => IGNORE.includes(n.trim().toLowerCase()));
}

export async function notify(text: string): Promise<void> {
  if (!TOKEN || !CHAT_ID) return; // silently disabled when env vars aren't set (e.g. local dev)

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch(`https://api.telegram.org/bot${TOKEN}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: CHAT_ID, text, disable_web_page_preview: true }),
      signal: controller.signal,
    });
    if (!res.ok) console.error('notify failed:', res.status, await res.text());
  } catch (err) {
    console.error('notify error:', err); // never crash the game over a notification
  } finally {
    clearTimeout(timer);
  }
}