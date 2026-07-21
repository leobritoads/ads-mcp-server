import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { CallToolRequestSchema, ListToolsRequestSchema } from "@modelcontextprotocol/sdk/types.js";
import { listCampaigns, pauseCampaign } from "./tools/campaignTools.js";
import { queryGoogleAds, mutateGoogleAds, addKeyword } from "./tools/advancedTools.js";
import { listMetaCampaigns, mutateMetaAds } from "./tools/metaTools.js";
import dotenv from 'dotenv';

dotenv.config();

const server = new Server({
    name: "ads-mcp-server",
    version: "1.0.0",
}, {
    capabilities: {
        tools: {}
    }
});

server.setRequestHandler(ListToolsRequestSchema, async () => {
    return {
        tools: [
            {
                name: "list_campaigns",
                description: "List active campaigns in the Google Ads account with basic metrics (impressions, clicks, cost, conversions, etc).",
                inputSchema: { type: "object", properties: { customerId: { type: "string", description: "Optional client customer ID for MCC accounts" } }, required: [] }
            },
            {
                name: "pause_campaign",
                description: "Pauses a specific Google Ads campaign.",
                inputSchema: {
                    type: "object",
                    properties: { 
                        campaignId: { type: "string" },
                        customerId: { type: "string", description: "Optional client customer ID for MCC accounts" }
                    },
                    required: ["campaignId"]
                }
            },
            {
                name: "query_google_ads",
                description: "Execute a raw GAQL (Google Ads Query Language) query to read any data from the account.",
                inputSchema: {
                    type: "object",
                    properties: { 
                        query: { type: "string", description: "The GAQL query string (e.g., SELECT campaign.name FROM campaign)" },
                        customerId: { type: "string", description: "Optional client customer ID for MCC accounts" }
                    },
                    required: ["query"]
                }
            },
            {
                name: "add_keyword",
                description: "Adds a keyword to an existing AdGroup.",
                inputSchema: {
                    type: "object",
                    properties: {
                        adGroupId: { type: "string" },
                        keywordText: { type: "string" },
                        matchType: { type: "string", enum: ["EXACT", "PHRASE", "BROAD"] },
                        customerId: { type: "string", description: "Optional client customer ID for MCC accounts" }
                    },
                    required: ["adGroupId", "keywordText", "matchType"]
                }
            },
            {
                name: "mutate_google_ads",
                description: "Generic mutate tool for full control over any Google Ads service (create campaigns, ads, edit bids, etc.).",
                inputSchema: {
                    type: "object",
                    properties: {
                        serviceName: { type: "string", description: "The camelCase service name (e.g., 'campaigns', 'adGroups', 'campaignBudgets')" },
                        operations: { 
                            type: "array", 
                            description: "Array of operations. Each operation object can have 'create', 'update', or 'remove' keys containing the resource data.",
                            items: { type: "object" }
                        },
                        customerId: { type: "string", description: "Optional client customer ID for MCC accounts" }
                    },
                    required: ["serviceName", "operations"]
                }
            },
            {
                name: "list_meta_campaigns",
                description: "Get campaigns and insights from Meta Ads. Supports any date range, breakdowns and custom fields.",
                inputSchema: { 
                    type: "object", 
                    properties: { 
                        adAccountId: { type: "string", description: "Optional Meta Ad Account ID (act_xxx)" },
                        date_preset: { type: "string", description: "E.g., 'today', 'yesterday', 'last_7d', 'last_30d', 'this_month', 'maximum'" },
                        time_range: { 
                            type: "object", 
                            properties: { since: { type: "string", description: "YYYY-MM-DD" }, until: { type: "string", description: "YYYY-MM-DD" } },
                            description: "Use instead of date_preset for custom dates."
                        },
                        breakdowns: { type: "array", items: { type: "string" }, description: "E.g., ['age', 'gender', 'publisher_platform']" },
                        fields: { type: "array", items: { type: "string" }, description: "Custom insight fields to fetch." }
                    }, 
                    required: [] 
                }
            },
            {
                name: "mutate_meta_ads",
                description: "Generic mutate tool for Meta Ads. Can create, update or delete campaigns, adsets, and ads.",
                inputSchema: {
                    type: "object",
                    properties: {
                        objectType: { type: "string", enum: ["campaign", "adset", "ad"] },
                        operation: { type: "string", enum: ["create", "update", "delete"] },
                        data: { type: "object", description: "The payload data for the operation. If updating/deleting, must include 'id'." },
                        adAccountId: { type: "string", description: "Optional Meta Ad Account ID (act_xxx)" }
                    },
                    required: ["objectType", "operation", "data"]
                }
            }
        ]
    };
});

server.setRequestHandler(CallToolRequestSchema, async (request) => {
    try {
        const { name, arguments: args } = request.params;
        let result: any;

        if (name === "list_campaigns") {
            result = await listCampaigns((args as any).customerId);
        } else if (name === "pause_campaign") {
            result = await pauseCampaign((args as any).campaignId, (args as any).customerId);
        } else if (name === "query_google_ads") {
            result = await queryGoogleAds((args as any).query, (args as any).customerId);
        } else if (name === "add_keyword") {
            result = await addKeyword((args as any).adGroupId, (args as any).keywordText, (args as any).matchType, (args as any).customerId);
        } else if (name === "mutate_google_ads") {
            result = await mutateGoogleAds((args as any).serviceName, (args as any).operations, (args as any).customerId);
        } else if (name === "list_meta_campaigns") {
            result = await listMetaCampaigns(args);
        } else if (name === "mutate_meta_ads") {
            result = await mutateMetaAds((args as any).objectType, (args as any).operation, (args as any).data, (args as any).adAccountId);
        } else {
            throw new Error(`Tool not found: ${name}`);
        }

        return {
            content: [{ type: "text", text: JSON.stringify(result, null, 2) }]
        };
    } catch (error: any) {
        return {
            content: [{ type: "text", text: `Error executing tool: ${error.message}` }],
            isError: true,
        };
    }
});

async function main() {
    const transport = new StdioServerTransport();
    await server.connect(transport);
    console.error("Google Ads MCP Server running on stdio");
}

main().catch((error) => {
    console.error("Fatal error:", error);
    process.exit(1);
});
