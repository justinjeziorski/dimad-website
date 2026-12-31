import { aurinkoFetch, aurinkoFetchBinary, aurinkoRecords, pullAurinkoUpdated, startAurinkoSync } from "@/lib/integrations/aurinko";
import { adminReadUser } from "@/lib/firebase/admin";
import { getUserDocument, readString } from "@/lib/firebase/firestore-rest";

function addressOf(value: unknown): { name: string; address: string } {
  if (!value) return { name: "", address: "" };
  if (typeof value === "string") return { name: "", address: value };
  const row = value as Record<string, unknown>;
  const nested = (row.emailAddress || row.email || {}) as Record<string, unknown>;
  return {
    name: String(row.name || nested.name || ""),
    address: String(row.address || nested.address || row.email || "")
  };
}

function looksLikeHtml(value: string) {
  return /<[a-z][\s\S]*>/i.test(value);
}

function bodyOf(raw: Record<string, unknown>) {
  const htmlDirect = String(raw.htmlBody || raw.html || "");
  if (htmlDirect) return htmlDirect;
  const body = raw.body;
  if (body && typeof body === "object") {
    const row = body as Record<string, unknown>;
    const typed = String(row.html || "");
    if (typed) return typed;
    const type = String(row.type || row.contentType || "").toLowerCase();
    const value = String(row.value || row.content || "");
    if (value && (type.includes("html") || looksLikeHtml(value))) return value;
    if (value) return value;
  }
  if (typeof body === "string" && body) return body;
  return String(raw.textBody || raw.snippet || raw.bodyPreview || raw.preview || "");
}

function normalizeCid(value: string) {
  return String(value || "")
    .replace(/^cid:/i, "")
    .replace(/^<|>$/g, "")
    .trim()
    .toLowerCase();
}

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

async function attachmentAsDataUrl(token: string, messageId: string, attachmentId: string, fallbackMime: string) {
  const listed = await aurinkoFetch(
    `/email/messages/${encodeURIComponent(messageId)}/attachments/${encodeURIComponent(attachmentId)}`,
    token
  );
  const row = (listed.ok && listed.data && typeof listed.data === "object" ? listed.data : {}) as Record<string, unknown>;
  const nested = (row.attachment && typeof row.attachment === "object" ? row.attachment : row) as Record<string, unknown>;
  const b64 = String(nested.content || nested.contentBytes || nested.data || nested.bytes || "");
  const mime = String(nested.mimeType || nested.contentType || fallbackMime || "image/png").split(";")[0];
  if (listed.ok && b64 && !looksLikeHtml(b64) && b64.length > 24) {
    return `data:${mime};base64,${b64.replace(/\s/g, "")}`;
  }
  const binary = await aurinkoFetchBinary(
    `/email/messages/${encodeURIComponent(messageId)}/attachments/${encodeURIComponent(attachmentId)}`,
    token
  );
  if (!binary.ok || binary.size < 16 || binary.size > 1_500_000) return "";
  const binMime = binary.mime.startsWith("image/") ? binary.mime.split(";")[0] : mime;
  return `data:${binMime};base64,${binary.base64}`;
}

async function embedInlineImages(token: string, messageId: string, html: string, raw: Record<string, unknown>) {
  if (!html || !/cid:/i.test(html)) return html;
  let attachments = Array.isArray(raw.attachments) ? (raw.attachments as Record<string, unknown>[]) : [];
  if (!attachments.length) {
    const listed = await aurinkoFetch(`/email/messages/${encodeURIComponent(messageId)}/attachments`, token);
    attachments = listed.ok ? aurinkoRecords(listed.data) : [];
  }
  let next = html;
  let embedded = 0;
  for (const att of attachments) {
    if (embedded >= 12) break;
    const attId = String(att.id || att.attachmentId || "");
    const contentId = normalizeCid(String(att.contentId || att.contentID || att.cid || ""));
    const inline = att.inline === true || att.isInline === true || Boolean(contentId);
    if (!attId || !inline || !contentId) continue;
    if (!new RegExp(`cid:${escapeRegExp(contentId)}`, "i").test(next)) continue;
    try {
      const dataUrl = await attachmentAsDataUrl(token, messageId, attId, String(att.mimeType || att.contentType || "image/png"));
      if (!dataUrl) continue;
      next = next.replace(new RegExp(`cid:${escapeRegExp(contentId)}(?:@[^"'\\s>]+)?`, "ig"), dataUrl);
      embedded += 1;
    } catch (err) {
      console.warn("Inline email image skipped", messageId, attId, err);
    }
  }
  return next;
}

