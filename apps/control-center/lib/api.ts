import { friendlyError } from "@pmp/format";
/**
 * Where the API is (production readiness). The browser always calls `/api/v1` on the
 * app's own address — the web server in production (Caddy) and Next's rewrite in
 * development pass it to the API — so the session cookie belongs to this site and one
 * build runs on any domain. Server-rendered code has no "own address" to call, so it
 * uses the API's internal origin, read at run time rather than baked into the build.
 */
const BASE =
  typeof window === "undefined"
    ? `${process.env.API_INTERNAL_ORIGIN ?? "http://localhost:4000"}/api/v1`
    : "/api/v1";
/** For URLs placed in the page (links, images): always the browser's path. */
const BROWSER_BASE = "/api/v1";

export class ApiError extends Error {
  constructor(
    readonly code: string,
    message: string,
    readonly status: number,
    readonly detail?: Record<string, unknown>,
  ) {
    super(message);
  }
}

/**
 * One fetch wrapper for both halves of the app. In a server component the
 * browser's cookie has to be forwarded explicitly; in the browser it travels on
 * its own once credentials are included.
 */
async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const onServer = typeof window === "undefined";
  const headers: Record<string, string> = {
    "content-type": "application/json",
    ...((init?.headers as Record<string, string>) ?? {}),
  };

  if (onServer) {
    // Imported dynamically: a static import would pull next/headers into the
    // client bundle, which the client components that share this module cannot
    // have.
    const { cookies } = await import("next/headers");
    const jar = await cookies();
    const cookieHeader = jar
      .getAll()
      .map((entry) => `${entry.name}=${entry.value}`)
      .join("; ");
    if (cookieHeader) headers.cookie = cookieHeader;
  }

  const response = await fetch(`${BASE}${path}`, {
    ...init,
    cache: "no-store",
    ...(onServer ? {} : { credentials: "include" as const }),
    headers,
  });

  const body: unknown = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = body as { code?: string; message?: string; detail?: Record<string, unknown> };
    throw new ApiError(
      error.code ?? "unknown",
      friendlyError(error.code, error.message, response.status),
      response.status,
      error.detail,
    );
  }
  return body as T;
}

export type Principal = {
  kind: "staff";
  user_id: string;
  email: string;
  display_name: string;
  roles: string[];
  /** Root admin (D-100): every event and every account. */
  is_root_admin: boolean;
  client_ids: string[];
  /** Which roles are held on which event — per-event, unlike `roles`. */
  event_roles: { event_id: string; role: string }[];
  /** Events a client-only account may open. Empty for DXG staff. */
  client_events: { id: string; name: string }[];
  must_change_password: boolean;
  mfa_enrolled: boolean;
  /** Staff, or a speaker with a persistent sign-in (D-146) who reaches only their own presentations. */
  account_kind: "staff" | "speaker";
  /** Which kind of DXG account (D-151); decides which screens the sidebar offers. */
  staff_kind: "root_admin" | "support" | "technician" | "client" | null;
};

export const getSession = () => request<{ principal: Principal }>("/auth/session");

export type LoginResult =
  /** `speaker_site` comes with a speaker's sign-in (D-148): their session lives there, not here. */
  | { step: "signed_in"; principal: Principal; speaker_site?: string }
  | { step: "mfa_required" };

export const login = (email: string, password: string) =>
  request<LoginResult>("/auth/login", {
    method: "POST",
    body: JSON.stringify({ email, password }),
  });

export const verifyMfa = (code: string) =>
  request<{
    step: "signed_in";
    principal: Principal;
    used_recovery_code: boolean;
    remaining_recovery_codes: number;
  }>("/auth/mfa/verify", { method: "POST", body: JSON.stringify({ code }) });

export type Enrolment = {
  secret: string;
  secret_grouped: string;
  otpauth_uri: string;
  account: string;
};

export const startMfaEnrolment = () => request<Enrolment>("/auth/mfa/start", { method: "POST" });

export const confirmMfaEnrolment = (code: string) =>
  request<{ recovery_codes: string[] }>("/auth/mfa/confirm", {
    method: "POST",
    body: JSON.stringify({ code }),
  });

export const logout = () => request<void>("/auth/logout", { method: "POST" });

export const changePassword = (currentPassword: string, newPassword: string) =>
  request<{ changed: true }>("/auth/password", {
    method: "POST",
    body: JSON.stringify({ current_password: currentPassword, new_password: newPassword }),
  });

export type IssuedCredential = {
  speaker_id: string;
  speaker: string;
  email: string | null;
  access_code: string;
  code_hint: string;
  link: string;
  expires_at: string;
};

export const issueCredential = (speakerId: string) =>
  request<IssuedCredential>(`/speakers/${speakerId}/credentials`, { method: "POST" });

export const revokeCredential = (speakerId: string) =>
  request<{ revoked: number }>(`/speakers/${speakerId}/credentials`, { method: "DELETE" });

export type EventRow = {
  id: string;
  name: string;
  starts_on: string;
  ends_on: string;
  status: string;
  /** A practice event (D-116): made-up speakers, no email ever sent. */
  is_practice?: boolean;
  practice_owner?: string | null;
  practice_owner_name?: string | null;
};

export type Summary = {
  /** `venue` is null when none was recorded — the header says so rather than inventing one. */
  event: EventRow & { timezone: string; venue: string | null; srr_open: boolean };
  total: number;
  collected: number;
  approved: number;
  warnings_open: number;
  missing: number;
  rooms_ready: number;
  rooms_total: number;
};

export type RiskItem = {
  slot_id: string;
  room: string | null;
  starts_at: string;
  speaker: string | null;
  speaker_id: string | null;
  title: string;
  status: string;
  status_label: string;
};

export type Finding = { check_code: string; severity: string; detail: Record<string, unknown> };

export type QueueItem = {
  file_version_id: string;
  lock_version: number;
  review_state: string;
  version_number: number;
  /** The automated checks: "pending"/"inspecting" while they run (D-108). */
  inspection_state: string;
  slot_id: string;
  title: string;
  speaker: string | null;
  room: string | null;
  starts_at: string;
  size_bytes: string;
  findings: Finding[];
  /** The slide preview (a PDF made at upload, D-074); null when never queued. */
  pdf_state: "queued" | "converting" | "done" | "failed" | null;
  pdf_error: string | null;
  original_filename: string | null;
};

const API_BASE_URL = BROWSER_BASE;

/** The version's slide preview as a PDF, for an <iframe> (D-074). */
export const previewUrl = (versionId: string) => `${API_BASE_URL}/file-versions/${versionId}/preview`;

/** A video or sound embedded in a deck, and the slide it plays on (1-based, preview page order). */
export type SlideMedia = {
  slide: number;
  name: string;
  kind: "video" | "audio";
  content_type: string;
  size: number;
};

/** The media a version carries. The preview PDF cannot hold them; the viewer plays them from here. */
export const versionMedia = (versionId: string) =>
  request<{ items: SlideMedia[] }>(`/file-versions/${versionId}/media`).then((result) => result.items);

export const mediaUrl = (versionId: string, name: string) =>
  `${API_BASE_URL}/file-versions/${versionId}/media/${encodeURIComponent(name)}`;

