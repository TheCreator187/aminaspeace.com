import { getAuthToken } from "./auth";

const API = "/api/v1";

function stripHtml(text: string): string {
  return text.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
}

function throwApiError(status: number, body: string): never {
  const trimmed = body.trim();
  if (trimmed.startsWith("{") || trimmed.startsWith("[")) {
    try {
      const parsed = JSON.parse(trimmed) as { detail?: string | { msg?: string }[] };
      if (typeof parsed.detail === "string") throw new Error(parsed.detail);
      if (Array.isArray(parsed.detail) && parsed.detail[0]?.msg) {
        throw new Error(parsed.detail.map((d) => d.msg).join("; "));
      }
    } catch (e) {
      if (e instanceof Error && e.name !== "SyntaxError") throw e;
    }
  }
  const plain = stripHtml(trimmed) || trimmed;
  throw new Error(plain.slice(0, 240) || `HTTP ${status}`);
}

async function readJson<T>(r: Response): Promise<T> {
  const text = await r.text();
  if (!text.trim()) throw new Error("Empty response from server");
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new Error(`Server returned invalid JSON (${r.status})`);
  }
}

function authHeaders(): HeadersInit {
  const token = getAuthToken();
  const h: HeadersInit = { "Content-Type": "application/json" };
  if (token) h.Authorization = `Bearer ${token}`;
  return h;
}

async function apiFetch(path: string, init?: RequestInit) {
  const r = await fetch(`${API}${path}`, {
    ...init,
    headers: { ...authHeaders(), ...init?.headers },
  });
  if (r.status === 401) throw new Error("SESSION_EXPIRED");
  if (!r.ok) {
    const body = await r.text();
    if (r.status === 504) {
      throw new Error("Server timed out (504). Deep scan fetches pages in small batches — retry or reduce search size.");
    }
    throwApiError(r.status, body);
  }
  return r;
}

export type LendingProduct =
  | "all"
  | "sba"
  | "mca"
  | "equipment"
  | "real_estate"
  | "personal"
  | "working_capital"
  | "line_of_credit"
  | "bridge";
export type CrmStatus = "new" | "contacted" | "qualified" | "proposal" | "won" | "lost";

export type Business = {
  id: number;
  name: string;
  website: string | null;
  phone: string | null;
  email: string | null;
  city: string | null;
  state: string | null;
  industry: string | null;
  lead_score: number;
  source: string | null;
  enrichment?: Record<string, unknown> | null;
  score_breakdown?: string[] | null;
  crm_status?: string;
};

export type CrmLead = Business & {
  crm_status: CrmStatus;
  crm_notes: string | null;
  assigned_to: string | null;
  tags: string[];
  next_follow_up: string | null;
  last_contacted: string | null;
  enrichment: Record<string, unknown> | null;
};

export type PipelineStats = {
  new: number;
  contacted: number;
  qualified: number;
  proposal: number;
  won: number;
  lost: number;
  total: number;
};

export async function startSearch(body: { state: string; city?: string }) {
  const r = await apiFetch("/search", { method: "POST", body: JSON.stringify(body) });
  return r.json() as Promise<{
    job_id: number;
    status: string;
    message: string;
  }>;
}

export async function fetchStateCities(state: string) {
  const r = await apiFetch(`/states/${encodeURIComponent(state)}/cities`);
  return r.json() as Promise<{ state: string; state_name: string; cities: { name: string }[] }>;
}

export async function pollJob(jobId: number) {
  const r = await apiFetch(`/search/${jobId}`);
  return r.json() as Promise<{
    status: string;
    result_count: number;
    error_message: string | null;
    sources_summary?: string | null;
    city?: string | null;
  }>;
}

export async function listSearchResults(jobId: number, limit = 200) {
  const r = await apiFetch(`/search/${jobId}/businesses?limit=${limit}`);
  return r.json() as Promise<Business[]>;
}

export async function listBusinesses(params: {
  city?: string;
  state?: string;
  industry?: string;
  owners_only?: boolean;
  small_business_only?: boolean;
  min_score?: number;
  loan_seekers_only?: boolean;
  min_loan_intent?: number;
  limit?: number;
  job_id?: number;
}) {
  const q = new URLSearchParams();
  if (params.city) q.set("city", params.city);
  if (params.state) q.set("state", params.state);
  if (params.industry) q.set("industry", params.industry);
  if (params.owners_only) q.set("owners_only", "true");
  if (params.small_business_only) q.set("small_business_only", "true");
  if (params.min_score != null) q.set("min_score", String(params.min_score));
  if (params.limit != null) q.set("limit", String(params.limit));
  if (params.job_id != null) q.set("job_id", String(params.job_id));
  if (params.loan_seekers_only) {
    q.set("loan_seekers_only", "true");
    if (params.min_loan_intent != null) q.set("min_loan_intent", String(params.min_loan_intent));
  }
  const r = await apiFetch(`/businesses?${q}`);
  return r.json() as Promise<Business[]>;
}

