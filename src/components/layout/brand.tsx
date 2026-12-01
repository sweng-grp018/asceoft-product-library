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
      className="inline-flex w-32 max-w-full min-w-0 items-center sm:w-40"
    >
      {!inverse && (
        <Image
          src="/images/lensistry-logo.webp"
          alt=""
          width={640}
          height={214}
          unoptimized
          className="h-auto w-full dark:hidden"
        />
      )}
      <Image
        src="/images/lensistry-logo-inverse.webp"
        alt=""
        width={640}
        height={214}
        unoptimized
        className={inverse ? "h-auto w-full" : "hidden h-auto w-full dark:block"}
      />
    </Link>
  );
}