/** Queue (or retry) a version's slide preview. */
export const requestPreview = (versionId: string) =>
  request<{ queued: number }>(`/file-versions/${versionId}/preview`, { method: "POST" });

/** One talk on Room sync's loading checklist (D-125). */
export type FleetTalk = {
  slot_id: string;
  title: string;
  speaker: string | null;
  starts_at: string;
  session_state: string;
  status: string;
  status_label: string;
  /** The approved version and this room's copy of it; null when nothing is approved yet. */
  approved: {
    file_version_id: string;
    version_number: number;
    original_filename: string | null;
    download_url: string;
    room_file_id: string | null;
    lock_version: number | null;
    sync_state: string | null;
    loaded: boolean;
  } | null;
  /** The older version the room PC still has, while the approved one isn't loaded yet. */
  loaded_other_version: number | null;
};

export type FleetRoom = {
  room_id: string;
  room: string;
  /** D-125: "ready" when every talk's approved version is ticked loaded (or cancelled). */
  readiness: "ready" | "attention";
  files_current: number;
  files_total: number;
  talks: FleetTalk[];
};

export const listEvents = () => request<{ items: EventRow[] }>("/events");

/** Who worked an event, once freed from it — when it was archived or the day after it ended (D-181). */
export type WorkedRow = {
  event_id: string;
  user_id: string;
  display_name: string;
  role: string;
  released_at: string;
  reason: "archived" | "ended";
};
export const getAssignmentHistory = () => request<{ items: WorkedRow[] }>("/admin/assignments/history");
export const getSummary = (eventId: string) => request<Summary>(`/events/${eventId}/summary`);
export const getRiskList = (eventId: string) =>
  request<{ items: RiskItem[] }>(`/events/${eventId}/risk-list`);
/** Every talk's newest approved version, in running order (D-163). */
export type ApprovedPresentation = {
  slot_id: string;
  title: string;
  speaker: string | null;
  room: string | null;
  starts_at: string;
  file_version_id: string;
  version_number: number;
  original_filename: string;
  approved_at: string | null;
};
export const getApproved = (eventId: string) => request<{ items: ApprovedPresentation[] }>(`/events/${eventId}/approved`);
export const getReviewQueue = (eventId: string) =>
  request<{ items: QueueItem[] }>(`/events/${eventId}/review-queue`);
/** Every talk of the event with its status (the agenda's view of files). */
export type TalkRow = {
  slot_id: string;
  title: string;
  room: string | null;
  starts_at: string;
  speaker: string | null;
  version_count: number;
  status: string;
  status_label: string;
};
export const getTalks = (eventId: string) => request<{ items: TalkRow[] }>(`/events/${eventId}/talks`);

export const getFleet = (eventId: string) =>
  request<{ items: FleetRoom[] }>(`/events/${eventId}/sync/fleet`);

/**
 * Every approved presentation of one room, or of every room the caller works, as a zip
 * (D-154). Fetched rather than linked, so "nothing approved yet" shows on the page instead
 * of replacing it.
 */
export async function downloadApproved(eventId: string, roomId?: string): Promise<{ blob: Blob; filename: string }> {
  const response = await fetch(
    `${API_BASE_URL}/events/${eventId}/sync/approved.zip${roomId ? `?room=${encodeURIComponent(roomId)}` : ""}`,
    { credentials: "include" },
  );
  if (!response.ok) {
    const error = (await response.json().catch(() => ({}))) as { code?: string; message?: string };
    throw new ApiError(error.code ?? "unknown", error.message ?? "The download could not be built.", response.status);
  }
  const disposition = response.headers.get("content-disposition") ?? "";
  const filename = /filename="([^"]+)"/.exec(disposition)?.[1] ?? "approved-presentations.zip";
  return { blob: await response.blob(), filename };
}

export type TransitionResult = {
  file_version_id: string;
  review_state: string;
  lock_version: number;
  rooms_queued: number;
  /** For request revision / reject: who was emailed, and who has no address (D-073). */
  notice?: { emailed: string[]; without_email: string[] };
};

export const transitionVersion = (
  versionId: string,
  body: { action: string; lock_version: number; reason?: string; note?: string },
) =>
  request<TransitionResult>(`/file-versions/${versionId}:transition`, {
    method: "POST",
    body: JSON.stringify(body),
  });

/**
 * D-125: staff copy the approved file onto the room PC by hand, then tick it here. The
 * ticked copy is the one the room plays; an older one it replaces steps aside.
 */
export const markLoaded = (roomFileId: string, lockVersion: number) =>
  request<{ sync_state: string; lock_version: number }>(`/room-files/${roomFileId}/loaded`, {
    method: "POST",
    body: JSON.stringify({ lock_version: lockVersion }),
  });

/** D-125: take back a "loaded" tick made by mistake. */
export const unmarkLoaded = (roomFileId: string, lockVersion: number) =>
  request<{ sync_state: string; lock_version: number }>(`/room-files/${roomFileId}/unloaded`, {
    method: "POST",
    body: JSON.stringify({ lock_version: lockVersion }),
  });

/* ── Speaker Ready Room ───────────────────────────────────────────────────── */


export type ExpectedArrival = {
  speaker_id: string;
  speaker: string;
  slot_id: string;
  title: string;
  room: string | null;
  starts_at: string;
  status: string;
  status_label: string;
  checkin_id: string | null;
  signed_off: boolean;
  /* The approval → sign-off → room strip per row (D-113), and R32's "Checked out". */
  approved_version: number | null;
  approved_room_states: string[];
  signed_off_version: number | null;
  checked_out: boolean;
};

/** An open warning, with the talk's room and time (R31, D-113). */
export type SrrWarning = {
  slot_id: string;
  speaker: string | null;
  check_code: string;
  severity: string;
  title: string;
  room: string | null;
  starts_at: string;
  file_version_id: string;
};

export type SrrDashboard = {
  expected: ExpectedArrival[];
  warnings: SrrWarning[];
  stations: SrrStation[];
  /** The event-day switch (D-157): closed, nobody checks in. */
  open: boolean;
  /** Who a check-in may name as the speaker's technician (D-169). */
  technicians: SrrTechnician[];
};

/** A technician on the event who can help a speaker at a desk (D-169). */
export type SrrTechnician = { id: string; name: string };

/** Opens or closes the Speaker Ready Room (D-157). DXG Admins and support staff. */
export const setSrrOpen = (eventId: string, open: boolean) =>
  request<{ srr_open: boolean }>(`/events/${eventId}/srr-open`, { method: "PUT", body: JSON.stringify({ open }) });

/** A Speaker Ready Room desk, set up per event (D-080). */
export type SrrStation = {
  id: string;
  station: string;
  name: string;
  technician: string | null;
  speaker: string | null;
  /** The visit at this desk; the desk opens it directly. */
  checkin_id: string | null;
  busy: boolean;
  lock_version: number;
};

export const addStation = (eventId: string, name: string) =>
  request<SrrStation>(`/events/${eventId}/srr/stations`, { method: "POST", body: JSON.stringify({ name }) });