export async function fetchCrmLeads(params?: {
  status?: CrmStatus;
  q?: string;
  live_only?: boolean;
  hot_prospects_only?: boolean;
  min_loan_intent?: number;
  limit?: number;
  job_id?: number;
}) {
  const q = new URLSearchParams();
  if (params?.status) q.set("status", params.status);
  if (params?.q) q.set("q", params.q);
  q.set("live_only", String(params?.live_only !== false));
  if (params?.hot_prospects_only) {
    q.set("hot_prospects_only", "true");
    if (params.min_loan_intent != null) q.set("min_loan_intent", String(params.min_loan_intent));
  }
  if (params?.limit) q.set("limit", String(params.limit));
  const r = await apiFetch(`/crm/leads?${q}`);
  return r.json() as Promise<CrmLead[]>;
}

export async function fetchPipeline(): Promise<PipelineStats> {
  const r = await apiFetch("/crm/pipeline");
  return r.json() as Promise<PipelineStats>;
}

export async function updateCrmLead(
  id: number,
  patch: Partial<{
    crm_status: CrmStatus;
    crm_notes: string;
    assigned_to: string;
    tags: string[];
  }>,
) {
  const r = await apiFetch(`/crm/leads/${id}`, {
    method: "PATCH",
    body: JSON.stringify(patch),
  });
  return r.json() as Promise<CrmLead>;
}

export async function logCrmActivity(
  id: number,
  body: { channel: string; subject?: string; notes?: string },
) {
  const r = await apiFetch(`/crm/leads/${id}/activities`, {
    method: "POST",
    body: JSON.stringify(body),
  });
  return r.json();
}

export async function deleteCrmLead(id: number) {
  await apiFetch(`/crm/leads/${id}`, { method: "DELETE" });
}

export type ManualLeadInput = {
  name: string;
  city?: string;
  state?: string;
  phone?: string;
  email?: string;
  website?: string;
  industry?: string;
  crm_notes?: string;
  source_note?: string;
  assigned_to?: string;
  lead_score?: number;
};

export async function createManualLead(body: ManualLeadInput) {
  const r = await apiFetch("/crm/leads/manual", {
    method: "POST",
    body: JSON.stringify(body),
  });
  return r.json() as Promise<CrmLead>;
}

export async function deleteCrmLeadsBulk(ids: number[]) {
  const r = await apiFetch("/crm/leads/bulk-delete", {
    method: "POST",
    body: JSON.stringify({ ids }),
  });
  return r.json() as Promise<{ status: string; count: number }>;
}


export type CrmCsvImportResult = {
  imported: number;
  skipped: number;
  errors: string[];
  target_username?: string | null;
};

export async function importPipelineCsv(file: File, targetUsername?: string): Promise<CrmCsvImportResult> {
  const fd = new FormData();
  fd.append("file", file);
  if (targetUsername?.trim()) fd.append("target_username", targetUsername.trim());
  const token = getAuthToken();
  const headers: HeadersInit = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  const r = await fetch(`${API}/crm/import/csv`, { method: "POST", headers, body: fd });
  if (r.status === 401) throw new Error("SESSION_EXPIRED");
  if (!r.ok) {
    const body = await r.text();
    throwApiError(r.status, body);
  }
  return readJson<CrmCsvImportResult>(r);
}

