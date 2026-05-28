import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";

import {
  buildCleanupPromptResource,
  buildRerankPromptResource,
  buildSemanticQueryPromptResource,
  buildUrlCleanupPromptResource
} from "./resources.js";

export function registerWebsearchPrompts(server: McpServer): void {
  server.registerPrompt(
    "semantic-query",
    {
      title: "Semantic Query Prompt Contract",
      description: "Active semantic query developer instructions, model env var, schema notes, and validation constraints."
    },
    () => ({
      description: "Active semantic query prompt contract for Websearch MCP.",
      messages: [
        {
          role: "user",
          content: {
            type: "text",
            text: promptContractMarkdown(buildSemanticQueryPromptResource())
          }
        }
      ]
    })
  );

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

  server.registerPrompt(
    "url-cleanup",
    {
      title: "URL Cleanup Prompt Contract",
      description: "Active URL cleanup developer instructions, model env var, schema notes, and validation constraints."
    },
    () => ({
      description: "Active URL cleanup prompt contract for Websearch MCP.",
      messages: [
        {
          role: "user",
          content: {
            type: "text",
            text: promptContractMarkdown(buildUrlCleanupPromptResource())
          }
        }
      ]
    })
  );
}

type PromptContractPayload =
  | ReturnType<typeof buildSemanticQueryPromptResource>
  | ReturnType<typeof buildRerankPromptResource>
  | ReturnType<typeof buildCleanupPromptResource>
  | ReturnType<typeof buildUrlCleanupPromptResource>;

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
    "reasonCodes" in payload ? payload.reasonCodes.map((reasonCode) => `- ${reasonCode}`).join("\n") : "Not applicable.",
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
