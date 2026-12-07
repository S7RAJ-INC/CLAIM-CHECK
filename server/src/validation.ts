import { randomUUID } from "node:crypto";

export const voteChoices = ["REAL", "FAKE", "UNSURE"] as const;
export type VoteChoice = (typeof voteChoices)[number];

export interface SourceInput {
  title: string;
  url: string;
  publisher: string;
  excerpt: string;
}

export interface ClaimInput {
  headline: string;
  claim: string;
  context: string;
  source: SourceInput;
}

export interface TopicGroupInput {
  name: string;
  description: string;
  displayName: string;
}

export interface ChatTurn {
  role: "user" | "assistant";
  content: string;
}

export class InputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "InputError";
  }
}

function text(value: unknown, label: string, maximum: number, required = true): string {
  if (value === undefined || value === null) {
    value = "";
  }
  if (typeof value !== "string") {
    throw new InputError(`${label} must be text.`);
  }
  const cleaned = value.trim();
  if (required && cleaned.length === 0) {
    throw new InputError(`${label} is required.`);
  }
  if (cleaned.length > maximum) {
    throw new InputError(`${label} must be ${maximum} characters or fewer.`);
  }
  return cleaned;
}

export function validateSource(value: unknown): SourceInput {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new InputError("Provide a source with a title and URL.");
  }
  const input = value as Record<string, unknown>;
  const title = text(input.title, "Source title", 180);
  const url = text(input.url, "Source URL", 1000);
  const publisher = text(input.publisher, "Publisher", 180, false);
  const excerpt = text(input.excerpt, "Excerpt", 3000, false);

  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new InputError("Source URL must be an absolute HTTP or HTTPS URL.");
  }
  if (!["http:", "https:"].includes(parsed.protocol) || parsed.username || parsed.password) {
    throw new InputError("Source URL must be an absolute HTTP or HTTPS URL without credentials.");
  }

  return { title, url: parsed.toString(), publisher, excerpt };
}

export function validateClaim(value: unknown): ClaimInput {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new InputError("Provide a headline, claim, and source.");
  }
  const input = value as Record<string, unknown>;
  return {
    headline: text(input.headline, "Headline", 160),
    claim: text(input.claim, "Claim", 2000),
    context: text(input.context, "Context", 3000, false),
    source: validateSource(input.source),
  };
}

export function validateTopicGroup(value: unknown): TopicGroupInput {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new InputError("Provide a topic name and display name.");
  }
  const input = value as Record<string, unknown>;
  const name = text(input.name, "Topic name", 60);
  if (name.length < 3) {
    throw new InputError("Topic name must be at least 3 characters.");
  }
  if (["chat", "general", "general discussion", "misc", "miscellaneous", "random"].includes(name.toLowerCase())) {
    throw new InputError("Choose a specific subject for this verification group.");
  }
  return {
    name,
    description: text(input.description, "Description", 500, false),
    displayName: text(input.displayName, "Display name", 40),
  };
}

export function validateGroupMessage(value: unknown): string {
  return text(value, "Message", 1200);
}

export function validateChatTurns(value: unknown): ChatTurn[] {
  if (!Array.isArray(value) || value.length === 0 || value.length > 12) {
    throw new InputError("Send between 1 and 12 chat messages.");
  }
  const turns = value.map((item, index): ChatTurn => {
    if (!item || typeof item !== "object" || Array.isArray(item)) {
      throw new InputError("Each chat message must include a role and text.");
    }
    const turn = item as Record<string, unknown>;
    const expectedRole = index % 2 === 0 ? "user" : "assistant";
    if (turn.role !== expectedRole) {
      throw new InputError("Chat messages must alternate between user and assistant.");
    }
    return {
      role: expectedRole,
      content: text(turn.content, "Chat message", 1200),
    };
  });
  if (turns[turns.length - 1]?.role !== "user") {
    throw new InputError("Your latest chat message must be from you.");
  }
  return turns;
}

export function validateDisplayName(value: unknown): string {
  return text(value, "Display name", 40);
}

export function validateVoteChoice(value: unknown): VoteChoice {
  if (typeof value !== "string") {
    throw new InputError("Choose Real, Fake, or Unsure.");
  }
  const choice = value.toUpperCase();
  if (!voteChoices.includes(choice as VoteChoice)) {
    throw new InputError("Choose Real, Fake, or Unsure.");
  }
  return choice as VoteChoice;
}

export function validateVisitorId(value: unknown): string {
  if (typeof value !== "string" || value.length > 50) {
    throw new InputError("Refresh the page and try again.");
  }
  const normalized = value.toLowerCase();
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(normalized)) {
    throw new InputError("Refresh the page and try again.");
  }
  return normalized;
}

export function newVisitorId(): string {
  return randomUUID();
}
