// Serves pre-generated WebP variants with responsive sizes and a JPEG/PNG fallback.
// Reserve dimensions via width/height to prevent layout shift.
interface Props {
  /** Base path of the generated variants, e.g. "/images/hero-trio" (without -640.webp). */
  base: string;
  /** Imported original asset URL used as fallback. */
  fallback: string;
  alt: string;
  width: number;
  height: number;
  priority?: boolean;
  sizes?: string;
  className?: string;
}

export function ResponsiveImage({
  base,
  fallback,
  alt,
  width,
  height,
  priority = false,
  sizes = "(max-width: 768px) 100vw, 50vw",
  className,
}: Props) {
  return (
    <picture className="contents">
      <source type="image/webp" srcSet={`${base}-640.webp 640w, ${base}-1200.webp 1200w`} sizes={sizes} />
      <img
        src={fallback}
        alt={alt}
        width={width}
        height={height}
        loading={priority ? "eager" : "lazy"}
        decoding="async"
        fetchPriority={priority ? "high" : "auto"}
        className={className}
      />
    </picture>
  );
}
