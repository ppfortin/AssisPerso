import type { Props } from "./types";
import { refreshAccessToken } from "./utils";

const TASKS_API_BASE = "https://tasks.googleapis.com/tasks/v1";

export interface TaskList {
  id: string;
  title: string;
}

export interface Task {
  id: string;
  title: string;
  notes?: string;
  status?: "needsAction" | "completed";
  due?: string;
  completed?: string;
}

// Client Google Tasks. Gère le rafraîchissement automatique du jeton d'accès :
// le refresh_token (stable) provient des props de session, le jeton d'accès
// (durée ~1h) est mis en cache dans l'instance du Durable Object.
export class GoogleTasksClient {
  private accessToken: string;
  private expiry: number;

  constructor(
    private props: Props,
    private clientId: string,
    private clientSecret: string,
  ) {
    this.accessToken = props.googleAccessToken;
    this.expiry = props.googleTokenExpiry;
  }

  private async validToken(): Promise<string> {
    // Marge de 60s pour éviter d'utiliser un jeton sur le point d'expirer.
    if (Date.now() < this.expiry - 60_000) {
      return this.accessToken;
    }
    const refreshed = await refreshAccessToken({
      refreshToken: this.props.googleRefreshToken,
      clientId: this.clientId,
      clientSecret: this.clientSecret,
    });
    this.accessToken = refreshed.access_token;
    this.expiry = Date.now() + refreshed.expires_in * 1000;
    return this.accessToken;
  }

  private async request<T>(path: string, init?: RequestInit): Promise<T | null> {
    const token = await this.validToken();
    const resp = await fetch(`${TASKS_API_BASE}${path}`, {
      ...init,
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
        ...(init?.headers ?? {}),
      },
    });
    if (!resp.ok) {
      throw new Error(`API Google Tasks (${resp.status}): ${await resp.text()}`);
    }
    if (resp.status === 204) return null;
    return (await resp.json()) as T;
  }

  async listTaskLists(): Promise<TaskList[]> {
    const data = await this.request<{ items?: TaskList[] }>("/users/@me/lists");
    return data?.items ?? [];
  }

  async listTasks(taskListId: string, showCompleted: boolean): Promise<Task[]> {
    const params = new URLSearchParams({
      showCompleted: String(showCompleted),
      showHidden: String(showCompleted),
      maxResults: "100",
    });
    const data = await this.request<{ items?: Task[] }>(
      `/lists/${encodeURIComponent(taskListId)}/tasks?${params}`,
    );
    return data?.items ?? [];
  }

  async createTask(
    taskListId: string,
    body: { title: string; notes?: string; due?: string },
  ): Promise<Task> {
    const task = await this.request<Task>(
      `/lists/${encodeURIComponent(taskListId)}/tasks`,
      { method: "POST", body: JSON.stringify(body) },
    );
    return task as Task;
  }

  async completeTask(taskListId: string, taskId: string): Promise<Task> {
    const task = await this.request<Task>(
      `/lists/${encodeURIComponent(taskListId)}/tasks/${encodeURIComponent(taskId)}`,
      { method: "PATCH", body: JSON.stringify({ status: "completed" }) },
    );
    return task as Task;
  }
}
