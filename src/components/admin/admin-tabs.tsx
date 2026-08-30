"use client";

import { Link, usePathname } from "@/i18n/navigation";

/**
 * Onglets d'administration.
 *
 * Rendus côté client uniquement pour connaître la page courante : sans état
 * actif, les neuf onglets étaient neuf boutons identiques et rien n'indiquait
 * où l'on se trouvait.
 */
export function AdminTabs({ tabs }: { tabs: readonly (readonly [string, string])[] }) {
  const pathname = usePathname();

  return (
    <nav aria-label="Administration" className="admin-tabs">
      {tabs.map(([href, label]) => {
        // « /admin » ne doit pas s'allumer sur « /admin/users ».
        const isActive = href === "/admin" ? pathname === href : pathname.startsWith(href);
        return (
          <Link
            key={href}
            href={href}
            aria-current={isActive ? "page" : undefined}
            className="admin-tab"
          >
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
