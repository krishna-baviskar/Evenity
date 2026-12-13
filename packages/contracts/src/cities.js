export const cityAliases = {
  Bombay: 'Mumbai',
  Bangalore: 'Bengaluru',
  Poona: 'Pune',
  Gurgaon: 'Gurugram',
  Delhi: 'Delhi-NCR',
  'New Delhi': 'Delhi-NCR',
};

export function canonicalCity(name) {
  const input = name.trim();
  const normalized = input.toLowerCase();
  for (const [alias, canonical] of Object.entries(cityAliases)) {
    if (
      alias.toLowerCase() === normalized ||
      canonical.toLowerCase() === normalized
    )
      return canonical;
  }
  return input;
}

export function citySpellings(name) {
  const canonical = canonicalCity(name);
  return [
    canonical,
    ...Object.keys(cityAliases).filter(
      (alias) => cityAliases[alias] === canonical,
    ),
  ];
}