function mapMessage(raw: Record<string, unknown>, lightweight = false) {
  const from = addressOf(raw.from || raw.sender);
  const toRaw = Array.isArray(raw.to) ? raw.to : [];
  const ccRaw = Array.isArray(raw.cc) ? raw.cc : [];
  const bccRaw = Array.isArray(raw.bcc) ? raw.bcc : [];
  const id = String(raw.id || raw.messageId || raw.internetMessageId || raw.threadId || raw.conversationId || "");
  const labels = Array.isArray(raw.sysLabels) ? raw.sysLabels.map((row) => String(row).toLowerCase()) : [];
  const flagged = raw.flagged === true || raw.isStarred === true || labels.includes("flagged") || labels.includes("starred");
  return {
    id,
    threadId: String(raw.threadId || raw.conversationId || id),
    subject: String(raw.subject || "(no subject)"),
    snippet: String(raw.snippet || raw.preview || raw.bodyPreview || raw.bodySnippet || "").slice(0, 160),
    body: lightweight ? "" : bodyOf(raw),
    from,
    to: toRaw.map(addressOf),
    cc: ccRaw.map(addressOf),
    bcc: bccRaw.map(addressOf),
    receivedAt: String(
      raw.receivedAt || raw.receivedDateTime || raw.sentAt || raw.sentDateTime || raw.createdDateTime || raw.date || ""
    ),
    unread: raw.unread === true || raw.isRead === false,
    flagged
  };
}

export async function aurinkoTokenForUser(uid: string, idToken: string) {
  let token = "";
  let accountId = "";
  let serviceType = "";
  let provider = "";
  let email = "";
  try {
    const userDoc = await getUserDocument(uid, idToken);
    token = readString(userDoc.fields, "aurinko_access_token");
    accountId = readString(userDoc.fields, "aurinko_account_id");
    serviceType = readString(userDoc.fields, "aurinko_service_type");
    provider = readString(userDoc.fields, "aurinko_provider");
    email = readString(userDoc.fields, "aurinko_email");
  } catch (err) {
    console.warn("Firestore REST token read failed; trying Admin", err);
  }
  if (!token) {
    try {
      const row = await adminReadUser(uid);
      token = String(row.aurinko_access_token || "");
      accountId = String(row.aurinko_account_id || accountId);
      serviceType = String(row.aurinko_service_type || serviceType);
      provider = String(row.aurinko_provider || provider);
      email = String(row.aurinko_email || email);
    } catch (adminErr) {
      console.warn("Admin token read failed", adminErr);
    }
  }
  if (!token) throw new Error("aurinko_not_connected");
  if (!serviceType) serviceType = provider === "microsoft" ? "Office365" : provider ? "Google" : "";
  return { token, accountId, serviceType, provider, email };
}

async function listFromEndpoints(token: string) {
  const paths = [
    "/email/messages?folder=inbox&count=30",
    "/email/messages?folder=INBOX&limit=30",
    "/email/messages?q=in%3Ainbox&count=30",
    "/email/messages?q=label%3Ainbox&limit=30",
    "/email/messages?count=30"
  ];
  for (const path of paths) {
    const listed = await aurinkoFetch(path, token);
    console.log("Aurinko email list", path, listed.status, listed.data);
    if (listed.status === 401) throw new Error("aurinko_unauthorized");
    if (listed.ok) return aurinkoRecords(listed.data);
  }

  const started = await startAurinkoSync(token, "/email/sync?daysWithin=14&awaitReady=true");
  if (started.unauthorized) throw new Error("aurinko_unauthorized");
  if (started.deltaToken) {
    const synced = await pullAurinkoUpdated(token, "/email/sync/updated", started.deltaToken);
    if (synced.length) return synced;
  }
  return [];
}

export async function listInboxWithAccessToken(accessToken: string) {
  const records = await listFromEndpoints(accessToken);
  const messages = mapListedMessages(records, true);
  console.log("Mapped inbox messages", messages.length);
  return messages;
}

