import { asc, eq } from "drizzle-orm";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { db } from "@/db";
import { plans } from "@/db/schema";
import { Link } from "@/i18n/navigation";
import { getSession } from "@/lib/session";

const featureColors = ["bg-blue", "bg-pink", "bg-yellow"] as const;

export default async function LandingPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("landing");
  const tNav = await getTranslations("nav");
  const session = await getSession();

  const activePlans = await db
    .select()
    .from(plans)
    .where(eq(plans.active, true))
    .orderBy(asc(plans.sortOrder), asc(plans.priceCents));

  return (
    <div className="min-h-screen flex flex-col">
      <header className="border-b-2 border-ink bg-card">
        <div className="flex flex-col gap-3 px-4 py-4 max-w-6xl mx-auto w-full sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <span className="text-xl font-black tracking-tight">
            Tok<span className="bg-yellow px-1">Router</span>
          </span>
          <nav className="flex flex-wrap items-center gap-2 text-sm font-bold sm:justify-end">
            <a href="#pricing" className="hover:bg-yellow px-1">
              {tNav("pricing")}
            </a>
            {session ? (
              <>
                <Link href="/settings" className="hover:bg-yellow px-1">
                  {tNav("account")}
                </Link>
                <Link href="/settings#api-keys" className="hover:bg-pink px-1">
                  {tNav("apiKeys")}
                </Link>
                {session.user.role === "admin" && (
                  <Link href="/admin" className="hover:bg-green px-1">
                    {tNav("admin")}
                  </Link>
                )}
                <Link href="/chat" className="nb-btn bg-blue">
                  {tNav("chat")}
                </Link>
              </>
            ) : (
              <>
                <Link href="/login" className="hover:bg-yellow px-1">
                  {tNav("login")}
                </Link>
                <Link href="/register" className="nb-btn bg-yellow">
                  {tNav("register")}
                </Link>
              </>
            )}
          </nav>
        </div>
      </header>

      <main className="flex-1">
        <section className="max-w-4xl mx-auto text-center px-4 pt-14 pb-12 sm:px-6 sm:pt-20 sm:pb-16">
          <h1 className="text-4xl sm:text-5xl lg:text-6xl font-black tracking-tight leading-[1.05]">
            {t("tagline")}
          </h1>
          <p className="mt-6 text-lg max-w-2xl mx-auto text-muted font-medium">
            {t("subtitle")}
          </p>
          <div className="mt-10 flex flex-wrap justify-center gap-3">
            <Link
              href={session ? "/chat" : "/register"}
              className="nb-btn nb-btn-lg bg-yellow"
            >
              {t("cta")} →
            </Link>
            {session && (
              <Link href="/settings" className="nb-btn nb-btn-lg bg-pink">
                {tNav("account")}
              </Link>
            )}
          </div>
        </section>

        <section className="max-w-5xl mx-auto px-4 pb-16 grid gap-5 sm:px-6 sm:pb-20 sm:grid-cols-3 sm:gap-6">
          {(
            [
              ["featureChatTitle", "featureChatDesc"],
              ["featureApiTitle", "featureApiDesc"],
              ["featureBillingTitle", "featureBillingDesc"],
            ] as const
          ).map(([title, desc], i) => (
            <div key={title} className={`nb-card p-6 ${featureColors[i]}`}>
              <h3 className="font-black text-lg">{t(title)}</h3>
              <p className="mt-2 text-sm font-medium">{t(desc)}</p>
            </div>
          ))}
        </section>

        <section id="pricing" className="max-w-5xl mx-auto px-4 pb-20 sm:px-6 sm:pb-24">
          <h2 className="text-3xl font-black text-center mb-10">
            <span className="bg-green px-2 border-2 border-ink rounded-md inline-block -rotate-1">
              {t("pricingTitle")}
            </span>
          </h2>
          <div className="grid gap-6 justify-center sm:grid-cols-2 lg:grid-cols-3 lg:gap-8">
            {activePlans.map((plan) => (
              <div key={plan.id} className="nb-card p-6 flex flex-col">
                <h3 className="font-black text-lg">{plan.name}</h3>
                {plan.description && (
                  <p className="mt-1 text-sm text-muted font-medium">
                    {plan.description}
                  </p>
                )}
                <p className="mt-4 text-4xl font-black">
                  {(plan.priceCents / 100).toLocaleString(locale, {
                    style: "currency",
                    currency: plan.currency.toUpperCase(),
                  })}
                  <span className="text-sm font-bold text-muted">
                    {t("perMonth")}
                  </span>
                </p>
                <p className="mt-3">
                  <span className="nb-tag bg-yellow">
                    {t("creditsIncluded", {
                      credits: Number(plan.creditsPerMonth).toLocaleString(
                        locale,
                      ),
                    })}
                  </span>
                </p>
                <div className="flex-1" />
                <Link
                  href="/subscribe"
                  className="nb-btn bg-blue mt-6 text-center"
                >
                  {t("choosePlan")}
                </Link>
              </div>
            ))}
          </div>
        </section>
      </main>

      <footer className="border-t-2 border-ink bg-card py-6 text-center text-sm font-bold">
        TokRouter — {new Date().getFullYear()}
      </footer>
    </div>
  );
}
