/** A recorded try-on with the label every try-on carries. */
export function TryOnImage({ src, title }: { src: string; title: string }) {
  return (
    <div className="relative overflow-hidden rounded-xl">
      {/* Not next/image: it re-encodes, and Clothsy's bytes must stay unmodified to keep their AI label. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt={`The demo shopper wearing ${title} (AI-generated preview)`} className="block w-full" />
      <span className="absolute inset-x-0 bottom-0 bg-ink/75 px-2 py-1 text-[11px] font-semibold text-white">
        AI-generated preview
      </span>
    </div>
  );
}
