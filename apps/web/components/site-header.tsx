import Link from 'next/link';

export function SiteHeader({ panel = false }: { panel?: boolean }) {
  return (
    <header className="flex items-center justify-between gap-4 px-5 py-4 md:px-8">
      <Link href="/" className="flex items-center gap-2 text-lg">
        <span className="inline-block h-3 w-3 rounded-sm bg-moss" aria-hidden />
        <span className="serif font-medium tracking-tight">Atiendo</span>
      </Link>
      <nav className="flex items-center gap-2 text-sm">
        <Link href="/demo" className="rounded-full px-3 py-1.5 hover:bg-white/70">
          Demo
        </Link>
        <Link
          href="/panel"
          className={
            panel
              ? 'rounded-full bg-ink px-3 py-1.5 text-paper'
              : 'rounded-full bg-moss px-3 py-1.5 text-white'
          }
        >
          Panel
        </Link>
      </nav>
    </header>
  );
}
