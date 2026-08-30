"use client";

import { useEffect, useRef, useState } from "react";
import { Link } from "@/i18n/navigation";

type ProductLink = readonly [href: string, label: string, description: string];
type SimpleLink = readonly [href: string, label: string];

export function SiteNavigation({
  productLinks,
  directLinks,
  mobileLabels,
  showAuthLinks,
}: {
  productLinks: readonly ProductLink[];
  directLinks: readonly SimpleLink[];
  mobileLabels: {
    navigation: string;
    products: string;
    open: string;
    close: string;
    login: string;
    register: string;
  };
  showAuthLinks: boolean;
}) {
  const [openDesktop, setOpenDesktop] = useState<string | null>(null);
  const [mobileOpen, setMobileOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function onPointerDown(event: PointerEvent) {
      if (!rootRef.current?.contains(event.target as Node)) {
        setOpenDesktop(null);
        setMobileOpen(false);
      }
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpenDesktop(null);
        setMobileOpen(false);
      }
    }
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, []);

  useEffect(() => {
    document.body.classList.toggle("mobile-menu-open", mobileOpen);
    return () => document.body.classList.remove("mobile-menu-open");
  }, [mobileOpen]);

  function desktopMenu(
    id: string,
    label: string,
    links: readonly ProductLink[] | readonly SimpleLink[],
    productGrid = false,
  ) {
    const isOpen = openDesktop === id;
    return (
      <div className="nav-popover">
        <button
          type="button"
          aria-expanded={isOpen}
          aria-controls={`${id}-menu`}
          onClick={() => setOpenDesktop(isOpen ? null : id)}
        >
          {label}<span aria-hidden="true">⌄</span>
        </button>
        {isOpen && (
          <div id={`${id}-menu`} className={`nav-popover-panel ${productGrid ? "nav-product-grid" : ""}`}>
            {links.map((link) => {
              const [href, itemLabel] = link;
              const description = link.length === 3 ? link[2] : undefined;
              return (
                <Link href={href} key={href} onClick={() => setOpenDesktop(null)}>
                  {description ? <><strong>{itemLabel}</strong><span>{description}</span></> : itemLabel}
                </Link>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  const allMobileLinks: readonly SimpleLink[] = [
    ...productLinks.map(([href, label]) => [href, label] as const),
    ...directLinks,
  ];

  return (
    <div ref={rootRef} className="site-navigation">
      <nav className="desktop-product-nav" aria-label={mobileLabels.navigation}>
        {desktopMenu("products", mobileLabels.products, productLinks, true)}
        {directLinks.map(([href, label]) => (
          <Link href={href} key={href} className="nav-direct-link">{label}</Link>
        ))}
      </nav>

      <div className="mobile-nav">
        <button
          type="button"
          className="mobile-menu-trigger"
          aria-label={mobileOpen ? mobileLabels.close : mobileLabels.open}
          aria-expanded={mobileOpen}
          aria-controls="mobile-site-menu"
          onClick={() => setMobileOpen((value) => !value)}
        >
          {mobileOpen ? mobileLabels.close : "Menu"}
        </button>
        {mobileOpen && (
          <div className="mobile-menu-backdrop" onPointerDown={() => setMobileOpen(false)}>
            <nav
              id="mobile-site-menu"
              aria-label={mobileLabels.navigation}
              className="mobile-menu-panel"
              onPointerDown={(event) => event.stopPropagation()}
            >
              <div className="mobile-menu-heading">
                <strong>TokRouter</strong>
                <button type="button" onClick={() => setMobileOpen(false)} aria-label={mobileLabels.close}>
                  <span aria-hidden="true">×</span>
                </button>
              </div>
              <div className="mobile-menu-scroll">
                {allMobileLinks.map(([href, label]) => (
                  <Link href={href} key={`${href}-${label}`} onClick={() => setMobileOpen(false)}>{label}</Link>
                ))}
                {showAuthLinks && <Link href="/login" onClick={() => setMobileOpen(false)}>{mobileLabels.login}</Link>}
                {showAuthLinks && <Link href="/register" className="mobile-register-link" onClick={() => setMobileOpen(false)}>{mobileLabels.register}</Link>}
              </div>
            </nav>
          </div>
        )}
      </div>
    </div>
  );
}