export const renameStation = (eventId: string, stationId: string, name: string) =>
  request<SrrStation>(`/events/${eventId}/srr/stations/${stationId}`, {
    method: "PATCH",
    body: JSON.stringify({ name }),
  });

export const retireStation = (eventId: string, stationId: string) =>
  request<{ retired: true }>(`/events/${eventId}/srr/stations/${stationId}`, { method: "DELETE" });

export type VersionFacts = {
  version_number: number;
  size_bytes: string;
  slides: number | null;
  embedded_media: number | null;
  aspect: string | null;
  videos_flagged: number;
};

export type CheckinDetail = {
  checkin: {
    id: string;
    station: string | null;
    checked_in_at: string;
    technician: string;
    technician_id: string;
    departed_at: string | null;
  };
  /** Who may take this speaker over (D-169). */
  technicians: SrrTechnician[];
  speaker: { id: string; name: string };
  talk: {
    /** Null when the speaker is no longer on a session — the visit can still be checked out. */
    slot_id: string | null;
    title: string;
    room: string | null;
    starts_at: string;
    final_locked: boolean;
    status: string;
    status_label: string;
  };
  /** Who approved it and its room copies' states, for the confirmation strip (D-113). */
  approved: (VersionFacts & { approved_by?: string | null; approved_at?: string | null; room_states?: string[] }) | null;
  latest: (VersionFacts & { file_version_id: string; review_state: string; processing_state: string }) | null;
  usb: { id: string; scan_result: string; file_version_id: string | null; created_at: string } | null;
  receipt: {
    version_number: number;
    sha256: string;
    signed_at: string;
    station: string | null;
    technician: string;
    /** For "v2 · deck.pptx · 24 slides" instead of a fingerprint (R34, D-112). */
    file_name?: string | null;
    slides?: number | null;
  } | null;
  /** The talk's latest sign-off from any visit — it stands on a later check-in (D-119). */
  standing_sign_off?: { version_number: number; signed_at: string; technician: string | null; station: string | null } | null;
};

export type UsbResult = {
  ingestion_id: string | null;
  scan_result: string;
  file_version_id: string | null;
  version_number: number | null;
  inspection_state: string | null;
  compared_with: { version_number: number; basis: "approved" | "previous" } | null;
  comparison: { field: string; approved: string; incoming: string; delta: string }[];
  message: string;
};

export const getSrrDashboard = (eventId: string) =>
  request<SrrDashboard>(`/events/${eventId}/srr`);

export const getCheckin = (checkinId: string) =>
  request<CheckinDetail>(`/srr/checkins/${checkinId}`);

export const startCheckin = (eventId: string, speakerId: string, stationId: string, technicianId: string) =>
  request<{ checkin_id: string }>(
    `/events/${eventId}/srr/checkins`,
    {
      method: "POST",
      body: JSON.stringify({ speaker_id: speakerId, station_id: stationId, technician_id: technicianId }),
    },
  );

/** Hands the speaker at a desk to another technician (D-169). */
export const changeCheckinTechnician = (checkinId: string, technicianId: string) =>
  request<{ technician: SrrTechnician }>(`/srr/checkins/${checkinId}/technician`, {
    method: "PUT",
    body: JSON.stringify({ technician_id: technicianId }),
  });

export const beginSrrUpload = () =>
  request<{ upload_id: string; part_size: number }>(`/srr/uploads`, { method: "POST" });

export const putSrrPart = (uploadId: string, partNumber: number, chunk: ArrayBuffer) =>
  request<{ size: number; sha256: string }>(
    `/srr/uploads/${uploadId}/parts/${partNumber}`,
    { method: "PUT", body: chunk, headers: { "content-type": "application/octet-stream" } },
  );

export const ingestUsb = (checkinId: string, body: { upload_id: string; file_name: string; reason: string }) =>
  request<UsbResult>(
    `/srr/checkins/${checkinId}/usb-ingestions`,
    { method: "POST", body: JSON.stringify(body) },
  );

/** Local intake without a check-in: staff upload a speaker's file from the Speaker Ready Room (D-153). */
export const ingestForSlot = (
  eventId: string,
  slotId: string,
  body: { upload_id: string; file_name: string; reason: string },
) =>
  request<UsbResult>(`/events/${eventId}/srr/slots/${slotId}/intake`, { method: "POST", body: JSON.stringify(body) });

/** The check-in / checkout report, as a CSV download (D-153). */
export const srrReportUrl = (eventId: string) => `${API_BASE_URL}/events/${eventId}/srr/report.csv`;

export const signOffCheckin = (checkinId: string, fileVersionId: string) =>
  request<{ receipt: NonNullable<CheckinDetail["receipt"]> }>(
    `/srr/checkins/${checkinId}/sign-off`,
    { method: "POST", body: JSON.stringify({ file_version_id: fileVersionId }) },
  );

/** Emails the speaker their presentation receipt (D-106). */
export const emailCheckinReceipt = (checkinId: string) =>
  request<{ emailed_to: string }>(`/srr/checkins/${checkinId}/receipt/email`, { method: "POST" });

export const departCheckin = (checkinId: string) =>
  request<{ departed: true }>(`/srr/checkins/${checkinId}/depart`, { method: "POST" });

/* ── presentation detail & inspection ─────────────────────────────────────── */

export type VersionRow = {
  file_version_id: string;
  version_number: number;
  size_bytes: string;
  sha256: string | null;
  source: string;
  processing_state: string;
  inspection_state: string;
  review_state: string;
  lock_version: number;
  created_at: string;
  approved_at: string | null;
  approved_by: string | null;
  finding_counts: { info: number; warning: number; blocking: number };
  room_states: string[];
  /** PDF copy of this version (D-072): null until it is queued, which happens on approval. */
  pdf_state: "queued" | "converting" | "done" | "failed" | null;
  pdf_error: string | null;
};

export type PresentationDetail = {
  event: { id: string; timezone: string };
  talk: {
    slot_id: string;
    title: string;
    room: string | null;
    starts_at: string;
    track: string | null;
    final_locked: boolean;
    restricted: boolean;
    status: string;
    status_label: string;
  };
  speaker: { id: string; name: string; organization: string | null } | null;
  versions: VersionRow[];
  retained_versions: number;
  /** The Speaker Ready Room side (D-113): the latest sign-off and the speaker's open check-in. */
  srr?: {
    checkin_id: string | null;
    sign_off: { version_number: number; signed_at: string; technician: string | null; station: string | null } | null;
  };
};

export type FindingRow = {
  id: string;
  check_code: string;
  severity: string;
  detail: Record<string, unknown>;
  waived_by: string | null;
  waived_reason: string | null;
  waived_at: string | null;
};

export type CommentRow = {
  id: string;
  lane: string;
  body: string;
  created_at: string;
  author: string | null;
  /** Which version of the talk the note was left on — the list covers them all (D-070). */
  version_number: number;
  from_speaker: boolean;
};

export const getPresentation = (slotId: string) => request<PresentationDetail>(`/slots/${slotId}`);

export const getFindings = (versionId: string) =>
  request<{ items: FindingRow[] }>(`/file-versions/${versionId}/findings`);

export const getComments = (versionId: string) =>
  request<{ items: CommentRow[] }>(`/file-versions/${versionId}/comments`);

