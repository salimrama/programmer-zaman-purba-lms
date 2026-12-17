export interface StackedCardsProps {
  eyebrow: string;
  title: string;
  meta?: string;
  ariaLabel: string;
  variant?: "catalog" | "package";
}

export function StackedCards({
  eyebrow,
  title,
  meta,
  ariaLabel,
  variant = "catalog",
}: StackedCardsProps) {
  return (
    <div
      role="img"
      aria-label={ariaLabel}
      className="relative mx-auto h-44 w-full max-w-[260px] shrink-0"
    >
      <div
        aria-hidden="true"
        className="absolute left-10 top-0 h-28 w-44 -rotate-6 rounded-xl border-[1.5px] border-ink bg-purple sm:w-48"
      />
      <div
        aria-hidden="true"
        className={
          variant === "package"
            ? "absolute right-4 top-4 h-28 w-44 rotate-6 rounded-xl border-[1.5px] border-ink bg-lime sm:w-48"
            : "absolute left-9 top-3 h-28 w-44 rotate-1 rounded-xl border-[1.5px] border-ink bg-lime sm:w-48"
        }
      />
      <div
        aria-hidden="true"
        className="absolute left-2 top-10 w-56 -rotate-3 rounded-xl border-[1.5px] border-ink bg-coral p-4 shadow-hard"
      >
        <p className="font-serif text-[11px] font-semibold tracking-tight text-ink">
          {eyebrow}
        </p>
        <p className="mt-1 font-serif text-2xl font-semibold leading-tight tracking-tight text-ink">
          {title}
        </p>
        {meta ? (
          <p className="mt-2 border-t border-ink/30 pt-1.5 text-[10px] font-semibold uppercase tracking-[0.06em] text-ink">
            {meta}
          </p>
        ) : null}
      </div>
    </div>
  );
}
