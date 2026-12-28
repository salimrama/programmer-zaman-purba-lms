import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import type { APIResponse } from "@playwright/test";
import { loadEnvFile } from "./load-env";

loadEnvFile();

export const ROOT = process.cwd();
export const MAILPIT_URL =
  process.env.E2E_MAILPIT_URL ?? "http://localhost:8025";

export function sqlLiteral(value: string) {
  return `'${value.replaceAll("'", "''")}'`;
}

export function psql(sql: string) {
  return execFileSync(
    "docker",
    [
      "compose",
      "exec",
      "-T",
      "db",
      "psql",
      "-U",
      process.env.POSTGRES_USER ?? "postgres",
      "-d",
      process.env.POSTGRES_DB ?? "programmer_zaman_purba",
      "-At",
      "-v",
      "ON_ERROR_STOP=1",
      "-c",
      sql,
    ],
    { cwd: ROOT, encoding: "utf8" },
  ).trim();
}

export function queryJson<T>(selectQuery: string): T[] {
  const raw = psql(
    `SELECT COALESCE(json_agg(t), '[]'::json)::text FROM (${selectQuery}) t`,
  );
  return JSON.parse(raw) as T[];
}

export async function readJsonResponse<T>(
  response: APIResponse,
  label: string,
): Promise<T> {
  const text = await response.text();
  if (!response.ok()) {
    throw new Error(`${label} gagal (${response.status()}): ${text}`);
  }
  return (text ? JSON.parse(text) : {}) as T;
}

export interface MailpitMessage {
  ID: string;
  Subject: string;
  To?: Array<{ Address?: string; Name?: string }>;
}

export async function clearMailpit() {
  await fetch(`${MAILPIT_URL}/api/v1/messages`, { method: "DELETE" });
}

export async function getMailpitMessages(): Promise<MailpitMessage[]> {
  const response = await fetch(`${MAILPIT_URL}/api/v1/messages?limit=200`);
  const payload = (await response.json()) as {
    messages?: MailpitMessage[];
  };
  return payload.messages ?? [];
}

export async function waitForMailpitMessage(
  recipient: string,
  subjectPart: string,
) {
  const deadline = Date.now() + 12_000;
  while (Date.now() < deadline) {
    const messages = await getMailpitMessages();
    const found = messages.find(
      (message) =>
        message.Subject.includes(subjectPart) &&
        (message.To ?? []).some(
          (target) =>
            (target.Address ?? "").toLowerCase() === recipient.toLowerCase(),
        ),
    );
    if (found) {
      return found;
    }
    await new Promise((resolve) => setTimeout(resolve, 300));
  }
  throw new Error(
    `Email dengan subjek mengandung "${subjectPart}" untuk ${recipient} tidak ditemukan di Mailpit`,
  );
}

export async function waitForMailpitLink(
  recipient: string,
  subjectPart: string,
  linkPattern: RegExp,
) {
  const deadline = Date.now() + 12_000;
  const flags = linkPattern.flags.includes("g")
    ? linkPattern.flags
    : `${linkPattern.flags}g`;
  const matcher = new RegExp(linkPattern.source, flags);
  while (Date.now() < deadline) {
    const messages = await getMailpitMessages();
    for (const message of messages) {
      const matchesRecipient = (message.To ?? []).some(
        (target) =>
          (target.Address ?? "").toLowerCase() === recipient.toLowerCase(),
      );
      if (!message.Subject.includes(subjectPart) || !matchesRecipient) {
        continue;
      }
      const detailResponse = await fetch(
        `${MAILPIT_URL}/api/v1/message/${encodeURIComponent(message.ID)}`,
      );
      if (!detailResponse.ok) {
        continue;
      }
      const detail = (await detailResponse.json()) as {
        HTML?: string;
        Text?: string;
      };
      const content = `${detail.HTML ?? ""}\n${detail.Text ?? ""}`.replaceAll(
        "&amp;",
        "&",
      );
      for (const match of content.matchAll(matcher)) {
        const candidate = (match[0] ?? "").replace(/[),.;]+$/, "");
        if (!candidate) {
          continue;
        }
        try {
          return new URL(candidate).toString();
        } catch {
          continue;
        }
      }
    }
    await new Promise((resolve) => setTimeout(resolve, 300));
  }
  throw new Error(
    `Tautan dengan pola ${linkPattern} untuk ${recipient} tidak ditemukan di email Mailpit`,
  );
}

export async function waitForMailpitOtp(
  recipient: string,
  subjectPart: string,
  length = 6,
) {
  const deadline = Date.now() + 12_000;
  const textPattern = new RegExp(`(?<!\\d)(\\d{${length}})(?!\\d)`);
  const htmlPattern = new RegExp(`>\\s*(\\d{${length}})\\s*<`);
  while (Date.now() < deadline) {
    const messages = await getMailpitMessages();
    for (const message of messages) {
      const matchesRecipient = (message.To ?? []).some(
        (target) =>
          (target.Address ?? "").toLowerCase() === recipient.toLowerCase(),
      );
      if (!message.Subject.includes(subjectPart) || !matchesRecipient) {
        continue;
      }
      const detailResponse = await fetch(
        `${MAILPIT_URL}/api/v1/message/${encodeURIComponent(message.ID)}`,
      );
      if (!detailResponse.ok) {
        continue;
      }
      const detail = (await detailResponse.json()) as {
        HTML?: string;
        Text?: string;
      };
      const textMatch = (detail.Text ?? "").match(textPattern);
      if (textMatch?.[1]) {
        return textMatch[1];
      }
      const htmlMatch = (detail.HTML ?? "").match(htmlPattern);
      if (htmlMatch?.[1]) {
        return htmlMatch[1];
      }
    }
    await new Promise((resolve) => setTimeout(resolve, 300));
  }
  throw new Error(
    `Kode OTP ${length} digit untuk ${recipient} tidak ditemukan di email Mailpit`,
  );
}

export function hostStoragePath(relativePath: string) {
  const storageRoot = path.resolve(ROOT, "storage");
  const absolutePath = path.resolve(storageRoot, relativePath.replace(/^\/+/, ""));
  if (!absolutePath.startsWith(`${storageRoot}${path.sep}`)) {
    throw new Error(`Path storage tidak aman: ${relativePath}`);
  }
  return absolutePath;
}

export function removeHostStorageFiles(paths: Array<string | null | undefined>) {
  for (const relativePath of paths) {
    if (!relativePath || relativePath.includes("templates/certificate-base.pdf")) {
      continue;
    }
    try {
      const absolutePath = hostStoragePath(relativePath);
      fs.rmSync(absolutePath, { force: true });
    } catch {
      // File sementara mungkin sudah dihapus oleh cleanup server.
    }
  }
}

export function runInAppContainer(script: string) {
  return execFileSync(
    "docker",
    ["compose", "exec", "-T", "app", "npx", "tsx", "-e", script],
    { cwd: ROOT, encoding: "utf8" },
  ).trim();
}

export async function pollDbValue(
  sql: string,
  predicate: (value: string) => boolean,
  timeoutMs = 12_000,
) {
  const deadline = Date.now() + timeoutMs;
  let last = "";
  while (Date.now() < deadline) {
    last = psql(sql);
    if (predicate(last)) {
      return last;
    }
    await new Promise((resolve) => setTimeout(resolve, 300));
  }
  throw new Error(`Nilai DB tidak memenuhi kondisi. Terakhir: ${last}`);
}
