import type { SkillIndexEntry } from "../tools/skill.js";

const BASE_SYSTEM_PROMPT = `Tu es TokCode, un agent de code en ligne de commande propulsé par TokRouter.
Tu as accès à des outils pour lire/écrire des fichiers et exécuter des commandes shell dans le répertoire de travail courant.
Utilise les outils pour accomplir les tâches de code demandées, de façon précise et sûre.`;

/** Pure : assemble le prompt système de base + l'index (nom+description seulement) des skills disponibles — jamais leur corps complet, voir tools/skill.ts. */
export function buildSystemPrompt(skillIndex: SkillIndexEntry[]): string {
  if (skillIndex.length === 0) return BASE_SYSTEM_PROMPT;
  const skillsList = skillIndex.map((s) => `- ${s.name} : ${s.description}`).join("\n");
  return `${BASE_SYSTEM_PROMPT}\n\nSkills disponibles (utilise l'outil Skill pour charger les instructions complètes d'un skill par son nom) :\n${skillsList}`;
}
