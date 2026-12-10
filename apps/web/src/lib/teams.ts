import type { Player, PublicGameState } from '@spades/shared';

// Display helpers for team games. The engine already keeps one score per team
// (teamScores[teamIndex]); these only decide how teams and players are labelled.

export function isTeamGame(state: PublicGameState): boolean {
  return state.config.teamMode !== 'individual';
}

/** "T1", "T2", ... */
export function teamTag(teamIndex: number): string {
  return `T${teamIndex + 1}`;
}

/** "Team 1", "Team 2", ... */
export function teamName(teamIndex: number): string {
  return `Team ${teamIndex + 1}`;
}

/** What goes inside a player's avatar circle: the team tag in team games,
 *  "C1", "C2", ... for numbered CPUs, otherwise the first letter of the name. */
export function avatarText(state: PublicGameState, player?: Player): string {
  if (!player) return '?';
  if (isTeamGame(state)) return teamTag(player.teamIndex);
  // Numbered CPUs ("CPU 1", "CPU 2", ...) would all show "C", so show "C1", "C2", ...
  const cpu = /^CPU (\d+)$/.exec(player.name ?? '');
  if (cpu) return `C${cpu[1]}`;
  return player.name?.[0]?.toUpperCase() ?? '?';
}

/** Label for a score entry: the team name in team games, otherwise the
 *  name of the player who owns that entry. */
export function scoreLabel(state: PublicGameState, teamIndex: number): string {
  if (isTeamGame(state)) return teamName(teamIndex);
  return state.players.find(p => p.teamIndex === teamIndex)?.name || `Player ${teamIndex + 1}`;
}
