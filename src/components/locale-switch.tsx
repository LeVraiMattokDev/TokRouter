"use client";

import { Link, usePathname } from "@/i18n/navigation";

export function LocaleSwitch({ locale }: { locale: string }) {
  const pathname = usePathname();
  const french = locale === "fr";

  return (
    <Link
      href={pathname}
      locale={french ? "en" : "fr"}
      className="locale-switch"
      aria-label={french ? "Switch to English" : "Passer en français"}
    >
      {french ? "EN" : "FR"}
    </Link>
  );
}