/** Add a comment. `internal` is DXG staff only; `speaker_visible` shows in the speaker portal. */
export const addComment = (versionId: string, lane: "internal" | "speaker_visible", body: string) =>
  request<{ id: string }>(`/file-versions/${versionId}/comments`, {
    method: "POST",
    body: JSON.stringify({ lane, body }),
  });

export const waiveFinding = (findingId: string, reason: string) =>
  request<{ waived: true }>(`/findings/${findingId}/waive`, {
    method: "POST",
    body: JSON.stringify({ reason }),
  });

export const requestRevision = (versionId: string, body: { finding_id?: string; note: string }) =>
  request<{ review_state: string }>(`/file-versions/${versionId}/request-revision`, {
    method: "POST",
    body: JSON.stringify(body),
  });

export const rollBackTalk = (slotId: string, targetVersionId: string, reason: string) =>
  request<{ restored_version: number; rooms_notified: number }>(`/slots/${slotId}/roll-back`, {
    method: "POST",
    body: JSON.stringify({ target_version_id: targetVersionId, reason }),
  });

/* ── speakers & schedule import ───────────────────────────────────────────── */

export type SpeakerRow = {
  id: string;
  full_name: string;
  email: string | null;
  organization: string | null;
  release_permission: string;
  talks: number;
  approved: number;
  with_files: number;
  /** Presentations with at least one file / with an approved file (D-087). */
  talks_with_files: number;
  talks_approved: number;
  /** Presentations whose newest version was sent back for changes (D-090). */
  talks_needing_revision: number;
  /** The last email this speaker was sent (D-086); null when never emailed. */
  last_email: { status: string; at: string; to: string; count: number } | null;
  /** The speaker's persistent sign-in (D-146): none, invited (temporary password unchanged) or active. */
  account: "invited" | "active" | null;
};

export type DuplicatePair = {
  a_id: string;
  a_name: string;
  a_email: string | null;
  b_id: string;
  b_name: string;
  b_email: string | null;
  reason: string;
};

export const getSpeakers = (eventId: string, q = "") =>
  request<{ items: SpeakerRow[] }>(`/events/${eventId}/speakers?q=${encodeURIComponent(q)}`);

export type NewSpeakerInput = { name: string; email: string; organization: string; slot_id: string };

/** Removes a speaker from the event; their history stays (D-095). */
/** Corrects a speaker's email address (D-108). */
export const updateSpeakerEmail = (eventId: string, speakerId: string, email: string) =>
  request<{ email: string }>(`/events/${eventId}/speakers/${speakerId}/email`, {
    method: "PUT",
    body: JSON.stringify({ email }),
  });

export const removeSpeaker = (eventId: string, speakerId: string) =>
  request<{ removed: true; presentations: number }>(`/events/${eventId}/speakers/${speakerId}`, { method: "DELETE" });

/** Gives a speaker a persistent sign-in (D-146); the temporary password is emailed to them. */
export const createSpeakerAccount = (eventId: string, speakerId: string) =>
  request<{ user_id: string; email: string; outcome: "created" | "reissued" | "existing" }>(
    `/events/${eventId}/speakers/${speakerId}/account`,
    { method: "POST" },
  );

export const addSpeaker = (eventId: string, input: NewSpeakerInput) =>
  request<{ speaker_id: string; created: boolean; slot_id: string }>(`/events/${eventId}/speakers`, {
    method: "POST",
    body: JSON.stringify(input),
  });

/* ── event details tabs (D-063) ────────────────────────────────────────── */

export type AgendaSpeaker = { id: string; name: string; organization: string | null; role: string };

export type AgendaPresentation = {
  slot_id: string;
  title: string;
  starts_at: string | null;
  ends_at: string | null;
  speakers: AgendaSpeaker[];
  version_count: number;
  status: string;
  status_label: string;
};

export type AgendaSession = {
  id: string;
  title: string;
  kind: string;
  state: string;
  day: string | null;
  room: string | null;
  track: string | null;
  starts_at: string;
  ends_at: string;
  presentations: AgendaPresentation[];
};

export const getAgenda = (eventId: string) => request<{ items: AgendaSession[] }>(`/events/${eventId}/agenda`);

/* Editing the agenda from the event details (D-064). Times are `HH:MM` in the event's timezone. */
export type SessionInput = { title: string; room: string; track: string; date: string; start: string; end: string };
export type PresentationInput = { title: string; start: string; end: string };
export type PresenterInput = { name: string; email: string; organization: string };

const send = <T>(path: string, method: string, body?: unknown) =>
  request<T>(path, { method, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });

export const agendaApi = {
  createSession: (eventId: string, input: SessionInput & { presenter?: PresenterInput }) =>
    send<{ session_id: string }>(`/events/${eventId}/sessions`, "POST", input),
  updateSession: (eventId: string, sessionId: string, input: SessionInput) =>
    send<{ rooms_rerouted: number }>(`/events/${eventId}/sessions/${sessionId}`, "PATCH", input),
  cancelSession: (eventId: string, sessionId: string, reason: string) =>
    send(`/events/${eventId}/sessions/${sessionId}/cancel`, "POST", { reason }),
  reinstateSession: (eventId: string, sessionId: string, reason: string) =>
    send(`/events/${eventId}/sessions/${sessionId}/reinstate`, "POST", { reason }),
  deleteSession: (eventId: string, sessionId: string) => send(`/events/${eventId}/sessions/${sessionId}`, "DELETE"),
  addPresentation: (eventId: string, sessionId: string, input: PresentationInput & { presenter?: PresenterInput }) =>
    send(`/events/${eventId}/sessions/${sessionId}/presentations`, "POST", input),
  updatePresentation: (eventId: string, slotId: string, input: PresentationInput) =>
    send(`/events/${eventId}/presentations/${slotId}`, "PATCH", input),
  deletePresentation: (eventId: string, slotId: string) => send(`/events/${eventId}/presentations/${slotId}`, "DELETE"),
  addPresenter: (eventId: string, slotId: string, input: PresenterInput) =>
    send(`/events/${eventId}/presentations/${slotId}/presenters`, "POST", input),
  removePresenter: (eventId: string, slotId: string, speakerId: string) =>
    send(`/events/${eventId}/presentations/${slotId}/presenters/${speakerId}`, "DELETE"),
};

export const getDuplicates = (eventId: string) =>
  request<{ items: DuplicatePair[] }>(`/events/${eventId}/speaker-duplicates`);

export const mergeSpeakers = (speakerId: string, into: string) =>
  request<{ merged_into: string }>(
    `/speakers/${speakerId}/merge`,
    { method: "POST", body: JSON.stringify({ into }) },
  );

export type ReleasePermission = "undecided" | "full" | "pdf_only" | "none";

/** What a speaker allows the archive to share (D-089). */
export const setReleasePermission = (eventId: string, speakerId: string, release_permission: ReleasePermission) =>
  request<{ speaker_id: string; release_permission: ReleasePermission }>(
    `/events/${eventId}/speakers/${speakerId}/release-permission`,
    { method: "PUT", body: JSON.stringify({ release_permission }) },
  );