export type DimadMailFolder = {
  id: string;
  name: string;
  type: string;
  unread: number;
  total: number;
  parentId: string;
};

const SYSTEM_FOLDER_ORDER = ["inbox", "drafts", "sent", "archive", "starred", "important", "junk", "trash"];

function folderTypeOf(raw: Record<string, unknown>, name: string) {
  const sys = String(
    raw.systemFolder || raw.sysFolder || raw.type || raw.role || raw.wellKnownName || raw.wellKnownFolderName || ""
  ).toLowerCase();
  const labels = Array.isArray(raw.sysLabels) ? raw.sysLabels.map((row) => String(row).toLowerCase()) : [];
  const hay = `${sys} ${name.toLowerCase()} ${labels.join(" ")}`;
  if (hay.includes("inbox")) return "inbox";
  if (hay.includes("draft")) return "drafts";
  if (hay.includes("sent")) return "sent";
  if (hay.includes("archive") || hay.includes("all mail")) return "archive";
  if (hay.includes("junk") || hay.includes("spam")) return "junk";
  if (hay.includes("trash") || hay.includes("bin") || hay.includes("deleted")) return "trash";
  if (hay.includes("star")) return "starred";
  if (hay.includes("important")) return "important";
  return "custom";
}

const FOLDER_LABELS: Record<string, string> = {
  inbox: "Inbox",
  drafts: "Drafts",
  sent: "Sent",
  archive: "Archive",
  starred: "Starred",
  important: "Important",
  junk: "Junk",
  trash: "Trash"
};

function tidyFolderName(name: string, type: string) {
  const raw = name.replace(/^\[Gmail\]\/?/i, "").trim();
  const titled = raw
    .replace(/^category[_ ]+/i, "")
    .replace(/[_-]+/g, " ")
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
    .join(" ");
  if (titled) return titled;
  return FOLDER_LABELS[type] || name;
}

function shouldKeepFolder(name: string, type: string) {
  const key = name.toLowerCase().trim();
  if (key === "[gmail]" || key === "gmail") return false;
  if (key === "chats" || key === "[gmail]/chats") return false;
  if (type === "archive" && /all mail/i.test(name)) return true;
  return true;
}

function mapFolder(raw: Record<string, unknown>): DimadMailFolder | null {
  const id = String(raw.id || raw.folderId || raw.name || raw.displayName || "");
  if (!id) return null;
  const rawName = String(raw.name || raw.displayName || raw.folderName || raw.label || "Folder");
  const type = folderTypeOf(raw, rawName);
  if (!shouldKeepFolder(rawName, type)) return null;
  return {
    id,
    name: tidyFolderName(rawName, type),
    type,
    unread: Number(raw.unreadCount || raw.unread || 0) || 0,
    total: Number(raw.totalCount || raw.total || raw.messageCount || raw.count || 0) || 0,
    parentId: String(raw.parentId || raw.parentFolderId || "")
  };
}

function sortFolders(folders: DimadMailFolder[]) {
  const seen = new Set<string>();
  return folders
    .filter((row) => {
      if (row.type === "custom") return true;
      if (seen.has(row.type)) return false;
      seen.add(row.type);
      return true;
    })
    .sort((a, b) => {
      const ai = SYSTEM_FOLDER_ORDER.indexOf(a.type);
      const bi = SYSTEM_FOLDER_ORDER.indexOf(b.type);
      const aRank = ai === -1 ? 100 : ai;
      const bRank = bi === -1 ? 100 : bi;
      if (aRank !== bRank) return aRank - bRank;
      return a.name.localeCompare(b.name);
    });
}

function mapListedMessages(records: Record<string, unknown>[], lightweight = true) {
  const byId = new Map<string, ReturnType<typeof mapMessage>>();
  records.forEach((row) => {
    const mapped = mapMessage(row, lightweight);
    if (mapped.id) byId.set(mapped.id, mapped);
  });
  return Array.from(byId.values());
}

