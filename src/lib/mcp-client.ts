import "server-only";
import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";

export async function callGrowwLensMcpTool(
  name: string,
  args: Record<string, unknown>,
): Promise<unknown> {
  const endpoint = process.env.MCP_SERVER_URL;
  const token = process.env.MCP_SERVER_TOKEN;
  if (!endpoint || !token || token.length < 32) {
    throw new Error("The secure MCP service is not configured.");
  }

  let url: URL;
  try {
    url = new URL(endpoint);
  } catch {
    throw new Error("MCP_SERVER_URL must be a valid absolute URL.");
  }
  if (
    url.protocol !== "https:" &&
    !(url.protocol === "http:" && ["localhost", "127.0.0.1"].includes(url.hostname))
  ) {
    throw new Error("The MCP service must use HTTPS outside local development.");
  }

  const client = new Client({ name: "growwlens-web", version: "1.0.0" });
  const transport = new StreamableHTTPClientTransport(url, {
    requestInit: {
      headers: { Authorization: `Bearer ${token}` },
      redirect: "error",
    },
  });

  await client.connect(transport);
  try {
    return await client.callTool(
      { name, arguments: args },
      { signal: AbortSignal.timeout(45_000) },
    );
  } finally {
    await client.close();
  }
}
