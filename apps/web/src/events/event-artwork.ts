// Editorial category illustrations. Event identities, prices and schedules come from the API.
export function eventArtwork(category: string) {
  if (/cinema|imax|screening|movie|film/i.test(category))
    return '/programme/cinema.jpg';
  if (/theat|drama|opera|musical|comedy/i.test(category))
    return '/programme/theatre.jpg';
  if (/dance|ballet|performing/i.test(category)) return '/programme/dance.jpg';
  if (/concert|music|festival/i.test(category)) return '/programme/concert.jpg';
  if (/conference|summit|talk/i.test(category))
    return '/programme/conference.jpg';
  return '/cinema/fog-crossing.webp';
}
