import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { notFound } from "next/navigation";
import { NextIntlClientProvider, hasLocale } from "next-intl";
import { setRequestLocale } from "next-intl/server";
import { routing } from "@/i18n/routing";
import { Header } from "@/components/header";
import { Footer } from "@/components/footer";
import { SITE_URL } from "@/lib/site";
import "../globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: "TokRouter + PinLLM",
    template: "%s | TokRouter + PinLLM",
  },
  description: "TokRouter is the intelligence layer for PinLLM, a multi-model AI workspace with transparent API access and provider-independent tools.",
  applicationName: "TokRouter + PinLLM",
  authors: [{ name: "PinStudio" }],
  creator: "PinStudio",
  publisher: "PinStudio",
  keywords: [
    "AI model router",
    "LLM router",
    "multi LLM chat",
    "BYOK AI client",
    "AI API cost optimization",
    "Claude OpenAI Gemini client",
    "multi-model coding agent",
    "local AI chat",
    "MCP AI client",
  ],
  openGraph: {
    type: "website",
    siteName: "TokRouter + PinLLM",
    title: "TokRouter + PinLLM",
    description: "One AI workspace. Every model. Automatically optimized.",
    images: [{ url: "/og.png", width: 1672, height: 941, alt: "Stop choosing AI models. TokRouter + PinLLM." }],
  },
  twitter: {
    card: "summary_large_image",
    title: "TokRouter + PinLLM",
    description: "One AI workspace. Every model. Automatically optimized.",
    images: ["/og.png"],
  },
};

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

export default async function LocaleLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);

  return (
    <html lang={locale} suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var t=localStorage.getItem('tokrouter-theme');if(t==='light'||t==='dark')document.documentElement.dataset.theme=t}catch(e){}})();`,
          }}
        />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              "@context": "https://schema.org",
              "@type": "Organization",
              name: "PinStudio",
              url: SITE_URL,
              brand: ["TokRouter", "PinLLM"],
              sameAs: ["https://github.com/LeVraiMattokDev/TokRouter"],
            }),
          }}
        />
      </head>
      <body
        className={`${geistSans.variable} ${geistMono.variable} antialiased`}
      >
        <NextIntlClientProvider>
          <div className="flex min-h-screen flex-col">
            <Header locale={locale} />
            <div className="flex-1">{children}</div>
            <Footer locale={locale} />
          </div>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}