/** Emails one speaker their upload link — once; a second call is refused (D-086). */
export const sendUploadLink = (eventId: string, speakerId: string) =>
  request<{ communication_id: string; to: string }>(`/events/${eventId}/speakers/${speakerId}/send-link`, {
    method: "POST",
  });

export const inviteSpeaker = (speakerId: string) =>
  request<{ token: string; url: string }>(`/speakers/${speakerId}/invite`, { method: "POST" });

export type ImportField = string;

export type RowIssue = {
  row: number;
  column: string;
  severity: "blocking" | "warning";
  message: string;
  suggestion?: { field: ImportField; value: string };
};

export type StagedRow = {
  row: number;
  title: string;
  room: string;
  /** Every mapped field's current value — the whole row as the file states it. */
  cells: Record<string, string>;
  /** Everyone this row names, presenter 1 first. */
  presenters: { name: string; email: string }[];
  /** The presentation's own window inside the session, when the file gives one. */
  slot_starts_at: string | null;
  slot_ends_at: string | null;
  /** Which required fields this row still has no usable value for. */
  missing: string[];
  starts_at: string | null;
  ends_at: string | null;
  speaker_name: string;
  speaker_email: string;
  organization: string;
  track: string;
  action: "create" | "update" | "unchanged";
};

export type ImportPreview = {
  upload_id: string;
  file_name: string;
  /** The event's timezone — times are rendered in it, never the browser's. */
  timezone: string;
  /** The event's first and last day, `YYYY-MM-DD` — the only days a session may be on. */
  starts_on: string;
  ends_on: string;
  required_fields: string[];
  headers: string[];
  mapping: (ImportField | null)[];
  total_rows: number;
  blocking: number;
  warnings: number;
  new_speakers: number;
  counts: { create: number; update: number; unchanged: number };
  issues: RowIssue[];
  rows: StagedRow[];
  /** Row numbers the operator removed; absent from `rows` and never committed. */
  excluded: readonly number[];
  /**
   * Typed agendas only: the rows that are already on the event. A typed row is
   * written when it is saved, so these are sessions, not staged rows.
   */
  saved_rows?: readonly number[];
  /** True when the agenda is being typed in rather than read from a file. */
  manual?: boolean;
};

/** Mirrors IMPORT_FIELDS in apps/api/src/services/scheduleImport.ts, which is the
 *  source of truth. Also served by GET /import-fields if this ever needs to stop
 *  being a copy. */
export const IMPORT_FIELDS = [
  "session.title",
  "room.name",
  "session.date",
  "session.start",
  "session.end",
  "speaker.name",
  "speaker.first_name",
  "speaker.last_name",
  "speaker.email",
  "speaker.organization",
  "track.name",
];

/** What the importer reads, and what the server's raw body parser will accept. */
export const AGENDA_EXTENSIONS = [".xlsx", ".csv"] as const;
export const AGENDA_MAX_BYTES = 64 * 1024 * 1024;
/*
 * Written out rather than formatted. `formatBytes` is decimal and correct — 64 MiB is
 * 67.1 MB — but "up to 67.1 MB" reads like a number someone measured rather than a
 * limit someone set, and the limit is the server's own `limit: "64mb"`.
 */
export const AGENDA_MAX_LABEL = "64 MB";

/**
 * A header value may only hold Latin-1, and both `fetch` and `XMLHttpRequest` throw on
 * a name that does not — an agenda called "Programm – Übersicht.csv" would have failed
 * before a byte was sent. The name is display text and the extension chooses the
 * parser, so anything unrepresentable becomes an underscore rather than an exception.
 */
const headerSafeName = (name: string): string =>
  name.replace(/[^\x20-\x7E]/g, "_") || "agenda.csv";

/**
 * Uploads the agenda, reporting how much of it has been sent.
 *
 * `XMLHttpRequest` rather than `fetch` for one reason: it is still the only way to
 * watch a request body go out. The preview that comes back is the whole file parsed
 * and validated, so the bytes arriving is not the end of the wait — `onProgress`
 * reaching the total means the server has the file and is now reading it, which is
 * what the screen says at that point.
 */
export const uploadImport = (
  eventId: string,
  file: File,
  onProgress?: (sent: number, total: number) => void,
): Promise<ImportPreview> =>
  new Promise((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open("POST", `${BASE}/events/${eventId}/imports`);
    request.withCredentials = true;
    request.setRequestHeader("content-type", "application/octet-stream");
    request.setRequestHeader("x-file-name", headerSafeName(file.name));

    request.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress?.(event.loaded, event.total);
    };

    request.onload = () => {
      let body: { code?: string; message?: string } | null = null;
      try {
        body = JSON.parse(request.responseText) as { code?: string; message?: string };
      } catch {
        body = null;
      }
      if (request.status >= 200 && request.status < 300 && body) {
        resolve(body as unknown as ImportPreview);
        return;
      }
      reject(
        new ApiError(
          body?.code ?? "import.failed",
          body?.message ?? "That file could not be read.",
          request.status,
        ),
      );
    };

    request.onerror = () =>
      reject(new ApiError("network", "The upload did not reach the server.", 0));
    request.onabort = () => reject(new ApiError("aborted", "Upload cancelled.", 0));

    request.send(file);
  });

/**
 * Starts an agenda with no file, for an event whose schedule is small enough to type
 * or not yet in a spreadsheet. It is the same import the upload path produces — one
 * empty row to fill — so validation and commit are shared.
 */
export const startManualImport = (eventId: string) =>
  request<ImportPreview>(`/events/${eventId}/imports/blank`, { method: "POST" });

/** The typed-agenda screen opened on the sessions the event already has, each row tied to its session. */
export const resumeTypedAgenda = (eventId: string) =>
  request<ImportPreview>(`/events/${eventId}/imports/existing`, { method: "POST" });

/**
 * Appends a row, with its values. Manual agendas only.
 *
 * The cells go up with the row rather than after it: the editor for a new session
 * opens over nothing, so a dialog that is cancelled has added nothing to cancel.
 */
export const addImportRow = (uploadId: string, cells: Record<string, string>) =>
  request<ImportPreview>(`/imports/${uploadId}/rows`, {
    method: "POST",
    body: JSON.stringify({ cells }),
  });

/**
 * Takes a row out of the import. Works on an uploaded agenda as well as a typed one:
 * the row is skipped, not renumbered, so the rows below keep their numbers and the
 * corrections typed into them stay attached.
 */
export const removeImportRow = (uploadId: string, row: number) =>
  request<ImportPreview>(`/imports/${uploadId}/rows/${row}`, { method: "DELETE" });

/** Puts every removed row back. */
export const restoreImportRows = (uploadId: string) =>
  request<ImportPreview>(`/imports/${uploadId}/rows/restore`, { method: "POST" });

/**
 * A cell the operator typed for a row the file left incomplete. Sent as the value the
 * spreadsheet should have carried, so the server re-parses and re-validates it through
 * the same path the file took — no date parsing or timezone maths happens here.
 */
export const setImportCells = (uploadId: string, row: number, cells: Record<string, string>) =>
  request<ImportPreview>(`/imports/${uploadId}/cells`, {
    method: "POST",
    body: JSON.stringify({ row, cells }),
  });