export async function exportPipelineCsvBlob(params?: {
  status?: CrmStatus;
  q?: string;
  hot_prospects_only?: boolean;
  min_loan_intent?: number;
  live_only?: boolean;
}): Promise<Blob> {
  const q = new URLSearchParams();
  if (params?.status) q.set("status", params.status);
  if (params?.q) q.set("q", params.q);
  q.set("live_only", String(params?.live_only !== false));
  if (params?.hot_prospects_only) {
    q.set("hot_prospects_only", "true");
    if (params.min_loan_intent != null) q.set("min_loan_intent", String(params.min_loan_intent));
  }
  const token = getAuthToken();
  const qs = q.toString();
  const r = await fetch(`${API}/crm/export/csv${qs ? `?${qs}` : ""}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (r.status === 401) throw new Error("SESSION_EXPIRED");
  if (!r.ok) throw new Error("Pipeline export failed");
  return r.blob();
}

export async function exportCsvBlob(): Promise<Blob> {
  const token = getAuthToken();
  const r = await fetch(`${API}/export/csv`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!r.ok) throw new Error("Export failed");
  return r.blob();
}

export async function submitPersonalInquiry(body: Record<string, unknown>) {
  const r = await fetch(`${API}/inquiries/personal`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!r.ok) {
    const body = await r.text();
    if (r.status === 504) {
      throw new Error("Server timed out (504). Deep scan fetches pages in small batches — retry or reduce search size.");
    }
    throwApiError(r.status, body);
  }
  return r.json();
}

export async function optOut(body: { email?: string; phone?: string; reason?: string }) {
  const r = await fetch(`${API}/opt-out`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!r.ok) {
    const body = await r.text();
    if (r.status === 504) {
      throw new Error("Server timed out (504). Deep scan fetches pages in small batches — retry or reduce search size.");
    }
    throwApiError(r.status, body);
  }
  return r.json();
}

export function sourceLabel(source: string | null): string {
  if (!source) return "Live";
  if (source === "osm_owner_tags") return "OSM · Owner";
  if (source === "statewide_osm") return "Statewide · OSM";
  if (source === "openstreetmap_live") return "Live · OSM";
  if (source === "openstreetmap_broad") return "Live · Map";
  return source.replace(/_/g, " ");
}

export type ApplicantStatus = "new" | "contacted" | "qualified" | "proposal" | "won" | "lost";

export type PersonalApplicant = {
  id: number;
  full_name: string;
  email: string;
  phone: string | null;
  city: string | null;
  state: string | null;
  loan_purpose: string | null;
  amount_requested: number | null;
  consent_marketing: boolean;
  consent_privacy: boolean;
  tcpa_consent: boolean;
  notes: string | null;
  status: ApplicantStatus;
  assigned_to: string | null;
  created_at: string;
  applicant_type: "personal";
};

export type BusinessApplicant = {
  id: number;
  business_name: string;
  contact_name: string;
  email: string;
  phone: string | null;
  city: string | null;
  state: string | null;
  industry: string | null;
  loan_purpose: string | null;
  amount_requested: number | null;
  annual_revenue: string | null;
  time_in_business: string | null;
  product_interest: string | null;
  consent_marketing: boolean;
  consent_privacy: boolean;
  tcpa_consent: boolean;
  notes: string | null;
  status: ApplicantStatus;
  assigned_to: string | null;
  created_at: string;
  applicant_type: "business";
};

export type ApplicantStats = {
  personal_total: number;
  personal_new: number;
  business_total: number;
  business_new: number;
  total: number;
};

export async function fetchApplicantStats(): Promise<ApplicantStats> {
  const r = await apiFetch("/inquiries/stats");
  return r.json() as Promise<ApplicantStats>;
}

export async function fetchPersonalApplicants(params?: { status?: string; q?: string }) {
  const q = new URLSearchParams();
  if (params?.status) q.set("status", params.status);
  if (params?.q) q.set("q", params.q);
  const r = await apiFetch(`/inquiries/personal?${q}`);
  return r.json() as Promise<PersonalApplicant[]>;
}

export async function fetchBusinessApplicants(params?: { status?: string; q?: string }) {
  const q = new URLSearchParams();
  if (params?.status) q.set("status", params.status);
  if (params?.q) q.set("q", params.q);
  const r = await apiFetch(`/inquiries/business?${q}`);
  return r.json() as Promise<BusinessApplicant[]>;
}

export async function updatePersonalApplicant(
  id: number,
  patch: Partial<{ status: ApplicantStatus; notes: string; assigned_to: string }>,
) {
  const r = await apiFetch(`/inquiries/personal/${id}`, {
    method: "PATCH",
    body: JSON.stringify(patch),
  });
  return r.json() as Promise<PersonalApplicant>;
}

export async function updateBusinessApplicant(
  id: number,
  patch: Partial<{ status: ApplicantStatus; notes: string; assigned_to: string }>,
) {
  const r = await apiFetch(`/inquiries/business/${id}`, {
    method: "PATCH",
    body: JSON.stringify(patch),
  });
  return r.json() as Promise<BusinessApplicant>;
}

export async function submitBusinessInquiry(body: Record<string, unknown>) {
  const r = await fetch(`${API}/inquiries/business`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!r.ok) {
    const body = await r.text();
    if (r.status === 504) {
      throw new Error("Server timed out (504). Deep scan fetches pages in small batches — retry or reduce search size.");
    }
    throwApiError(r.status, body);
  }
  return r.json();
}

export { isHotProspect as isLoanSeeker, interceptLabel, interceptTier } from "./loanIntercept";
export function loanIntentScore(enrichment: Record<string, unknown> | null | undefined): number {
  return Number(enrichment?.loan_intent_score ?? 0);
}

export async function fetchPageSnapshots(
  businessIds: number[],
  product: LendingProduct = "sba",
  deepWebScan = false,
) {
  const r = await apiFetch("/leads/page-snapshots", {
    method: "POST",
    body: JSON.stringify({ business_ids: businessIds, product, deep_web_scan: deepWebScan }),
  });
  return r.json() as Promise<{ id: number; website: string | null; pages: Record<string, unknown>[] }[]>;
}

export async function enrichBatch(
  updates: {
    id: number;
    enrichment: Record<string, unknown>;
    lead_score: number;
    email?: string;
    phone?: string;
  }[],
) {
  const r = await apiFetch("/leads/enrich-batch", {
    method: "POST",
    body: JSON.stringify({ updates }),
  });
  return r.json() as Promise<{ updated: number }>;
}


export type ApplicationStatus = "new" | "contacted" | "qualified" | "proposal" | "won" | "lost";

export type PureCapitalAttachment = {
  name: string;
  relative: string;
  kind: "image" | "pdf" | "other";
};

export type PureCapitalApplication = {
  id: number;
  external_file: string;
  contact_name: string;
  business_name: string;
  email: string;
  phone: string | null;
  city: string | null;
  state: string | null;
  zip_code: string | null;
  funding_amount: string | null;
  loan_type: string | null;
  funds_purpose: string | null;
  business_type: string | null;
  years_in_business: string | null;
  monthly_revenue: string | null;
  ein: string | null;
  source_page: string | null;
  referred_by: string | null;
  link_from?: string | null;
  message: string | null;
  ssn_last4: string | null;
  status: ApplicationStatus;
  notes: string | null;
  assigned_to: string | null;
  submitted_at: string | null;
  synced_at: string;
  created_at: string;
  source: string;
  raw_payload?: Record<string, unknown> | null;
  prequal_fields?: Record<string, string>;
  attachments?: PureCapitalAttachment[];
};

export type PureFinanceStats = { total: number; new: number; pre_applications_total?: number; pre_applications_new?: number };

export async function fetchPureFinanceStats() {
  const r = await apiFetch("/inquiries/purecapital/stats");
  return r.json() as Promise<PureFinanceStats>;
}

export type PureFinanceSyncResult = {
  imported: number;
  updated: number;
  skipped: number;
  marked_processed?: number;
  directory?: string;
  error?: string;
};

export async function syncPureCapitalApplications(syncMode?: "all" | "legacy" | "prequal") {
  const q = syncMode ? `?sync_mode=${encodeURIComponent(syncMode)}` : "";
  const r = await apiFetch(`/inquiries/purecapital/sync${q}`, { method: "POST" });
  return r.json() as Promise<PureFinanceSyncResult>;
}


export function pureCapitalFileUrl(appId: number, relative: string) {
  const q = encodeURIComponent(relative);
  return `/api/v1/inquiries/purecapital/${appId}/files/${q}`;
}

export async function fetchPureCapitalFileBlob(appId: number, relative: string) {
  const token = getAuthToken();
  const r = await fetch(pureCapitalFileUrl(appId, relative), {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (r.status === 401) throw new Error("SESSION_EXPIRED");
  if (!r.ok) throw new Error(`Unable to load file (${r.status})`);
  return r.blob();
}

export async function fetchPureCapitalApplications(params?: {
  sync?: boolean;
  status?: string;
  q?: string;
  referred_by?: string;
  has_referral?: boolean;
  source?: "prequal" | "website";
}) {
  const q = new URLSearchParams();
  q.set("sync", String(params?.sync !== false));
  if (params?.status) q.set("status", params.status);
  if (params?.q) q.set("q", params.q);
  if (params?.referred_by) q.set("referred_by", params.referred_by);
  if (params?.has_referral === true) q.set("has_referral", "true");
  if (params?.has_referral === false) q.set("has_referral", "false");
  if (params?.source) q.set("source", params.source);
  const r = await apiFetch(`/inquiries/purecapital?${q}`);
  return r.json() as Promise<PureCapitalApplication[]>;
}

export async function updatePureCapitalApplication(
  id: number,
  body: { status?: ApplicationStatus; notes?: string; assigned_to?: string },
) {
  const r = await apiFetch(`/inquiries/purecapital/${id}`, {
    method: "PATCH",
    body: JSON.stringify(body),
  });
  return r.json() as Promise<PureCapitalApplication>;
}


export async function deletePureCapitalApplication(id: number) {
  const r = await apiFetch(`/inquiries/purecapital/${id}`, { method: "DELETE" });
  if (!r.ok && r.status !== 204) {
    throw new Error(`Delete failed (${r.status})`);
  }
}

export type TeamUser = {
  username: string;
  role: string;
  is_active: boolean;
  nickname?: string | null;
  display_name?: string | null;
  email?: string | null;
  phone?: string | null;
  address?: string | null;
  emergency_contact_name?: string | null;
  linkedin?: string | null;
  avatar_url?: string | null;
};
export type UserProfile = {
  username: string;
  role: string;
  nickname: string | null;
  display_name: string | null;
  email: string | null;
  phone: string | null;
  address: string | null;
  emergency_contact_name: string | null;
  linkedin: string | null;
  avatar_url: string | null;
};

export type UserProfileUpdate = {
  nickname?: string | null;
  display_name?: string | null;
  email?: string | null;
  phone?: string | null;
  address?: string | null;
  emergency_contact_name?: string | null;
  linkedin?: string | null;
};

export async function fetchMyProfile() {
  const r = await apiFetch("/profile/me");
  return r.json() as Promise<UserProfile>;
}

export async function updateMyProfile(body: UserProfileUpdate) {
  const r = await apiFetch("/profile/me", { method: "PATCH", body: JSON.stringify(body) });
  return r.json() as Promise<UserProfile>;
}

export async function uploadMyAvatar(file: File) {
  const fd = new FormData();
  fd.append("file", file);
  const token = getAuthToken();
  const headers: HeadersInit = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  const r = await fetch(`${API}/profile/me/avatar`, { method: "POST", headers, body: fd });
  if (r.status === 401) throw new Error("SESSION_EXPIRED");
  if (!r.ok) {
    const body = await r.text();
    throwApiError(r.status, body);
  }
  return r.json() as Promise<UserProfile>;
}

export async function deleteMyAvatar() {
  const r = await apiFetch("/profile/me/avatar", { method: "DELETE" });
  return r.json() as Promise<UserProfile>;
}

export async function fetchUserProfile(username: string) {
  const r = await apiFetch(`/profile/users/${encodeURIComponent(username)}`);
  return r.json() as Promise<UserProfile>;
}

export async function updateUserProfile(username: string, body: UserProfileUpdate) {
  const r = await apiFetch(`/profile/users/${encodeURIComponent(username)}`, {
    method: "PATCH",
    body: JSON.stringify(body),
  });
  return r.json() as Promise<UserProfile>;
}

export async function uploadUserAvatar(username: string, file: File) {
  const fd = new FormData();
  fd.append("file", file);
  const token = getAuthToken();
  const headers: HeadersInit = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  const r = await fetch(`${API}/profile/users/${encodeURIComponent(username)}/avatar`, {
    method: "POST",
    headers,
    body: fd,
  });
  if (r.status === 401) throw new Error("SESSION_EXPIRED");
  if (!r.ok) {
    const body = await r.text();
    throwApiError(r.status, body);
  }
  return r.json() as Promise<UserProfile>;
}

export async function deleteUserAvatar(username: string) {
  const r = await apiFetch(`/profile/users/${encodeURIComponent(username)}/avatar`, { method: "DELETE" });
  return r.json() as Promise<UserProfile>;
}

export async function resetAllAvatars() {
  const r = await apiFetch("/admin/avatars/reset", { method: "POST" });
  return r.json() as Promise<{ status: string; files_removed: number }>;
}


export type WorkspaceShare = { id: number; owner_username: string; grantee_username: string; granted_by: string };

export async function fetchTeamUsers() {
  const r = await apiFetch("/admin/users");
  return r.json() as Promise<TeamUser[]>;
}

export async function createTeamUser(body: { username: string; password: string; role: string }) {
  const r = await apiFetch("/admin/users", { method: "POST", body: JSON.stringify(body) });
  return r.json() as Promise<TeamUser>;
}

export async function updateTeamUser(username: string, body: { password?: string; role?: string; is_active?: boolean } & UserProfileUpdate) {
  const r = await apiFetch(`/admin/users/${encodeURIComponent(username)}`, { method: "PATCH", body: JSON.stringify(body) });
  return r.json() as Promise<TeamUser>;
}

export async function deleteTeamUser(username: string) {
  await apiFetch(`/admin/users/${encodeURIComponent(username)}`, { method: "DELETE" });
}

export async function fetchWorkspaceShares() {
  const r = await apiFetch("/admin/shares");
  return r.json() as Promise<WorkspaceShare[]>;
}

export async function grantWorkspaceShare(owner_username: string, grantee_username: string) {
  const r = await apiFetch("/admin/shares", {
    method: "POST",
    body: JSON.stringify({ owner_username, grantee_username }),
  });
  return r.json() as Promise<WorkspaceShare>;
}

export async function deleteWorkspaceShare(shareId: number) {
  await apiFetch(`/admin/shares/${shareId}`, { method: "DELETE" });
}


export type UserSessionLog = {
  id: number;
  session_id: string;
  username: string;
  role: string;
  ip_address: string | null;
  user_agent: string | null;
  status: string;
  login_at: string;
  logout_at: string | null;
  last_seen_at: string | null;
  activity_count: number;
  activities?: { at: string; type: string; detail: string; meta?: Record<string, unknown> }[];
  login_meta?: Record<string, unknown>;
};

export async function logoutSession() {
  await apiFetch("/auth/logout", { method: "POST" });
}

export async function logSessionActivity(type: string, detail: string, meta?: Record<string, unknown>) {
  try {
    await apiFetch("/auth/session/activity", {
      method: "POST",
      body: JSON.stringify({ type, detail, meta }),
    });
  } catch {
    /* ignore */
  }
}

export async function fetchSessionLogs(params?: { username?: string; active_only?: boolean; limit?: number }) {
  const q = new URLSearchParams();
  if (params?.username) q.set("username", params.username);
  if (params?.active_only) q.set("active_only", "true");
  if (params?.limit) q.set("limit", String(params.limit));
  const r = await apiFetch(`/admin/sessions?${q}`);
  return r.json() as Promise<UserSessionLog[]>;
}

export async function fetchSessionDetail(sessionId: string) {
  const r = await apiFetch(`/admin/sessions/${encodeURIComponent(sessionId)}`);
  return r.json() as Promise<UserSessionLog>;
}



export type MessageAuthor = {
  username: string;
  nickname: string | null;
  display_name: string | null;
  avatar_url: string | null;
  role: string;
};

export type MessageAttachment = {
  id: number;
  filename: string;
  content_type: string;
  size_bytes: number;
  url: string;
};

export type TeamMessageItem = {
  id: number;
  conversation_id: number | null;
  body: string | null;
  created_at: string;
  author: MessageAuthor;
  attachments: MessageAttachment[];
};

export type TeamMessageList = {
  messages: TeamMessageItem[];
  latest_id: number;
};

export type MessageParticipant = MessageAuthor;

export type ConversationMember = MessageParticipant;

export type ConversationSummary = {
  id: number;
  kind: "direct" | "group";
  name: string | null;
  title: string;
  members: ConversationMember[];
  last_message: TeamMessageItem | null;
  updated_at: string;
  unread_count: number;
};

export type ConversationList = {
  conversations: ConversationSummary[];
};

export type ConversationDetail = {
  id: number;
  kind: "direct" | "group";
  name: string | null;
  title: string;
  members: ConversationMember[];
  created_at: string;
  updated_at: string;
};

export async function fetchUnreadMessageCount() {
  const r = await apiFetch("/messages/unread-count");
  return r.json() as Promise<{ total: number }>;
}

export async function markConversationRead(conversationId: number, messageId?: number) {
  await apiFetch(`/messages/conversations/${conversationId}/read`, {
    method: "POST",
    body: JSON.stringify({ message_id: messageId ?? null }),
  });
}

export async function fetchMessageAttachmentBlob(attachmentId: number): Promise<Blob> {
  const token = getAuthToken();
  const headers: HeadersInit = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  const r = await fetch(`${API}/messages/attachments/${attachmentId}`, { headers });
  if (r.status === 401) throw new Error("SESSION_EXPIRED");
  if (!r.ok) {
    const text = await r.text();
    throwApiError(r.status, text);
  }
  return r.blob();
}

export async function fetchMessageParticipants() {
  const r = await apiFetch("/messages/participants");
  return r.json() as Promise<MessageParticipant[]>;
}

export async function fetchConversations() {
  const r = await apiFetch("/messages/conversations");
  return r.json() as Promise<ConversationList>;
}

export async function createConversation(body: {
  kind: "direct" | "group";
  name?: string | null;
  member_usernames: string[];
}) {
  const r = await apiFetch("/messages/conversations", {
    method: "POST",
    body: JSON.stringify(body),
  });
  return r.json() as Promise<ConversationDetail>;
}

export async function fetchConversationMessages(
  conversationId: number,
  params?: { after_id?: number; limit?: number },
) {
  const q = new URLSearchParams();
  if (params?.after_id) q.set("after_id", String(params.after_id));
  if (params?.limit) q.set("limit", String(params.limit));
  const suffix = q.toString() ? `?${q}` : "";
  const r = await apiFetch(`/messages/conversations/${conversationId}/messages${suffix}`);
  return r.json() as Promise<TeamMessageList>;
}

export async function postConversationMessage(conversationId: number, body: string, files: File[] = []) {
  const fd = new FormData();
  fd.append("body", body);
  for (const file of files) fd.append("files", file);
  const token = getAuthToken();
  const headers: HeadersInit = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  const r = await fetch(`${API}/messages/conversations/${conversationId}/messages`, {
    method: "POST",
    headers,
    body: fd,
  });
  if (r.status === 401) throw new Error("SESSION_EXPIRED");
  if (!r.ok) {
    const text = await r.text();
    throwApiError(r.status, text);
  }
  return r.json() as Promise<TeamMessageItem>;
}

export async function deleteTeamMessage(messageId: number) {
  await apiFetch(`/messages/${messageId}`, { method: "DELETE" });
}

export async function deleteConversation(conversationId: number) {
  const r = await apiFetch(`/messages/conversations/${conversationId}`, { method: "DELETE" });
  return r.json() as Promise<{ conversation_id: number; messages_removed: number }>;
}

export async function clearConversationHistory(conversationId: number) {
  const r = await apiFetch(`/messages/conversations/${conversationId}/messages`, { method: "DELETE" });
  return r.json() as Promise<{ removed: number }>;
}

export async function downloadMessageAttachment(attachmentId: number, filename: string) {
  const token = getAuthToken();
  const headers: HeadersInit = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  const r = await fetch(`${API}/messages/attachments/${attachmentId}`, { headers });
  if (r.status === 401) throw new Error("SESSION_EXPIRED");
  if (!r.ok) {
    const text = await r.text();
    throwApiError(r.status, text);
  }
  const blob = await r.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}


export type PitchDraft = {
  opening: string;
  qualifying: string;
  productFit: string;
  featuresBenefits: string;
  close: string;
};

export type TrainingProgress = {
  username: string;
  onboarding_completed: boolean;
  completed_modules: string[];
  pitch_draft: PitchDraft;
  updated_at: string | null;
};

export type AdminTrainingProgress = TrainingProgress & {
  role: string;
  is_active: boolean;
  completed_count: number;
  progress_pct: number;
  pitch_sections_filled: number;
};

export async function fetchTrainingProgress() {
  const r = await apiFetch("/training/progress");
  return readJson<TrainingProgress>(r);
}

export async function saveTrainingProgress(body: {
  onboarding_completed?: boolean;
  completed_modules?: string[];
  pitch_draft?: PitchDraft;
}) {
  const r = await apiFetch("/training/progress", { method: "PUT", body: JSON.stringify(body) });
  return readJson<TrainingProgress>(r);
}

export async function fetchAdminTrainingProgress() {
  const r = await apiFetch("/admin/training-progress");
  return readJson<AdminTrainingProgress[]>(r);
}



export type PrequalifyLink = { username: string; url: string };
export type AdminPrequalifyLink = PrequalifyLink & { role: string; is_active: boolean };

export async function fetchPrequalifyLink() {
  const r = await apiFetch("/training/prequalify-link");
  return readJson<PrequalifyLink>(r);
}

export async function fetchAdminPrequalifyLinks() {
  const r = await apiFetch("/training/prequalify-links");
  return readJson<AdminPrequalifyLink[]>(r);
}



export type CalendarEventColor = "blue" | "green" | "amber" | "rose" | "violet" | "slate";

export type CalendarEvent = {
  id: number;
  title: string;
  description: string | null;
  location: string | null;
  starts_at: string;
  ends_at: string;
  all_day: boolean;
  created_by: string;
  color: CalendarEventColor | string | null;
  attendee_usernames: string[];
  created_at: string;
  updated_at: string;
};

export type CalendarParticipant = {
  username: string;
  nickname: string | null;
  display_name: string | null;
  avatar_url: string | null;
  role: string;
};

export async function fetchCalendarParticipants() {
  const r = await apiFetch("/calendar/participants");
  return readJson<CalendarParticipant[]>(r);
}

export async function fetchCalendarEvents(start: string, end: string) {
  const q = new URLSearchParams({ start, end });
  const r = await apiFetch(`/calendar/events?${q}`);
  return readJson<{ events: CalendarEvent[] }>(r);
}

export async function createCalendarEvent(body: {
  title: string;
  description?: string | null;
  location?: string | null;
  starts_at: string;
  ends_at: string;
  all_day?: boolean;
  color?: CalendarEventColor;
  attendee_usernames?: string[];
}) {
  const r = await apiFetch("/calendar/events", { method: "POST", body: JSON.stringify(body) });
  return readJson<CalendarEvent>(r);
}

export async function updateCalendarEvent(
  id: number,
  body: Partial<{
    title: string;
    description: string | null;
    location: string | null;
    starts_at: string;
    ends_at: string;
    all_day: boolean;
    color: CalendarEventColor;
    attendee_usernames: string[];
  }>,
) {
  const r = await apiFetch(`/calendar/events/${id}`, { method: "PATCH", body: JSON.stringify(body) });
  return readJson<CalendarEvent>(r);
}

export async function deleteCalendarEvent(id: number) {
  await apiFetch(`/calendar/events/${id}`, { method: "DELETE" });
}

export type OpenAchStatus = {
  enabled: boolean;
  reachable: boolean;
  embed_path: string;
};

export async function fetchOpenAchStatus() {
  const r = await apiFetch("/admin/openach/status");
  return readJson<OpenAchStatus>(r);
}

export async function grantOpenAchAccess() {
  const r = await fetch(`${API}/admin/openach/grant`, {
    method: "POST",
    headers: authHeaders(),
    credentials: "include",
  });
  if (r.status === 401) throw new Error("SESSION_EXPIRED");
  if (!r.ok) {
    const body = await r.text();
    throwApiError(r.status, body);
  }
  return readJson<{ embed_url: string; username: string }>(r);
}

export async function revokeOpenAchAccess() {
  const r = await fetch(`${API}/admin/openach/revoke`, {
    method: "POST",
    headers: authHeaders(),
    credentials: "include",
  });
  if (!r.ok && r.status !== 401) {
    const body = await r.text();
    throwApiError(r.status, body);
  }
}

export type OpenAchLoginInfo = {
  username: string;
  password_configured: boolean;
  note: string;
};

export async function fetchOpenAchLoginInfo() {
  const r = await apiFetch("/admin/openach/login-info");
  return readJson<OpenAchLoginInfo>(r);
}

export async function fetchOpenAchLoginPassword() {
  const r = await apiFetch("/admin/openach/login-info/password");
  return readJson<{ password: string }>(r);
}

export type VoipPstnConfig = {
  enabled: boolean;
  phone_number: string | null;
  inbound_enabled: boolean;
};

export type VoipAccessToken = {
  token: string;
  identity: string;
  phone_number: string | null;
};

export async function fetchVoipPstnConfig() {
  const r = await apiFetch("/voip/config");
  return r.json() as Promise<VoipPstnConfig>;
}

export async function fetchVoipAccessToken() {
  const r = await apiFetch("/voip/token", { method: "POST" });
  return r.json() as Promise<VoipAccessToken>;
}

export type VoipDirectoryUser = {
  username: string;
  display_name: string | null;
  role: string;
  is_active: boolean;
};

export type VoipSignalMessage = {
  at: number;
  sender: string;
  kind: string;
  payload: Record<string, unknown>;
};

export async function fetchVoipDirectory() {
  const r = await apiFetch("/voip/directory");
  return r.json() as Promise<VoipDirectoryUser[]>;
}

export async function postVoipSignal(roomId: string, kind: string, payload: Record<string, unknown>) {
  const r = await apiFetch(`/voip/signal/${encodeURIComponent(roomId)}`, {
    method: "POST",
    body: JSON.stringify({ kind, payload }),
  });
  return r.json() as Promise<{ status: string; at: number }>;
}

export async function fetchVoipSignals(roomId: string, since = 0) {
  const r = await apiFetch(`/voip/signal/${encodeURIComponent(roomId)}?since=${since}`);
  return r.json() as Promise<{ messages: VoipSignalMessage[] }>;
}