export async function listEmailFolders(uid: string, idToken: string) {
  const { token } = await aurinkoTokenForUser(uid, idToken);
  const listed = await aurinkoFetch("/email/folders", token);
  console.log("Aurinko email folders", listed.status, listed.data);
  if (listed.status === 401) throw new Error("aurinko_unauthorized");
  if (!listed.ok) throw new Error(aurinkoError(listed.data, "Could not load mail folders."));
  const mapped = aurinkoRecords(listed.data)
    .map(mapFolder)
    .filter((row): row is DimadMailFolder => !!row);
  const folders = sortFolders(mapped);
  console.log("Mapped mail folders", folders.length, folders);
  return folders;
}

async function listFromFolder(token: string, folderId: string) {
  const encoded = encodeURIComponent(folderId);
  const paths = [
    `/email/folders/${encoded}/messages?count=30`,
    `/email/folders/${encoded}/messages?limit=30`,
    `/email/messages?folderId=${encoded}&count=30`,
    `/email/messages?folder=${encoded}&count=30`
  ];
  for (const path of paths) {
    const listed = await aurinkoFetch(path, token);
    console.log("Aurinko folder messages", path, listed.status);
    if (listed.status === 401) throw new Error("aurinko_unauthorized");
    if (!listed.ok) continue;
    const batch = aurinkoRecords(listed.data);
    if (batch.length || listed.ok) return batch;
  }
  return [];
}

export async function listEmailMessages(uid: string, idToken: string, folderId?: string) {
  const { token } = await aurinkoTokenForUser(uid, idToken);
  if (folderId) {
    const records = await listFromFolder(token, folderId);
    const messages = mapListedMessages(records, true);
    console.log("Mapped folder messages", folderId, messages.length);
    return messages;
  }
  return listInboxWithAccessToken(token);
}

export async function getEmailMessage(uid: string, idToken: string, id: string) {
  const { token } = await aurinkoTokenForUser(uid, idToken);
  let listed = await aurinkoFetch(`/email/messages/${encodeURIComponent(id)}?bodyType=html`, token);
  console.log("Aurinko email message html", id, listed.status);
  if (listed.status === 401) throw new Error("aurinko_unauthorized");
  if (!listed.ok) {
    listed = await aurinkoFetch(`/email/messages/${encodeURIComponent(id)}`, token);
    console.log("Aurinko email message fallback", id, listed.status);
  }
  if (!listed.ok) throw new Error("email_get_failed");
  const payload = listed.data as Record<string, unknown>;
  const raw = (payload.resource as Record<string, unknown>) || payload;
  const mapped = mapMessage(raw);
  mapped.body = await embedInlineImages(token, mapped.id || id, mapped.body, raw);
  return mapped;
}

function aurinkoError(data: unknown, fallback: string) {
  if (!data || typeof data !== "object") return fallback;
  const row = data as Record<string, unknown>;
  return String(row.message || row.error || row.detail || row.title || fallback);
}

function parseAddresses(value: string) {
  return String(value || "")
    .split(/[,;]+/)
    .map((part) => part.trim())
    .filter(Boolean)
    .map((address) => ({ address }));
}

export async function sendEmailMessage(
  uid: string,
  idToken: string,
  payload: {
    to: string;
    subject: string;
    body: string;
    cc?: string;
    bcc?: string;
    threadId?: string;
    bodyType?: "text" | "html";
    attachments?: Array<{ name?: string; content?: string; contentType?: string; mimeType?: string }>;
  }
) {
  const { token } = await aurinkoTokenForUser(uid, idToken);
  return sendEmailWithToken(token, payload);
}

function outgoingBody(payload: {
  to: string;
  subject: string;
  body: string;
  cc?: string;
  bcc?: string;
  threadId?: string;
  attachments?: Array<{ name?: string; content?: string; contentType?: string; mimeType?: string }>;
}) {
  const to = parseAddresses(payload.to);
  if (!to.length) throw new Error("Enter at least one recipient.");
  const cc = parseAddresses(payload.cc || "");
  const bcc = parseAddresses(payload.bcc || "");
  const attachments = Array.isArray(payload.attachments)
    ? payload.attachments
        .filter((item) => item && item.content && item.name)
        .map((item) => ({
          name: String(item.name),
          content: String(item.content).replace(/^data:[^;]+;base64,/, ""),
          mimeType: String(item.contentType || item.mimeType || "application/octet-stream")
        }))
    : [];
  return JSON.stringify({
    subject: payload.subject || "(No Subject)",
    body: payload.body,
    to,
    ...(cc.length ? { cc } : {}),
    ...(bcc.length ? { bcc } : {}),
    ...(payload.threadId ? { threadId: payload.threadId } : {}),
    ...(attachments.length ? { attachments } : {})
  });
}

