/** Haven day/night backdrop layers (see .home-bg/.home-bg-day in
 *  globals.css): the night layer stays opaque underneath and the day
 *  layer crossfades on theme via its opacity transition. `fixed` pins
 *  the layers to the viewport for long scrolling pages. */
export default function PageBackdrop({ fixed = false }: { fixed?: boolean }) {
  const pos = fixed ? "fixed inset-0 -z-10" : "absolute inset-0";
  return (
    <>
      <div aria-hidden className={`home-bg pointer-events-none ${pos}`}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/badges/haven_dark.jpeg"
          alt=""
          className="pixelated h-full w-full select-none object-cover object-center opacity-45"
          style={{
            WebkitMaskImage: "linear-gradient(to right, transparent 0%, black 35%)",
            maskImage: "linear-gradient(to right, transparent 0%, black 35%)",
          }}
        />
      </div>
      <div aria-hidden className={`home-bg-day pointer-events-none ${pos}`}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/badges/haven_light.jpeg"
          alt=""
          className="pixelated h-full w-full select-none object-cover object-center opacity-90"
          style={{
            WebkitMaskImage: "linear-gradient(to right, transparent 0%, black 35%)",
            maskImage: "linear-gradient(to right, transparent 0%, black 35%)",
          }}
        />
      </div>
    </>
  );
}
