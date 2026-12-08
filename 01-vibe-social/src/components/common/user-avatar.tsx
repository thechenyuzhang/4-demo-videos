import { cn } from "@/lib/utils";

/** Avatar with a candy ring option; plain <img> so it works in server and client components. */
export function UserAvatar({
  src,
  name,
  size = 40,
  ring = false,
  className,
}: {
  src?: string | null;
  name: string;
  size?: number;
  ring?: boolean;
  className?: string;
}) {
  return (
    <span
      className={cn("relative inline-flex shrink-0 rounded-full", ring && "bg-candy p-[2px]", className)}
      style={{ width: size, height: size }}
    >
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={src}
          alt={name}
          width={size}
          height={size}
          className={cn("size-full rounded-full object-cover bg-muted", ring && "border-2 border-white")}
          loading="lazy"
          decoding="async"
        />
      ) : (
        <span className="flex size-full items-center justify-center rounded-full bg-candy text-white font-display font-bold" style={{ fontSize: size * 0.42 }}>
          {name.slice(0, 1)}
        </span>
      )}
    </span>
  );
}
