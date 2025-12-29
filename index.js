#!/usr/bin/env node

import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from "@modelcontextprotocol/sdk/types.js";

const NTFY_BASE_URL = process.env.NTFY_BASE_URL || "https://ntfy.sh";
const DEFAULT_TOPIC = process.env.NTFY_DEFAULT_TOPIC || "";

const server = new Server(
  {
    name: "simple-ntfy-mcp",
    version: "1.0.0",
  },
  {
    capabilities: {
      tools: {},
    },
  }
);

// List available tools
server.setRequestHandler(ListToolsRequestSchema, async () => {
  return {
    tools: [
      {
        name: "send_ntfy",
        description: "Send a notification via ntfy",
        inputSchema: {
          type: "object",
          properties: {
            topic: {
              type: "string",
              description: "The ntfy topic to send to",
            },
            message: {
              type: "string",
              description: "The message to send",
            },
            title: {
              type: "string",
              description: "Optional notification title",
            },
            priority: {
              type: "number",
              description: "Priority level (1-5, default 3)",
              minimum: 1,
              maximum: 5,
            },
            tags: {
              type: "array",
              items: { type: "string" },
              description: "Optional tags/emojis",
            },
            click: {
              type: "string",
              description: "URL to open when notification is clicked",
            },
            actions: {
              type: "array",
              description: "Action buttons",
              items: {
                type: "object",
                properties: {
                  action: { type: "string" },
                  label: { type: "string" },
                  url: { type: "string" },
                },
              },
            },
          },
          required: ["message"],
        },
      },
    ],
  };
});

// Handle tool calls
server.setRequestHandler(CallToolRequestSchema, async (request) => {
  if (request.params.name === "send_ntfy") {
    const args = request.params.arguments;
    const topic = args.topic || DEFAULT_TOPIC;

    if (!topic) {
      throw new Error("No topic specified and no default topic configured");
    }

    const url = `${NTFY_BASE_URL}/${topic}`;
    const headers = {
      "Content-Type": "text/plain",
    };

    // Add optional headers
    if (args.title) headers["X-Title"] = args.title;
    if (args.priority) headers["X-Priority"] = String(args.priority);
    if (args.tags) headers["X-Tags"] = args.tags.join(",");
    if (args.click) headers["X-Click"] = args.click;
    if (args.actions) {
      headers["X-Actions"] = args.actions
        .map(
          (a) =>
            `${a.action}, ${a.label}, ${a.url || ""}${
              a.method ? ", method=" + a.method : ""
            }`
        )
        .join("; ");
    }

    try {
      const response = await fetch(url, {
        method: "POST",
        headers,
        body: args.message,
      });

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      const result = await response.json();

      return {
        content: [
          {
            type: "text",
            text: JSON.stringify(
              {
                success: true,
                topic,
                messageId: result.id,
                time: result.time,
              },
              null,
              2
            ),
          },
        ],
      };
    } catch (error) {
      return {
        content: [
          {
            type: "text",
            text: JSON.stringify(
              {
                success: false,
                error: error.message,
              },
              null,
              2
            ),
          },
        ],
        isError: true,
      };
    }
  }

  throw new Error(`Unknown tool: ${request.params.name}`);
});

// Start the server
async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error("Simple Ntfy MCP Server running on stdio");
}

main().catch((error) => {
  console.error("Fatal error:", error);
  process.exit(1);
});