/** Downloads a blank agenda template generated from the importer's own field list. */
export const downloadAgendaTemplate = async (eventId: string, eventName?: string) => {
  const response = await fetch(`${BASE}/events/${eventId}/agenda-template`, {
    credentials: "include",
    cache: "no-store",
  });
  if (!response.ok) {
    throw new ApiError("template.failed", "Could not download the template.", response.status);
  }
  saveBlob(await response.blob(), `agenda-template${eventName ? ` — ${eventName}` : ""}.csv`);
};

/** Hands a generated file to the browser's downloader. */
export const saveBlob = (blob: Blob, filename: string): void => {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
};

export const remapImport = (uploadId: string, mapping: (ImportField | null)[]) =>
  request<ImportPreview>(
    `/imports/${uploadId}/remap`,
    { method: "POST", body: JSON.stringify({ mapping }) },
  );

/**
 * Turns the staged rows into sessions. Keyed by the upload, not by a
 * `schedule_imports` row: that record is written by the commit now, so there is
 * nothing to name until it succeeds. The event comes from the server's own cache
 * entry rather than being sent from here.
 */
export const commitImport = (uploadId: string, rows: StagedRow[]) =>
  request<{ created: number; updated: number; unchanged: number; speakers: number }>(
    `/imports/${uploadId}/commit`,
    { method: "POST", body: JSON.stringify({ rows }) },
  );

/* ── archive builder & client portal ──────────────────────────────────────── */

export type ArchiveCandidate = {
  slot_id: string;
  title: string;
  room: string | null;
  speaker: string | null;
  version_number: number | null;
  size_bytes: string | null;
  sha256: string | null;
};

export type ArchivePackageRow = {
  id: string;
  archive_state: string;
  manifest: { file_count?: number; pdf?: { file_count: number; eligible: number } } | null;
  link_expires_at: string | null;
  created_at: string;
  downloads: string;
  /** False for a package built before PDF packages existed (D-067). */
  has_pdf: boolean;
};

/** Where PDF conversion stands for the talks that belong in the PDF package (D-067). */
export type PdfProgress = {
  eligible: number;
  converted: number;
  in_progress: number;
  not_started: number;
  failed: { title: string; speaker: string | null; error: string }[];
  converter_available: boolean;
};

export type ArchiveScope = {
  included: ArchiveCandidate[];
  excluded: { slot_id: string; title: string; speaker: string | null; reason: string }[];
  total_bytes: number;
  rooms: number;
  days: number;
  pptx_count: number;
  pdf: PdfProgress;
  emails: number;
  earlier_versions: number;
  latest_package: ArchivePackageRow | null;
  downloads: DownloadRecord[];
  rules: { retention_days: number; event_ends_on: string | null; link_expires_if_delivered_now: string | null };
};

export const getArchiveScope = (eventId: string) =>
  request<ArchiveScope>(`/events/${eventId}/archive/scope`);

export const buildArchive = (eventId: string) =>
  request<{
    package_id: string;
    archive_state: string;
    file_count: number;
    size_bytes: number;
    sha256: string;
    excluded: number;
    pdf_file_count: number;
    pdf_not_converted: number;
  }>(`/events/${eventId}/archive-packages`, { method: "POST" });

/** Queue PDF conversion for everything not yet converted; `retry` re-runs failures. */
export const convertArchivePdfs = (eventId: string, retry = false) =>
  request<{ queued: number }>(`/events/${eventId}/archive/pdfs`, {
    method: "POST",
    body: JSON.stringify({ retry }),
  });

/** The link lasts 30 days from the event's end, set by the server (D-069). */
export const deliverArchive = (packageId: string) =>
  request<{ link_expires_at: string }>(`/archive-packages/${packageId}/deliver`, { method: "POST" });

export const archiveDownloadUrl = (packageId: string, format: "pptx" | "pdf" = "pptx") =>
  `${BROWSER_BASE}/archive-packages/${packageId}/download?format=${format}`;

/** One download of an archive package — who and when (FR-ARCH-002). */
export type DownloadRecord = { downloaded_at: string; downloaded_by: string | null; format: "pptx" | "pdf" };

export type ClientView = {
  event: { id: string; name: string; starts_on: string; ends_on: string; client_name: string };
  totals: { total: string; collected: string; approved: string; newer_waiting?: string };
  tracks: { track: string; total: string; collected: string }[];
  package: ArchivePackageRow | null;
  downloads: DownloadRecord[];
  /** Whose eyes this is through. Staff see the same filtered data, marked as a preview. */
  viewed_as: "client" | "staff_preview";
};

export const getClientView = (eventId: string) =>
  request<ClientView>(`/client/events/${eventId}`);

/* ── create event & communications ────────────────────────────────────────── */

export type EventDraft = {
  id: string;
  name: string;
  status: string;
  venue: string | null;
  timezone: string;
  starts_on: string;
  ends_on: string;
  rooms: string[];
  tracks: string[];
  days: number;
  /** Zero until an agenda is imported — which is what gates steps 3 and 4 (D-027). */
  sessions: number;
  settings: Record<string, unknown>;
  branding: Record<string, unknown>;
};

export type EventBasics = {
  name: string;
  venue: string;
  timezone: string;
  starts_on: string;
  ends_on: string;
};

export const getTimezones = () => request<{ items: string[] }>(`/timezones`);

export const createEvent = (body: EventBasics) =>
  request<{ event_id: string }>(`/events`, { method: "POST", body: JSON.stringify(body) });

export const getDraft = (eventId: string) =>
  request<EventDraft>(`/events/${eventId}/draft`);

export const configureEvent = (
  eventId: string,
  body: {
    basics?: EventBasics;
    rooms?: string[];
    tracks?: string[];
    settings?: Record<string, unknown>;
    branding?: Record<string, unknown>;
  },
) => request<EventDraft>(`/events/${eventId}`, { method: "PATCH", body: JSON.stringify(body) });

export const activateEvent = (eventId: string) =>
  request<EventDraft>(`/events/${eventId}/activate`, { method: "POST" });

/** Archiving hides an event from the portfolio; restoring puts it back as it was (D-061). */
export const archiveEvent = (eventId: string, reason = "") =>
  request<EventDraft>(`/events/${eventId}/archive`, { method: "POST", body: JSON.stringify({ reason }) });

export const restoreEvent = (eventId: string) =>
  request<EventDraft>(`/events/${eventId}/restore`, { method: "POST" });

/** Start a practice event for yourself (D-116). */
export type PracticeCreated = {
  event_id: string;
  name: string;
  files: { title: string; speaker: string; state: string }[];
};
export const startPracticeEvent = () => request<PracticeCreated>("/practice-events", { method: "POST" });
/** How many practice events one person may have open at once — the API holds the rule. */
export const PRACTICE_LIMIT = 3;

export type CommRecipient = {
  speaker_id: string;
  name: string;
  email: string | null;
  /** Every presentation the email is about, joined with " · " (D-087). */
  talk_title: string;
  room: string | null;
  starts_at: string;
  status: string;
  talks: { title: string; room: string | null; starts_at: string; status: string }[];
  bounced: boolean;
  already_sent: boolean;
  /** Already has a sign-in, so their email carries no password (D-179, D-183). */
  has_sign_in?: boolean;
};