export async function sendEmailWithToken(
  token: string,
  payload: {
    to: string;
    subject: string;
    body: string;
    cc?: string;
    bcc?: string;
    threadId?: string;
    bodyType?: "text" | "html";
    attachments?: Array<{ name?: string; content?: string; contentType?: string; mimeType?: string }>;
  }
) {
  const body = outgoingBody(payload);
  const bodyType = payload.bodyType === "html" ? "html" : "text";
  let sent = await aurinkoFetch(`/email/messages?bodyType=${bodyType}&returnIds=true`, token, { method: "POST", body });
  console.log("Aurinko send email /messages", sent.status, sent.data);
  if (!sent.ok && sent.status !== 401) {
    sent = await aurinkoFetch("/email/messages/send?returnIds=true", token, { method: "POST", body });
    console.log("Aurinko send email /messages/send", sent.status, sent.data);
  }
  if (sent.status === 401) throw new Error("Mailbox session expired. Reconnect Gmail / Outlook.");
  if (!sent.ok) throw new Error(aurinkoError(sent.data, "Aurinko could not send this email."));
  return sent.data;
}

export async function scheduleEmailWithToken(
  token: string,
  payload: {
    to: string;
    subject: string;
    body: string;
    cc?: string;
    bcc?: string;
    bodyType?: "text" | "html";
    sendAt: string;
  }
) {
  const body = outgoingBody(payload);
  const bodyType = payload.bodyType === "html" ? "html" : "text";
  const draft = await aurinkoFetch(`/email/drafts?bodyType=${bodyType}`, token, { method: "POST", body });
  console.log("Aurinko create draft", draft.status, draft.data);
  if (draft.status === 401) throw new Error("Mailbox session expired. Reconnect Gmail / Outlook.");
  if (!draft.ok) throw new Error(aurinkoError(draft.data, "Aurinko could not schedule this email."));
  const draftId = String((draft.data as { id?: string } | null)?.id || "");
  if (!draftId) throw new Error("Aurinko did not return a draft id.");
  const sendAt = encodeURIComponent(payload.sendAt);
  const scheduled = await aurinkoFetch(`/email/drafts/${encodeURIComponent(draftId)}/send?sendTime=${sendAt}`, token, {
    method: "POST",
    body: JSON.stringify({})
  });
  console.log("Aurinko schedule draft", scheduled.status, scheduled.data);
  if (scheduled.status === 401) throw new Error("Mailbox session expired. Reconnect Gmail / Outlook.");
  if (!scheduled.ok) throw new Error(aurinkoError(scheduled.data, "Aurinko could not schedule this email."));
  return { draftId, scheduled: scheduled.data };
}

export async function mutateEmailMessage(
  uid: string,
  idToken: string,
  input: { id: string; action: "read" | "unread" | "star" | "unstar" | "trash" }
) {
  const { token } = await aurinkoTokenForUser(uid, idToken);
  const id = encodeURIComponent(input.id);
  if (input.action === "trash") {
    const deleted = await aurinkoFetch(`/email/messages/${id}`, token, { method: "DELETE" });
    console.log("Aurinko trash message", deleted.status, deleted.data);
    if (deleted.status === 401) throw new Error("aurinko_unauthorized");
    if (!deleted.ok && deleted.status !== 404) {
      throw new Error(aurinkoError(deleted.data, "Could not move this message to Trash."));
    }
    return { ok: true, action: input.action };
  }
  const payload =
    input.action === "read"
      ? { unread: false }
      : input.action === "unread"
        ? { unread: true }
        : input.action === "star"
          ? { flagged: true }
          : { flagged: false };
  const updated = await aurinkoFetch(`/email/messages/${id}/status`, token, {
    method: "POST",
    body: JSON.stringify(payload)
  });
  console.log("Aurinko message status", input.action, updated.status, updated.data);
  if (updated.status === 401) throw new Error("aurinko_unauthorized");
  if (!updated.ok) throw new Error(aurinkoError(updated.data, "Could not update this message."));
  return { ok: true, action: input.action };
}
