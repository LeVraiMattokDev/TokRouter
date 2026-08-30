import type { Metadata } from "next";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  return { title: locale === "fr" ? "Connexion" : "Log in" };
}

export default function LoginLayout({ children }: { children: React.ReactNode }) {
  return children;
}
