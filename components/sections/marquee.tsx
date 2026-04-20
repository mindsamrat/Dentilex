const partners = [
  "HDFC",
  "NoBroker",
  "99acres",
  "MagicBricks",
  "Housing.com",
  "SBI Realty",
  "Square Yards",
  "Anarock",
];

export function Marquee() {
  return (
    <section
      aria-label="Partners"
      className="relative border-y border-border/60 bg-background/40 py-10"
    >
      <div className="container">
        <p className="mb-6 text-center text-xs uppercase tracking-[0.3em] text-muted-foreground">
          Data partners and integrations
        </p>
        <div className="relative overflow-hidden">
          <div className="pointer-events-none absolute inset-y-0 left-0 z-10 w-24 bg-gradient-to-r from-background to-transparent" />
          <div className="pointer-events-none absolute inset-y-0 right-0 z-10 w-24 bg-gradient-to-l from-background to-transparent" />
          <div className="marquee-track flex w-max gap-16 opacity-80">
            {[...partners, ...partners].map((p, i) => (
              <span
                key={i}
                className="text-2xl font-semibold tracking-tight text-muted-foreground/90 transition-colors hover:text-foreground"
              >
                {p}
              </span>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
