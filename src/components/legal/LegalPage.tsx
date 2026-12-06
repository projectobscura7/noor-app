import { LEGAL_UI, type LegalDocument } from '@/data/legal-content';
import { routing, type Locale } from '@/i18n/routing';

interface LegalPageProps {
  locale: Locale;
  document: LegalDocument;
  pathname: '/terms' | '/privacy';
}

/**
 * Shared shell for the legal pages. Rendered on the server for every locale;
 * language links point at the localized pathname defined in `routing`.
 */
export function LegalPage({ locale, document, pathname }: LegalPageProps) {
  const ui = LEGAL_UI[locale];
  const paths = routing.pathnames[pathname] as Record<string, string>;

  return (
    <div className="min-h-screen safe-area-page bg-[#030208] text-white">
      <div className="relative overflow-hidden">
        <div className="pointer-events-none absolute -top-32 left-1/2 h-96 w-[700px] -translate-x-1/2 rounded-full bg-emerald-600/[0.06] blur-[120px]" />
        <div className="relative mx-auto max-w-3xl px-6 py-14 sm:py-20">
          <a
            href={`/${locale}`}
            className="inline-flex items-center gap-2 text-sm text-white/50 transition-colors hover:text-white"
          >
            <span aria-hidden="true" className="inline-block rtl:-scale-x-100">←</span>
            {ui.backHome}
          </a>

          <h1 className="mt-8 text-3xl font-bold tracking-tight sm:text-4xl">
            {document.title}
          </h1>
          <p className="mt-2 text-xs uppercase tracking-wider text-[#D4A574]/70">
            {ui.lastUpdated}: {document.updated}
          </p>
          <p className="mt-6 text-base leading-relaxed text-white/60">{document.intro}</p>

          <div className="mt-10 space-y-8">
            {document.sections.map((section) => (
              <section key={section.heading}>
                <h2 className="text-lg font-semibold text-white">{section.heading}</h2>
                {section.body.map((paragraph) => (
                  <p
                    key={paragraph}
                    className="mt-2 text-sm leading-relaxed text-white/50"
                  >
                    {paragraph}
                  </p>
                ))}
              </section>
            ))}
          </div>

          <div className="mt-14 flex flex-wrap items-center gap-3 border-t border-white/[0.06] pt-6">
            <span className="text-xs text-white/60">{ui.language}</span>
            {routing.locales.map((code) => (
              <a
                key={code}
                href={`/${code}${paths[code]}`}
                hrefLang={code}
                aria-current={code === locale ? 'page' : undefined}
                className={`rounded-lg px-3 py-1.5 text-xs transition-colors ${
                  code === locale
                    ? 'bg-emerald-500/15 text-emerald-300'
                    : 'text-white/60 hover:bg-white/[0.04] hover:text-white'
                }`}
              >
                {code.toUpperCase()}
              </a>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
