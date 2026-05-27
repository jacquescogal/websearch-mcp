import type { ServerNotification } from "@modelcontextprotocol/sdk/types.js";

export const ProgressStage = {
  SearchStart: "SEARCH_START"
} as const;

export type ProgressStage = (typeof ProgressStage)[keyof typeof ProgressStage];

type ProgressContext = {
  _meta?: {
    progressToken?: string | number;
  };
  sendNotification: (notification: ServerNotification) => Promise<void>;
};

export async function notifySearchStart(extra: ProgressContext): Promise<void> {
  const progressToken = extra._meta?.progressToken;
  if (progressToken === undefined) {
    return;
  }

  await extra.sendNotification({
    method: "notifications/progress",
    params: {
      progressToken,
      progress: 1,
      total: 1,
      message: ProgressStage.SearchStart,
      _meta: { stage: ProgressStage.SearchStart } as Record<string, unknown>
    }
  } as ServerNotification);
}
