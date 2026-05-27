import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";

import {
  buildCleanupPromptResource,
  buildRerankPromptResource
} from "./resources.js";

export function registerWebsearchPrompts(server: McpServer): void {
  server.registerPrompt(
    "rerank",
    {
      title: "Rerank Prompt Contract",
      description: "Active rerank developer instructions, model env var, schema notes, and validation constraints."
    },
    () => ({
      description: "Active rerank prompt contract for Websearch MCP.",
      messages: [
        {
          role: "user",
          content: {
            type: "text",
            text: promptContractMarkdown(buildRerankPromptResource())
          }
        }
      ]
    })
  );

  server.registerPrompt(
    "cleanup",
    {
      title: "Cleanup Prompt Contract",
      description: "Active cleanup developer instructions, model env var, schema notes, and validation constraints."
    },
    () => ({
      description: "Active cleanup prompt contract for Websearch MCP.",
      messages: [
        {
          role: "user",
          content: {
            type: "text",
            text: promptContractMarkdown(buildCleanupPromptResource())
          }
        }
      ]
    })
  );
}

type PromptContractPayload = ReturnType<typeof buildRerankPromptResource> | ReturnType<typeof buildCleanupPromptResource>;

function promptContractMarkdown(payload: PromptContractPayload): string {
  return [
    `# ${payload.promptName} prompt contract`,
    "",
    `modelEnvVar: ${payload.modelEnvVar}`,
    "",
    "## Developer Instructions",
    "",
    payload.developerInstructions,
    "",
    "## Schema Notes",
    "",
    payload.schemaNotesMarkdown,
    "",
    "## Reason Codes",
    "",
    payload.reasonCodes.map((reasonCode) => `- ${reasonCode}`).join("\n"),
    "",
    "## Validation Constraints",
    "",
    payload.validationConstraintsMarkdown,
    "",
    "## Safety Boundary",
    "",
    payload.safetyBoundaryMarkdown
  ].join("\n");
}
