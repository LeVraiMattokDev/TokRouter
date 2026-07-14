import { desc } from "drizzle-orm";
import { getLocale, getTranslations, setRequestLocale } from "next-intl/server";
import { db } from "@/db";
import { creditClaimCodes } from "@/db/schema";
import { ClaimCodesManager } from "@/components/admin/claim-codes-manager";

export default async function AdminClaimCodesPage() {
  const locale = await getLocale();
  setRequestLocale(locale);
  const t = await getTranslations("admin");

  const codes = await db
    .select()
    .from(creditClaimCodes)
    .orderBy(desc(creditClaimCodes.createdAt));

  return (
    <ClaimCodesManager
      codes={codes.map((c) => ({
        id: c.id,
        code: c.code,
        credits: Number(c.credits).toLocaleString(locale, { maximumFractionDigits: 2 }),
        maxRedemptions: c.maxRedemptions,
        redemptionCount: c.redemptionCount,
        expiresAt: c.expiresAt ? c.expiresAt.toISOString() : null,
        active: c.active,
        createdAt: c.createdAt.toISOString(),
      }))}
      labels={{
        createCode: t("createClaimCode"),
        codeLabel: t("claimCodeCode"),
        codePlaceholder: t("claimCodeCodePlaceholder"),
        creditsLabel: t("claimCodeCredits"),
        maxRedemptionsLabel: t("claimCodeMaxRedemptions"),
        maxRedemptionsPlaceholder: t("claimCodeUnlimited"),
        expiresInDaysLabel: t("claimCodeExpiresInDays"),
        expiresInDaysPlaceholder: t("claimCodeNeverExpires"),
        active: t("planActive"),
        delete: t("delete"),
        deleteConfirm: t("deleteClaimCodeConfirm"),
        redemptions: t("claimCodeRedemptions"),
        expiresAt: t("claimCodeExpiresAt"),
        never: t("never"),
        unlimited: t("claimCodeUnlimited"),
        copy: t("claimCodeCopy"),
        copied: t("claimCodeCopied"),
      }}
    />
  );
}
