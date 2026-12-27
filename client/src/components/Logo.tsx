export function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <div className="flex items-center gap-2.5 select-none">
      <div className="relative flex h-9 w-9 items-center justify-center rounded-xl bg-[#00E676]/12 border border-[#00E676]/30 shadow-[0_0_20px_rgba(0,230,118,0.15)]">
        <svg
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
          className="text-[#00E676]"
        >
          <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="1.8" />
          <path
            d="M7.5 6.5C10.2 9.2 10.2 14.8 7.5 17.5"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeDasharray="2 2.2"
          />
          <path
            d="M16.5 6.5C13.8 9.2 13.8 14.8 16.5 17.5"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeDasharray="2 2.2"
          />
        </svg>
        <span className="absolute -top-0.5 -right-0.5 h-2.5 w-2.5 rounded-full bg-[#00E676] ring-2 ring-[#090B0E]" />
      </div>
      {!compact && (
        <div className="flex flex-col leading-none">
          <span className="text-base font-extrabold tracking-tight text-[#F4F6F8]">
            Krikbuzz<span className="text-[#00E676]">Live</span>
          </span>
          <span className="text-[10px] font-medium uppercase tracking-[0.18em] text-[#94A3B8]">
            Match Centre
          </span>
        </div>
      )}
    </div>
  );
}
