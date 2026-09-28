import type { WidgetLook } from "./widget";

export type { WidgetLook };

export type Role = "owner" | "admin" | "member";

export type OrgSummary = {
  id: string;
  name: string;
  slug: string;
  plan: string;
  monthlyMessageLimit: number;
  role: Role;
};

export type Workspace = {
  userId: string;
  email: string | null;
  displayName: string;
  platformRole: "user" | "super_admin";
  orgs: OrgSummary[];
};

export type Bot = {
  id: string;
  organizationId: string;
  publicId: string;
  name: string;
  language: string;
  greeting: string;
  instructions: string;
  status: "active" | "paused";
  accent: string;
  chunkSize: number;
  chunkOverlap: number;
  topK: number;
  similarityThreshold: number;
  allowAllOrigins: boolean;
  widget: WidgetLook;
  domains: string[];
  role: Role;
  createdAt: string;
};

export type Source = {
  id: string;
  botId: string;
  kind: string;
  name: string;
  status: string;
  error: string | null;
  documentCount: number;
  chunkCount: number;
  updatedAt: string;
};

export type IntegrationConfig = {
  shop?: string;
  siteUrl?: string;
  baseUrl?: string;
  path?: string;
  tables?: string[];
};

export type IntegrationView = {
  id: string;
  provider: string;
  name: string;
  status: string;
  config: IntegrationConfig;
  hasSecret: boolean;
  lastError: string | null;
};

export type Citation = {
  title: string;
  url: string | null;
  snippet: string;
};

export type RetrievedChunk = Citation & { score: number };

export type ChatTurn = {
  answer: string;
  citations: Citation[];
  retrieved?: RetrievedChunk[];
  conversationId: string;
  messageId: string;
  unanswered: boolean;
  products?: ProductCard[];
};

export type ProductCard = {
  id: string;
  name: string;
  description: string;
  price: string | null;
  currency: string;
  imageUrl: string | null;
  productUrl: string | null;
  availability: string;
};

export type ConversationSummary = {
  id: string;
  visitorId: string;
  channel: string;
  origin: string | null;
  status: "open" | "answered" | "unanswered";
  updatedAt: string;
  preview: string;
};

export type ConversationMessage = {
  id: string;
  role: "user" | "assistant";
  content: string;
  citations: Citation[];
  unanswered: boolean;
  createdAt: string;
};

export type Analytics = {
  messages: number;
  conversations: number;
  unanswered: number;
  feedbackUp: number;
  feedbackDown: number;
  tokens: number;
  widgetSessions: number;
  lastWidgetOrigin: string | null;
  series: { day: string; messages: number }[];
  samples: { content: string; createdAt: string }[];
  used: number;
  limit: number;
};

export type Lead = {
  id: string;
  email: string;
  note: string;
  conversationId: string | null;
  createdAt: string;
};

export type Activity = {
  action: string;
  detail: string | null;
  target: string | null;
  createdAt: string;
};

export type Member = {
  id: string;
  userId: string;
  email: string | null;
  displayName: string;
  role: Role;
};

export type InvitationStatus = "pending" | "accepted" | "expired" | "canceled";

export type WorkspaceInvitation = {
  id: string;
  organizationId: string;
  email: string;
  role: Role;
  status: InvitationStatus;
  expiresAt: string;
  createdAt: string;
  invitedBy: string;
  invitedByName?: string;
  inviteUrl?: string;
};

export type InvitationDetails = {
  id: string;
  organizationId: string;
  organizationName: string;
  email: string;
  role: Role;
  status: InvitationStatus;
  expiresAt: string;
  invitedByName: string;
};

export type Overview = {
  bots: number;
  conversations: number;
  sourcesReady: number;
  sourcesError: number;
  used: number;
  limit: number;
  activity: Activity[];
};

export type PlatformInvitation = {
  id: string;
  email: string;
  role: "super_admin";
  status: InvitationStatus;
  expiresAt: string;
  createdAt: string;
  invitedBy: string;
  invitedByName?: string;
  inviteUrl?: string;
};

export type PlatformInvitationDetails = {
  id: string;
  email: string;
  role: "super_admin";
  status: InvitationStatus;
  expiresAt: string;
  invitedByName: string;
};

