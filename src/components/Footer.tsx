export default function Footer() {
  return (
    <footer className="relative overflow-hidden">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/footer-cutout.webp"
        alt=""
        aria-hidden
        className="animate-breathe mx-auto block h-auto w-full max-w-[920px] select-none"
        style={{
          WebkitMaskImage: "linear-gradient(to bottom, transparent 0%, black 30%, black 72%, transparent 100%)",
          maskImage: "linear-gradient(to bottom, transparent 0%, black 30%, black 72%, transparent 100%)",
        }}
        loading="lazy"
      />
    </footer>
  );
}
