import CompareForm from "@/components/CompareForm";
import ThemeToggle from "@/components/ThemeToggle";

export default function HomePage() {
  return (
    <main className="relative min-h-screen flex flex-col overflow-hidden">
      <div className="absolute right-4 top-4 z-20">
        <ThemeToggle />
      </div>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/footer-art.jpg"
        alt=""
        aria-hidden
        className="pointer-events-none absolute inset-0 h-full w-full select-none object-cover object-[68%_center] sm:object-[82%_center] opacity-30"
        style={{
          WebkitMaskImage: "linear-gradient(to right, transparent 0%, black 45%)",
          maskImage: "linear-gradient(to right, transparent 0%, black 45%)",
        }}
      />
      <section className="relative flex-1 flex flex-col items-center justify-center px-6 py-16 text-center">
        <div className="relative z-10 flex w-full max-w-xl flex-col items-center">
          <h1 className="w-full font-display leading-[1.5] text-[16px] sm:text-4xl md:text-5xl mb-10">
            THINK YOU&apos;RE HIM?
            <br />
            <span className="text-pix">PROVE IT.</span>
          </h1>
          <CompareForm />
        </div>
      </section>
    </main>
  );
}
