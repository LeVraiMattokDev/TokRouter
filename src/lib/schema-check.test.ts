import { getTableColumns } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { account, user } from "@/db/schema";
import { checkedTableNames, findGapsIn, type ColumnRow } from "./schema-check";

/** Colonnes réellement présentes sur une base à jour. */
function upToDate(): ColumnRow[] {
  const rows: ColumnRow[] = [];
  for (const [name, table] of [
    ["user", user],
    ["account", account],
  ] as const) {
    for (const column of Object.values(getTableColumns(table))) {
      rows.push({ table_name: name, column_name: column.name });
    }
  }
  // Ces tables ne sont contrôlées que par leur existence ; une colonne
  // quelconque suffit à les faire apparaître dans le résultat.
  rows.push({ table_name: "changelog_entries", column_name: "id" });
  rows.push({ table_name: "subprocessors", column_name: "id" });
  rows.push({ table_name: "pinllm_releases", column_name: "id" });
  return rows;
}

describe("détection d'un schéma en retard", () => {
  it("ne signale rien sur une base à jour", () => {
    expect(findGapsIn(upToDate())).toEqual([]);
  });

  // Régression exacte de l'incident : `anonymized_at` a été ajoutée au schéma
  // Drizzle sans être appliquée en production. Better Auth sélectionne toutes
  // les colonnes de `user` à chaque résolution de session, donc sur toutes les
  // pages — PostgreSQL répondait 42703 et le site entier renvoyait 500.
  it("signale une colonne de `user` absente, et annonce une panne totale", () => {
    const rows = upToDate().filter(
      (r) => !(r.table_name === "user" && r.column_name === "anonymized_at"),
    );
    const gaps = findGapsIn(rows);
    expect(gaps).toHaveLength(1);
    expect(gaps[0].object).toBe("user.anonymized_at");
    expect(gaps[0].impact).toContain("toutes les pages");
    expect(gaps[0].migration).toBe("migrations/20260830_content_and_anonymization.sql");
  });

  it("signale la colonne `issuer` de Better Auth 1.7 et sa migration dédiée", () => {
    const rows = upToDate().filter(
      (r) => !(r.table_name === "account" && r.column_name === "issuer"),
    );
    const gaps = findGapsIn(rows);
    expect(gaps.map((g) => g.object)).toEqual(["account.issuer"]);
    expect(gaps[0].migration).toBe("migrations/20260830_better_auth_issuer.sql");
  });

  it("signale une table de contenu absente", () => {
    const rows = upToDate().filter((r) => r.table_name !== "changelog_entries");
    expect(findGapsIn(rows).map((g) => g.object)).toEqual(["changelog_entries"]);
  });

  // Sans ce contrôle, oublier la migration ne casse rien de visible pour un
  // humain : c'est le parc PinLLM installé qui cesse silencieusement de
  // recevoir ses mises à jour, pendant que /api/health répond `ok`.
  it("signale la table des versions PinLLM absente, et sa migration dédiée", () => {
    const rows = upToDate().filter((r) => r.table_name !== "pinllm_releases");
    const gaps = findGapsIn(rows);
    expect(gaps.map((g) => g.object)).toEqual(["pinllm_releases"]);
    expect(gaps[0].migration).toBe("migrations/20260830_pinllm_releases.sql");
  });

  // Le contrôle doit rester exact sans maintenance : les colonnes attendues
  // sont dérivées du schéma Drizzle, pas recopiées. Une liste tenue à la main
  // aurait cessé d'être à jour au premier champ ajouté — c'est-à-dire
  // exactement dans le cas qu'elle doit détecter.
  it("dérive les colonnes attendues du schéma, sans liste à tenir à jour", () => {
    const declared = Object.values(getTableColumns(user)).map((c) => c.name);
    const gaps = findGapsIn(upToDate().filter((r) => r.table_name !== "user"));
    // La table `user` étant absente, c'est elle qui est signalée, pas ses
    // colonnes une par une : le diagnostic utile est la table.
    expect(gaps.map((g) => g.object)).toContain("user");

    // Et chaque colonne déclarée est bien couverte, quelle qu'elle soit.
    for (const column of declared) {
      const rows = upToDate().filter(
        (r) => !(r.table_name === "user" && r.column_name === column),
      );
      expect(findGapsIn(rows).map((g) => g.object)).toEqual([`user.${column}`]);
    }
  });

  it("n'interroge que les tables contrôlées", () => {
    expect(checkedTableNames().sort()).toEqual([
      "account",
      "changelog_entries",
      "pinllm_releases",
      "subprocessors",
      "user",
    ]);
  });
});