/** The event's automatic reminders (D-096). */
export type ReminderSchedule = {
  days: number[];
  deadline: string | null;
  on: boolean;
  off_reason: string | null;
  next: { days_before: number; date: string } | null;
  runs: { days_before: number; due_on: string; ran_at: string; outcome: string; queued: number }[];
};

export type CommsView = {
  reminders: ReminderSchedule;
  /** `body_html` is the formatted message (D-139); `body` its plain-text twin, or the whole of a plain one. */
  templates: { id: string; name: string; subject: string; body: string; body_html?: string | null }[];
  /** The merge fields a template may use (D-080). */
  merge_fields: string[];
  recipients: CommRecipient[];
  missing: CommRecipient[];
  /** Who "Reminder — new version needed" is for (D-178): asked for changes, or the file failed. */
  new_version: CommRecipient[];
  log: {
    id: string;
    speaker: string | null;
    to_address: string;
    subject: string;
    status: string;
    sent_at: string | null;
    created_at: string;
  }[];
  stats: { queued: number; sent: number; delivered: number; opened: number; clicked: number; bounced: number; practice?: number };
  /** How the speaker emails look (D-138). */
  email: EmailSettings | null;
};

export type EmailSettings = { sender_name: string | null; reply_to: string | null; banner_url?: string | null };

/** Sender name and reply-to for the event's speaker emails (D-138). */
export const saveEmailSettings = (eventId: string, settings: { sender_name: string; reply_to: string }) =>
  request<EmailSettings>(`/events/${eventId}/email-settings`, { method: "PUT", body: JSON.stringify(settings) });

/** A new template from the one being edited (D-138). */
export const createTemplate = (eventId: string, input: { name: string; subject: string; body: string; body_html?: string }) =>
  request<{ id: string; name: string; subject: string; body: string }>(`/events/${eventId}/comms/templates`, {
    method: "POST",
    body: JSON.stringify(input),
  });

/** One copy of the email to an address of your choice (D-138). */
export const sendTestEmail = (eventId: string, input: { to: string; subject: string; body: string; body_html?: string; name?: string }) =>
  request<{ to: string }>(`/events/${eventId}/comms/test`, { method: "POST", body: JSON.stringify(input) });

export const getComms = (eventId: string) =>
  request<CommsView>(`/events/${eventId}/comms`);

/**
 * The seeded reminder template's name, as `DEFAULT_TEMPLATES` writes it onto every
 * event. The Speakers screen has to find this template by name because it is created
 * per event and has no stable id — see `remindSpeakersWithoutFiles`.
 */
export const REMINDER_TEMPLATE_NAME = "Reminder — file still missing";
/** The second seeded reminder (D-178), for speakers who need to send a new file. */
export const NEW_VERSION_REMINDER_NAME = "Reminder — new version needed";

/**
 * Chases everyone whose talk has no file, with the event's reminder template.
 *
 * Two calls rather than a new endpoint: `POST /comms/send` already filters to the
 * speakers with nothing uploaded and carries the guards that belong to sending —
 * an event with no rooms or days cannot invite anyone, a bounced address is not
 * written to again, and nobody receives the same batch twice. A second route would
 * have had to repeat all of it.
 */
export const remindSpeakersWithoutFiles = async (eventId: string) => {
  const { templates } = await getComms(eventId);
  const template =
    templates.find((candidate) => candidate.name === REMINDER_TEMPLATE_NAME) ??
    // Renamed by hand, most likely. Better than refusing to chase anyone — but never the
    // "new version needed" reminder, which is for speakers who have uploaded (D-178).
    templates.find((candidate) => /reminder/i.test(candidate.name) && candidate.name !== NEW_VERSION_REMINDER_NAME);
  if (!template) {
    throw new ApiError(
      "comms.template_not_found",
      "This event has no reminder template — add one on Communications.",
      404,
    );
  }
  return sendBatch(eventId, template.id, true);
};

/**
 * `missingOnly`: `true` for those missing a file, `"new_version"` for those who need to send a new
 * one (D-178). `speakerIds`: only these speakers (D-177) — a reminder opened for one speaker.
 */
export const sendBatch = (eventId: string, templateId: string, missingOnly: boolean | "new_version", speakerIds?: string[]) =>
  request<{ queued: number; skipped: { reason: string; count: number }[] }>(
    `/events/${eventId}/comms/send`,
    {
      method: "POST",
      body: JSON.stringify({
        template_id: templateId,
        ...(missingOnly === "new_version" ? { audience: "new_version" } : { missing_only: missingOnly }),
        ...(speakerIds ? { speaker_ids: speakerIds } : {}),
      }),
    },
  );

/* ── account administration ───────────────────────────────────────────────── */

export type StaffRow = {
  id: string;
  email: string;
  display_name: string;
  account_type: AccountType;
  is_active: boolean;
  mfa_enrolled: boolean;
  must_change_password: boolean;
  locked_until: string | null;
  roles: { event_id: string; event_name: string; role: string }[];
  last_sign_in: string | null;
  recovery_codes_left: number;
};

/** DXG Admin, DXG Support staff or DXG Technician staff — set on the account, not per event (D-100, D-151). */
export type AccountType = "root_admin" | "support" | "technician" | "client";

/** Roles held on an event. Root admin is not one of them: it is the account type. */
export const EVENT_ROLE_NAMES = [
  "project_manager",
  "presentation_manager",
  "srr_technician",
  "room_technician",
  "content_reviewer",
  "client_event_admin",
  "scoped_reviewer",
] as const;

export const listStaff = () => request<{ items: StaffRow[] }>("/admin/users");

export const createStaff = (email: string, displayName: string, accountType: AccountType) =>
  request<{ user_id: string; account_type: AccountType; emailed_to: string | null }>("/admin/users", {
    method: "POST",
    body: JSON.stringify({ email, display_name: displayName, account_type: accountType }),
  });

/** Puts a support staff member or technician on an event, or takes them off; roles follow the kind (D-151). */
export const assignStaffToEvent = (userId: string, eventId: string, assign: boolean) =>
  request<{ assigned: boolean; roles: string[] }>(`/admin/users/${userId}/events`, {
    method: "POST",
    body: JSON.stringify({ event_id: eventId, assign }),
  });

export const resetStaffPassword = (userId: string) =>
  request<{ emailed_to: string }>(`/admin/users/${userId}/reset-password`, { method: "POST" });

export const setStaffName = (userId: string, displayName: string) =>
  request<{ display_name: string }>(`/admin/users/${userId}/name`, {
    method: "POST",
    body: JSON.stringify({ display_name: displayName }),
  });

export const setStaffAccountType = (userId: string, accountType: AccountType) =>
  request<{ account_type: AccountType }>(`/admin/users/${userId}/account-type`, {
    method: "POST",
    body: JSON.stringify({ account_type: accountType }),
  });

export const deleteStaff = (userId: string) =>
  request<{ deleted: true }>(`/admin/users/${userId}`, { method: "DELETE" });

export const resetStaffMfa = (userId: string, reason: string) =>
  request<{ reset: true }>(`/admin/users/${userId}/reset-mfa`, {
    method: "POST",
    body: JSON.stringify({ reason }),
  });

