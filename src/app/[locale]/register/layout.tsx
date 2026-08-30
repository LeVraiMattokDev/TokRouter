import type { Metadata } from "next";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  return { title: locale === "fr" ? "Créer un compte" : "Create an account" };
}

export default function RegisterLayout({ children }: { children: React.ReactNode }) {
  return children;
}
