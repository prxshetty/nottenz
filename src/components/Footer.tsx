export default function Footer() {
  return (
    <footer className="relative border-t-[3px] border-line">
      <p className="px-4 py-4 text-center font-pixel text-base sm:text-lg tracking-[0.25em] text-zinc-500">
        NOTTENZ<span className="text-valorant">.</span>
      </p>
      <a
        href="https://x.com/pnxshy"
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Pranam Shetty on X (@pnxshy)"
        title="X @pnxshy"
        className="absolute right-4 top-1/2 -translate-y-1/2 text-zinc-400 transition-colors hover:text-pix"
      >
        <svg viewBox="0 0 24 24" fill="currentColor" className="h-4 w-4 sm:h-5 sm:w-5" aria-hidden>
          <path d="M18.901 1.153h3.68l-8.04 9.19L24 22.846h-7.406l-5.8-7.584-6.638 7.584H.474l8.6-9.83L0 1.154h7.594l5.243 6.932ZM17.61 20.644h2.039L6.486 3.24H4.298Z" />
        </svg>
      </a>
    </footer>
  );
}
