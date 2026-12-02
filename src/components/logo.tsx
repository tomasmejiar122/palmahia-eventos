export function Logo({ sub = "EVENTOS", className = "" }: { sub?: string; className?: string }) {
  return (
    <div className={`inline-flex flex-col items-center leading-none ${className}`}>
      <span className="font-logo text-[1.9em] -rotate-3 text-white">Palmahía</span>
      <span className="-mt-[0.15em] border-t border-white/70 px-1 pt-[0.15em] text-[0.42em] tracking-[0.35em] text-white/90">
        {sub}
      </span>
    </div>
  );
}
