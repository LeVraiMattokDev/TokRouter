import type { Metadata } from "next";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  return { title: locale === "fr" ? "Mot de passe oublié" : "Forgot password" };
}

export default function ForgotPasswordLayout({ children }: { children: React.ReactNode }) {
  return children;
}
