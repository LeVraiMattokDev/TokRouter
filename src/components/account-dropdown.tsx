"use client";

import { useState, useRef, useEffect } from "react";
import { Link, useRouter } from "@/i18n/navigation";
import { authClient } from "@/lib/auth-client";

type AccountDropdownProps = {
  isAdmin: boolean;
  /**
   * Nom de l'équipe, ou `null` si la personne n'en a pas.
   *
   * L'entrée n'apparaît que s'il y a vraiment une équipe : un lien permanent
   * renverrait tout le monde vers l'écran de candidature, ce qui serait pire
   * que pas de lien du tout.
   */
  teamName?: string | null;
  translations: {
    account: string;
    settings: string;
    admin: string;
    logout: string;
    team: string;
  };
};

export function AccountDropdown({ isAdmin, teamName, translations }: AccountDropdownProps) {
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const router = useRouter();

  // Close dropdown when clicking outside
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setIsOpen(false);
        triggerRef.current?.focus();
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  async function handleLogout() {
    setIsOpen(false);
    await authClient.signOut();
    router.push("/");
    router.refresh();
  }

  return (
    <div className="relative inline-block text-left" ref={dropdownRef}>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className="flex items-center gap-1 hover:bg-inset px-1 py-1 cursor-pointer rounded"
        aria-expanded={isOpen}
        aria-haspopup="true"
        aria-controls="account-menu"
      >
        {translations.account}
        <span className={`transition-transform duration-200 inline-block text-[10px] ${isOpen ? "rotate-180" : ""}`}>
          ▼
        </span>
      </button>

      {isOpen && (
        <div id="account-menu" className="absolute right-0 mt-2 w-48 nb-card bg-card z-50 py-1 origin-top-right flex flex-col overflow-hidden">
          {teamName && (
            <Link
              href="/teams/manage"
              onClick={() => setIsOpen(false)}
              className="px-4 py-2 text-sm text-ink font-medium hover:bg-inset text-left border-b border-border last:border-0"
            >
              {translations.team}
              {/* Le nom confirme de quelle équipe il s'agit ; « Équipe » seul
                  ne le dirait pas. */}
              <span className="mt-0.5 block truncate text-xs font-normal text-muted">
                {teamName}
              </span>
            </Link>
          )}
          <Link
            href="/settings"
            onClick={() => setIsOpen(false)}
            className="px-4 py-2 text-sm text-ink font-medium hover:bg-inset text-left border-b border-border last:border-0"
          >
            {translations.settings}
          </Link>
          {isAdmin && (
            <Link
              href="/admin"
              onClick={() => setIsOpen(false)}
              className="px-4 py-2 text-sm text-ink font-medium hover:bg-inset text-left border-b border-border last:border-0"
            >
              {translations.admin}
            </Link>
          )}
          <button
            onClick={handleLogout}
            className="px-4 py-2 text-sm text-ink font-medium hover:bg-inset text-left cursor-pointer border-b border-border last:border-0"
          >
            {translations.logout}
          </button>
        </div>
      )}
    </div>
  );
}
