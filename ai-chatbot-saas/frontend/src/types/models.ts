export type User = {
  id: string;
  email: string;
  full_name: string;
  is_platform_admin: boolean;
};

export type Session = {
  token: string;
  user: User;
  organizationId: string;
  organizationName: string;
  role: string;
};

export type Bot = {
  id: string;
  public_id: string;
  name: string;
  language: string;
  greeting: string;
  instructions: string;
  status: "active" | "paused";
  primary_color: string;
  domains: string[];
};

export type Source = {
  id: string;
  name: string;
  kind: string;
  status: string;
  error: string | null;
  document_count: number;
};
