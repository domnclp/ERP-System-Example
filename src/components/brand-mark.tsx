import fs from "node:fs";
import path from "node:path";
import Image from "next/image";

const LOGO_FILES = ["logo.svg", "logo.png", "logo.webp", "logo.jpg"];

// Uses the real logo once it's dropped into public/, a wordmark until then.
function findLogo() {
  const dir = path.join(process.cwd(), "public");
  return LOGO_FILES.find((file) => fs.existsSync(path.join(dir, file)));
}

export function BrandMark({
  size = 56,
  tone = "light",
  className = "",
}: {
  size?: number;
  /** Placeholder tile colour: light sits on navy, dark on white, brand is the brick red. */
  tone?: "light" | "dark" | "brand";
  className?: string;
}) {
  const logo = findLogo();

  if (logo) {
    return (
      <Image
        src={`/${logo}`}
        alt="Acme Enterprises logo"
        width={size}
        height={size}
        priority
        className={`rounded-md object-contain ${className}`}
        style={{ width: size, height: size }}
      />
    );
  }

  return (
    <span
      aria-hidden="true"
      className={`flex shrink-0 items-center justify-center rounded-md font-bold tracking-tight ${
        tone === "brand"
          ? "bg-brand-brick text-on-navy"
          : tone === "dark"
            ? "bg-brand-navy text-on-navy"
            : "bg-white text-brand-navy"
      } ${className}`}
      style={{ width: size, height: size, fontSize: size * 0.36 }}
    >
      ae
    </span>
  );
}
