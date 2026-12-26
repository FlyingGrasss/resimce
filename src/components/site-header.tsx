"use client"; // usePathname marks the current page.

import Link from "next/link";
import { usePathname } from "next/navigation";

/** Add an entry only once its page exists. */
const navItems: { href: string; label: string }[] = [
  { href: "/", label: "Çeviri" },
  { href: "/sozluk", label: "Sözlük" },
  { href: "/yontem", label: "Yöntem" },
  { href: "/kaynakca", label: "Kaynakça" },
];

function isCurrent(pathname: string, href: string) {
  return pathname === href || (href !== "/" && pathname.startsWith(`${href}/`));
}

export function SiteHeader() {
  const pathname = usePathname();

  return (
    <header className="border-b border-border">
      <div className="mx-auto flex max-w-page flex-wrap items-center justify-between gap-x-6 px-4 py-2 sm:px-6">
        <Link href="/" className="inline-flex h-11 items-center text-lg font-bold">
          <span className="rounded-bubble rounded-bl-sm bg-accent px-3 py-1 leading-6">
            Resimce
          </span>
        </Link>
        <nav aria-label="Ana menü">
          <ul className="flex flex-wrap gap-x-5">
            {navItems.map(({ href, label }) => (
              <li key={href}>
                <Link
                  href={href}
                  aria-current={isCurrent(pathname, href) ? "page" : undefined}
                  className="inline-flex h-11 items-center text-sm text-muted hover:text-text aria-[current=page]:font-medium aria-[current=page]:text-text"
                >
                  {label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </div>
    </header>
  );
}
