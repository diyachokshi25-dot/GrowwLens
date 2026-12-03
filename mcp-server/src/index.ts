import { serve } from "@hono/node-server";
import { Hono } from "hono";
import { createHash, timingSafeEqual } from "node:crypto";
import { createMcpHandler } from "@modelcontextprotocol/server";
import { createGrowwLensMcpServer } from "./mcp-server.js";

const app = new Hono();
const mcpHandler = createMcpHandler(createGrowwLensMcpServer);

app.get("/health", async (context) => {
  const connectionString = process.env.MCP_DATABASE_URL;
  if (!connectionString) return context.json({ status: "unavailable" }, 503);
  try {
    const { default: pg } = await import("pg");
    const pool = new pg.Pool({
      connectionString,
      connectionTimeoutMillis: 3_000,
      max: 1,
    });
    try {
      await pool.query("SELECT 1");
    } finally {
      await pool.end();
    }
    return context.json({ status: "ok" });
  } catch {
    return context.json({ status: "unavailable" }, 503);
  }
});

app.all("/mcp", async (context) => {
  const configuredToken = process.env.MCP_SERVER_TOKEN;
  if (!configuredToken || configuredToken.length < 32) {
    return context.json({ error: "MCP server authentication is not configured." }, 503);
  }

  const authorization = context.req.header("authorization") ?? "";
  const suppliedToken = authorization.startsWith("Bearer ")
    ? authorization.slice("Bearer ".length)
    : "";
  if (!secureEqual(configuredToken, suppliedToken)) {
    return context.json({ error: "Unauthorized." }, 401);
  }

  return mcpHandler.fetch(context.req.raw);
});

function secureEqual(expected: string, actual: string): boolean {
  const expectedHash = createHash("sha256").update(expected).digest();
  const actualHash = createHash("sha256").update(actual).digest();
  return timingSafeEqual(expectedHash, actualHash);
}

const port = Number(process.env.PORT ?? 8787);
if (!Number.isInteger(port) || port < 1 || port > 65_535) {
  throw new Error("PORT must be a valid TCP port.");
}

serve({ fetch: app.fetch, hostname: "0.0.0.0", port }, () => {
  console.log(`GrowwLens MCP server listening on port ${port}.`);
});
