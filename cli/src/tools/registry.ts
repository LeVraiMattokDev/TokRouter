import type { ApiToolSpec } from "../api/client.js";
import type { ToolDefinition } from "./types.js";
import { bashTool } from "./bash.js";
import { readTool } from "./read.js";
import { writeTool } from "./write.js";
import { editTool } from "./edit.js";
import { globTool } from "./glob.js";
import { grepTool } from "./grep.js";
import { createSkillTool, type SkillIndexEntry } from "./skill.js";

export type ToolRegistry = Map<string, ToolDefinition>;

/**
 * Les outils MCP (client à venir) et les vues restreintes pour sous-agents
 * (à venir) sont des filtres sur ce même registre — jamais une structure
 * parallèle, pour n'avoir qu'une seule source de vérité sur les outils
 * disponibles.
 */
export function createNativeToolRegistry(skillIndex: SkillIndexEntry[] = []): ToolRegistry {
  const tools: ToolDefinition[] = [bashTool, readTool, writeTool, editTool, globTool, grepTool];
  // L'outil Skill n'est proposé que s'il existe au moins un skill à charger
  // — un outil toujours vide serait une fausse fonctionnalité, jamais utile
  // au modèle.
  if (skillIndex.length > 0) tools.push(createSkillTool(skillIndex));
  return new Map(tools.map((tool) => [tool.name, tool]));
}

export function toolsToApiFormat(registry: ToolRegistry): ApiToolSpec[] {
  return [...registry.values()].map((tool) => ({
    type: "function",
    function: { name: tool.name, description: tool.description, parameters: tool.inputSchema },
  }));
}
