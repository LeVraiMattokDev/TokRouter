import { asc } from "drizzle-orm";
import { db } from "@/db";
import { subprocessors as subprocessorsTable } from "@/db/schema";
import { isSubprocessorCategory, type Subprocessor } from "./subprocessors";

/**
 * Lecture du registre des sous-traitants en base.
 *
 * Séparé de `subprocessors.ts` — qui ne contient que des types et des
 * constantes — parce que les composants client de l'administration importent
 * ces constantes : si le module portait aussi l'accès `db`, le pilote
 * `postgres` se retrouverait dans le bundle du navigateur.
 */
export async function getSubprocessors(): Promise<Subprocessor[]> {
  const rows = await db
    .select()
    .from(subprocessorsTable)
    .orderBy(asc(subprocessorsTable.sortOrder), asc(subprocessorsTable.name));

  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    category: isSubprocessorCategory(row.category) ? row.category : "hosting",
    roleFr: row.roleFr,
    roleEn: row.roleEn,
    dataSharedFr: row.dataSharedFr,
    dataSharedEn: row.dataSharedEn,
    region: row.region,
    retentionPolicy: row.retentionPolicy,
    policyUrl: row.policyUrl,
    sortOrder: row.sortOrder,
  }));
}
