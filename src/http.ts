import type { Server } from "node:http";

import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import express, { type Express, type NextFunction, type Request, type Response } from "express";

import type { RuntimeConfig } from "./config.js";
import { createWebsearchMcpServer } from "./mcp/server.js";
import { WEBSEARCH_CONTRACT_VERSION, WEBSEARCH_TOOL_NAMES } from "./mcp/tools/contract.js";

export function createHttpApp(config: RuntimeConfig): Express {
  const app = express();

  app.use(express.json({ limit: "1mb" }));

  app.get("/healthz", (_req, res) => {
    res.json({
      service: "websearch-mcp",
      status: "healthy",
      contractVersion: WEBSEARCH_CONTRACT_VERSION,
      tools: [...WEBSEARCH_TOOL_NAMES]
    });
  });

  app.use("/mcp", validateLocalMcpRequest(config));

  app.post("/mcp", async (req, res) => {
    const server = createWebsearchMcpServer(config);
    const transport = new StreamableHTTPServerTransport({
      sessionIdGenerator: undefined
    });

    try {
      await server.connect(transport);
      res.on("close", () => {
        void transport.close();
        void server.close();
      });
      await transport.handleRequest(req, res, req.body);
    } catch (error) {
      if (!res.headersSent) {
        res.status(500).json({
          jsonrpc: "2.0",
          error: {
            code: -32603,
            message: "Internal server error"
          },
          id: null
        });
      }
      console.error("MCP request failed", error);
    }
  });

  app.all("/mcp", (_req, res) => {
    res.status(405).json({
      jsonrpc: "2.0",
      error: {
        code: -32000,
        message: "Method not allowed"
      },
      id: null
    });
  });

  return app;
}

export function listen(config: RuntimeConfig): Server {
  const app = createHttpApp(config);
  return app.listen(config.port, config.host, () => {
    console.log(`websearch-mcp listening at http://${config.host}:${config.port}/mcp`);
  });
}

function validateLocalMcpRequest(config: RuntimeConfig) {
  const allowedHosts = new Set(config.allowedHosts.map(normalizeHostValue));
  const allowedOrigins = new Set(config.allowedOrigins.map(normalizeOriginValue));

  return (req: Request, res: Response, next: NextFunction): void => {
    const host = req.headers.host;
    if (!host || !allowedHosts.has(normalizeHostValue(host))) {
      res.status(403).json({ error: "Host not allowed" });
      return;
    }

    const origin = req.headers.origin;
    if (origin && !allowedOrigins.has(normalizeOriginValue(origin))) {
      res.status(403).json({ error: "Origin not allowed" });
      return;
    }

    next();
  };
}

function normalizeHostValue(value: string): string {
  const trimmed = value.trim().toLowerCase();
  if (trimmed.startsWith("[")) {
    const end = trimmed.indexOf("]");
    return end >= 0 ? trimmed.slice(1, end) : trimmed;
  }

  return trimmed.split(":")[0] ?? trimmed;
}

function normalizeOriginValue(value: string): string {
  try {
    return new URL(value).origin.toLowerCase();
  } catch {
    return value.trim().toLowerCase();
  }
}
