export default function Footer() {
  return (
    <footer className="relative overflow-hidden border-t border-line">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/footer-bg.webp"
        alt=""
        aria-hidden
        className="absolute inset-0 h-full w-full object-cover object-[center_30%]"
        loading="lazy"
      />
      <div className="absolute inset-0 bg-black/60" />
      <div className="relative px-6 py-12 text-center">
        <p className="font-display text-2xl tracking-wide">
          NOTTENZ<span className="text-valorant">.</span>
        </p>
        <p className="text-[11px] tracking-[0.3em] text-zinc-300 mt-1.5">THINK YOU&apos;RE HIM? PROVE IT.</p>
      </div>
    </footer>
  );
}
