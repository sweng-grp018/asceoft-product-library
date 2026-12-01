import Image from "next/image";
import Link from "next/link";

export function Brand({
  href = "/dashboard",
  inverse = false,
}: {
  href?: string;
  inverse?: boolean;
}) {
  return (
    <Link
      href={href}
      aria-label="Lensistry home"
      className="inline-flex w-fit min-w-0 items-center"
    >
      {!inverse && (
        <Image
          src="/images/lensistry-logo.png"
          alt=""
          width={160}
          height={53}
          className="h-auto w-32 object-contain sm:w-40 dark:hidden"
        />
      )}
      <Image
        src={inverse ? "/images/lensistry-logo-inverse.webp" : "/images/lensistry-logo.webp"}
        alt=""
        width={160}
        height={53}
        unoptimized
        className="h-9 w-40 object-cover"
      />
    </Link>
  );
}
