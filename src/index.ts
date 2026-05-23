import OAuthProvider from "@cloudflare/workers-oauth-provider";
import { McpAgent } from "agents/mcp";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { GoogleTasksClient } from "./google-tasks";
import { GoogleHandler } from "./google-handler";
import type { Env, Props } from "./types";

const DEFAULT_LIST = "@default";

// Convertit une date YYYY-MM-DD en timestamp RFC 3339 attendu par Google Tasks.
// (Google Tasks ignore l'heure et ne retient que la date.)
function toDueDate(date: string): string {
  return new Date(`${date}T00:00:00.000Z`).toISOString();
}

export class GoogleTasksMCP extends McpAgent<Env, unknown, Props> {
  server = new McpServer({
    name: "AssisPerso Google Tasks",
    version: "1.0.0",
  });

  private tasks(): GoogleTasksClient {
    if (!this.props) {
      throw new Error("Session non authentifiée auprès de Google.");
    }
    return new GoogleTasksClient(
      this.props,
      this.env.GOOGLE_CLIENT_ID,
      this.env.GOOGLE_CLIENT_SECRET,
    );
  }

  async init() {
    this.server.tool(
      "list_task_lists",
      "Liste toutes les listes de tâches Google Tasks de l'utilisateur (avec leur ID).",
      {},
      async () => {
        const lists = await this.tasks().listTaskLists();
        const text = lists.length
          ? lists.map((l) => `- ${l.title} (id: ${l.id})`).join("\n")
          : "Aucune liste de tâches.";
        return { content: [{ type: "text", text }] };
      },
    );

    this.server.tool(
      "list_tasks",
      "Liste les tâches d'une liste. Par défaut, la liste principale et seulement les tâches non terminées.",
      {
        taskListId: z
          .string()
          .optional()
          .describe("ID de la liste (défaut : liste principale)"),
        showCompleted: z
          .boolean()
          .optional()
          .describe("Inclure les tâches terminées (défaut : false)"),
      },
      async ({ taskListId, showCompleted }) => {
        const items = await this.tasks().listTasks(
          taskListId ?? DEFAULT_LIST,
          showCompleted ?? false,
        );
        if (!items.length) {
          return { content: [{ type: "text", text: "Aucune tâche." }] };
        }
        const text = items
          .map((t) => {
            const check = t.status === "completed" ? "[x]" : "[ ]";
            const due = t.due ? ` (échéance : ${t.due.slice(0, 10)})` : "";
            return `${check} ${t.title}${due} — id: ${t.id}`;
          })
          .join("\n");
        return { content: [{ type: "text", text }] };
      },
    );

    this.server.tool(
      "create_task",
      "Crée une nouvelle tâche dans Google Tasks.",
      {
        title: z.string().describe("Titre de la tâche"),
        notes: z.string().optional().describe("Détails / notes de la tâche"),
        due: z
          .string()
          .regex(/^\d{4}-\d{2}-\d{2}$/, "Format attendu : YYYY-MM-DD")
          .optional()
          .describe("Date d'échéance au format YYYY-MM-DD"),
        taskListId: z
          .string()
          .optional()
          .describe("ID de la liste (défaut : liste principale)"),
      },
      async ({ title, notes, due, taskListId }) => {
        const body: { title: string; notes?: string; due?: string } = { title };
        if (notes) body.notes = notes;
        if (due) body.due = toDueDate(due);
        const task = await this.tasks().createTask(taskListId ?? DEFAULT_LIST, body);
        return {
          content: [
            { type: "text", text: `Tâche créée : "${task.title}" (id: ${task.id})` },
          ],
        };
      },
    );

    this.server.tool(
      "complete_task",
      "Marque une tâche comme terminée.",
      {
        taskId: z.string().describe("ID de la tâche à terminer"),
        taskListId: z
          .string()
          .optional()
          .describe("ID de la liste (défaut : liste principale)"),
      },
      async ({ taskId, taskListId }) => {
        const task = await this.tasks().completeTask(
          taskListId ?? DEFAULT_LIST,
          taskId,
        );
        return {
          content: [
            { type: "text", text: `Tâche terminée : "${task.title}"` },
          ],
        };
      },
    );
  }
}

export default new OAuthProvider({
  apiHandlers: {
    "/sse": GoogleTasksMCP.serveSSE("/sse"),
    "/mcp": GoogleTasksMCP.serve("/mcp"),
  },
  defaultHandler: GoogleHandler,
  authorizeEndpoint: "/authorize",
  tokenEndpoint: "/token",
  clientRegistrationEndpoint: "/register",
});
