import type { Metadata } from "next";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  return { title: locale === "fr" ? "Nouveau mot de passe" : "New password" };
}

export default function ResetPasswordLayout({ children }: { children: React.ReactNode }) {
  return children;
}
