import CompareForm from "@/components/CompareForm";
import Footer from "@/components/Footer";

export default function HomePage() {
  return (
    <main className="min-h-screen flex flex-col">
      <section className="flex-1 flex flex-col items-center justify-center px-6 py-16 text-center">
        <p className="text-valorant font-bold tracking-[0.35em] text-sm mb-4">THE EGO CHECK</p>
        <h1 className="font-display leading-[0.9] text-6xl sm:text-8xl mb-10">
          THINK YOU&apos;RE HIM?
          <br />
          <span className="text-valorant">PROVE IT.</span>
        </h1>
        <CompareForm />
      </section>
      <Footer />
    </main>
  );
}
