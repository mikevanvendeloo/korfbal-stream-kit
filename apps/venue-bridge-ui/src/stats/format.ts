/** "20:03": a moment as the venue sees it, Europe/Amsterdam (never the zone of the device) */
export function formatTime(iso: string): string {
  return new Date(iso).toLocaleTimeString('nl-NL', {timeZone: 'Europe/Amsterdam', hour: '2-digit', minute: '2-digit'});
}
