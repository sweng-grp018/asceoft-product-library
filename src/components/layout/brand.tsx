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
    <Link href={href} aria-label="Lensistry home" className="inline-flex w-fit items-center">
      <Image
        src={inverse ? "/images/lensistry-logo-inverse.png" : "/images/lensistry-logo.png"}
        alt=""
        width={160}
        height={53}
        className="h-9 w-40 object-cover"
      />
    </Link>
  );
}
