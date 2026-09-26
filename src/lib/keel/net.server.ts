import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import { AppError } from "./errors";
import { blockedHostname, isBlockedIp } from "./ssrf";

export async function assertResolvedHost(hostname: string): Promise<void> {
  const why = blockedHostname(hostname);
  if (why) throw new AppError(why);
  const host = hostname.toLowerCase().replace(/\.$/, "").replace(/^\[|\]$/g, "");
  if (isIP(host)) {
    if (isBlockedIp(host)) throw new AppError("That address is not allowed");
    return;
  }
  let records: { address: string }[];
  try {
    records = await lookup(host, { all: true });
  } catch {
    throw new AppError("Could not resolve that host");
  }
  if (!records.length) throw new AppError("Could not resolve that host");
  for (const record of records) {
    if (isBlockedIp(record.address)) {
      throw new AppError("That host resolves to a private address");
    }
  }
}
