import type { ToolDefinition } from "./types.js";
import { bashTool } from "./bash.js";
import { readTool } from "./read.js";
import { writeTool } from "./write.js";
import { editTool } from "./edit.js";
import { globTool } from "./glob.js";
import { grepTool } from "./grep.js";
import { lsTool } from "./ls.js";
import { webfetchTool } from "./webfetch.js";
import { todoReadTool, todoWriteTool } from "./todo.js";
import { createSkillTool, type SkillIndexEntry } from "./skill.js";

/**
 * Outils natifs disponibles à l'agent. L'outil Task (sous-agents) et les outils
 * MCP sont ajoutés par l'appelant car ils dépendent d'un contexte runtime
 * (client API, serveurs MCP) — mais ils rejoignent la même liste, source unique
 * de vérité filtrée ensuite par agent (voir agent/agent.ts).
 */
export function nativeTools(skills: SkillIndexEntry[] = []): ToolDefinition[] {
  const tools: ToolDefinition[] = [
    bashTool,
    readTool,
    writeTool,
    editTool,
    globTool,
    grepTool,
    lsTool,
    webfetchTool,
    todoWriteTool,
    todoReadTool,
  ];
  // L'outil Skill n'est proposé que s'il existe au moins un skill — un outil
  // toujours vide n'aiderait jamais le modèle.
  if (skills.length > 0) tools.push(createSkillTool(skills));
  return tools;
}
