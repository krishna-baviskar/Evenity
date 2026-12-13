export function TmdbAttribution({ className = '' }: { className?: string }) {
  const classes = className
    ? `tmdb-attribution ${className}`
    : 'tmdb-attribution';

  return (
    <div className={classes}>
      <img
        src="/attribution/tmdb-logo.svg"
        alt="TMDB"
        className="tmdb-attribution-logo"
        width={92}
        height={12}
        loading="lazy"
      />
      <span>
        This product uses the TMDB API but is not endorsed or certified by TMDB.
        Demonstration venues, showtimes, pricing and ticket inventory are
        simulated.
      </span>
    </div>
  );
}