export const setStaffActive = (userId: string, active: boolean) =>
  request<{ is_active: boolean }>(`/admin/users/${userId}/active`, {
    method: "POST",
    body: JSON.stringify({ active }),
  });

export const unlockStaff = (userId: string) =>
  request<{ unlocked: true }>(`/admin/users/${userId}/unlock`, { method: "POST" });

export const setStaffRole = (userId: string, eventId: string, role: string, grant: boolean) =>
  request<{ granted?: true; revoked?: true }>(`/admin/users/${userId}/roles`, {
    method: "POST",
    body: JSON.stringify({ event_id: eventId, role, grant }),
  });

/* ── self-service password reset ──────────────────────────────────────────── */

export const requestPasswordReset = (email: string) =>
  request<{ message: string }>("/auth/password-reset/request", {
    method: "POST",
    body: JSON.stringify({ email }),
  });

export const confirmPasswordReset = (token: string, newPassword: string) =>
  request<{ reset: true; mfa_still_required: boolean }>("/auth/password-reset/confirm", {
    method: "POST",
    body: JSON.stringify({ token, new_password: newPassword }),
  });

/* ── Event files (FR-FILE-005, D-079) ─────────────────────────────────────── */

export type FileStatus = "review" | "approved" | "changes" | "blocked" | "other";

export type FileVersionRow = {
  id: string;
  file_id: string;
  version_number: number;
  filename: string;
  size_bytes: number;
  uploaded_at: string;
  uploaded_by: string | null;
  source: string;
  approved_at: string | null;
  approved_by: string | null;
  review_state: string;
  processing_state: string;
  sha256: string | null;
  downloadable: boolean;
};

export type FileRow = {
  file_id: string;
  slot_id: string;
  talk: string;
  restricted: boolean;
  session: string;
  starts_at: string;
  room_id: string | null;
  room: string | null;
  speakers: string | null;
  version_id: string;
  version_number: number;
  versions: number;
  filename: string;
  size_bytes: number;
  total_bytes: number;
  uploaded_at: string;
  uploaded_by: string | null;
  source: string;
  approved_at: string | null;
  approved_by: string | null;
  review_state: string;
  processing_state: string;
  inspection_state: string;
  open_findings: number;
  rooms_synced: number;
  status: FileStatus;
  status_label: string;
  downloadable: boolean;
};

export type EventFiles = {
  rooms: { room_id: string | null; room: string; files: number; bytes: number }[];
  recent: (FileRow & { history: FileVersionRow[] })[];
  counts: Record<FileStatus | "all", number>;
  items: (FileRow & { history: FileVersionRow[] })[];
  total: number;
  page: number;
  pages: number;
  limit: number;
};

export type FileQuery = {
  q?: string;
  status?: FileStatus | "all";
  room?: string;
  sort?: "uploaded" | "name" | "speaker" | "location" | "size" | "approved";
  dir?: "asc" | "desc";
  page?: number;
  limit?: number;
};

export const getEventFiles = (eventId: string, query: FileQuery = {}) => {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== "" && value !== "all") params.set(key, String(value));
  }
  const suffix = params.toString();
  return request<EventFiles>(`/events/${eventId}/files${suffix ? `?${suffix}` : ""}`);
};

/** A five-minute link to one version, for the presentation app on this computer to open (D-158, D-167). */
export const getOpenLink = (versionId: string) =>
  request<{ path: string; filename: string; expires_at: string }>(`/file-versions/${versionId}/open-link`, { method: "POST" });

/** A plain link: a top-level navigation carries the session cookie, like the archive's. */
export const fileDownloadUrl = (versionId: string) => `${API_BASE_URL}/file-versions/${versionId}/download`;

/**
 * Several versions as one zip. A POST (it carries a list), so it cannot be a link; the
 * browser fetches it and saves the result.
 */
export async function downloadFilesZip(eventId: string, versionIds: string[]): Promise<{ blob: Blob; filename: string }> {
  const response = await fetch(`${API_BASE_URL}/events/${eventId}/files:bulk-download`, {
    method: "POST",
    credentials: "include",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ version_ids: versionIds }),
  });
  if (!response.ok) {
    const error = (await response.json().catch(() => ({}))) as { code?: string; message?: string };
    throw new ApiError(error.code ?? "unknown", error.message ?? "The download could not be built.", response.status);
  }
  const disposition = response.headers.get("content-disposition") ?? "";
  const filename = /filename="([^"]+)"/.exec(disposition)?.[1] ?? "event-files.zip";
  return { blob: await response.blob(), filename };
}

/** Save an event's email template (D-080). Mail already sent keeps the text it went out with. */
export const updateTemplate = (eventId: string, templateId: string, subject: string, body: string, bodyHtml?: string) =>
  request<{ id: string; name: string; subject: string; body: string; body_html?: string | null }>(
    `/events/${eventId}/comms/templates/${templateId}`,
    { method: "PATCH", body: JSON.stringify({ subject, body, ...(bodyHtml ? { body_html: bodyHtml } : {}) }) },
  );

/** An image for a formatted email (D-139); the answer is its public address. */
export async function uploadEmailImage(eventId: string, file: File): Promise<string> {
  const response = await fetch(`${API_BASE_URL}/events/${eventId}/email-images`, {
    method: "POST",
    credentials: "include",
    headers: { "content-type": "application/octet-stream", "x-file-name": encodeURIComponent(file.name) },
    body: file,
  });
  const payload = (await response.json().catch(() => ({}))) as { url?: string; message?: string };
  if (!response.ok || !payload.url) throw new Error(payload.message ?? "The image could not be added.");
  return payload.url;
}

/* ── event header & slide template (D-093) ───────────────────────────────── */

export type AssetKind = "header" | "template" | "email_banner";
export type BrandAsset = { file_name: string; content_type: string; size_bytes: number; uploaded_at: string };

/** Where the browser loads an asset from; `version` busts the cache after a replace. */
export const assetUrl = (eventId: string, kind: AssetKind, version?: string) =>
  `${API_BASE_URL}/events/${eventId}/assets/${kind}${version ? `?v=${encodeURIComponent(version)}` : ""}`;

/** Uploads (or replaces) the event's header image or slide template. */
export async function uploadAsset(eventId: string, kind: AssetKind, file: File): Promise<BrandAsset> {
  const response = await fetch(`${API_BASE_URL}/events/${eventId}/assets/${kind}`, {
    method: "PUT",
    credentials: "include",
    headers: {
      "content-type": "application/octet-stream",
      // Percent-encoded: a header holds only Latin-1, and the server decodes it.
      "x-file-name": encodeURIComponent(file.name),
    },
    body: file,
  });
  const body = (await response.json().catch(() => ({}))) as BrandAsset & { code?: string; message?: string };
  if (!response.ok) {
    throw new ApiError(body.code ?? "asset.failed", body.message ?? "The file could not be uploaded.", response.status);
  }
  return body;
}

export const removeAsset = (eventId: string, kind: AssetKind) =>
  request<{ removed: true }>(`/events/${eventId}/assets/${kind}`, { method: "DELETE" });
