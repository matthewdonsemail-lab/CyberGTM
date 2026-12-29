// Everything on the owner's X account, through the log SDK: checks, the one queue, follows and what came back.
// Only "send" and "follow" with live: true act on X, and both need the name of who approved them.
import { readFileSync } from "node:fs";
import { createLog, LogAnswerLost, LogRefusal } from "@listeningkit/log/src/sdk/index.ts";

type Target = { handle: string; tweet_url: string; text: string; post_text: string };
type Request =
  | { kind: "check"; account: string; targets: Target[] }
  | { kind: "send"; account: string; by: string; live: boolean; targets: Target[]; window: string; min_gap: number }
  | { kind: "follow"; account: string; by: string; live: boolean; user_id: string }
  | { kind: "profiles"; account: string; handles: string[] }
  | { kind: "watch"; account: string; sent_urls: string[] };

const request = JSON.parse(readFileSync(process.argv[2]!, "utf8")) as Request;
const { account } = request;
const log = await createLog();
const out = {
  ok: true, lost: false, detail: "",
  voice: null as null | { score: number; needed: number; pass: boolean },
  plan: [] as { handle: string; at: string }[],
  profiles: [] as { handle: string; found: boolean; name: string; bio: string; website: string; location: string; followers: number; following: number }[],
  items: [] as { tweet_url: string; status: string; sent_id: string; sent_url: string; result: string }[],
  replies: [] as { id: string; handle: string; text: string; at: string; url: string; to_url: string }[],
};
// Log's own code and detail say why. Its stderr also holds ordinary progress lines.
const reason = (error: LogRefusal) => {
  const { code, detail } = (error.answer.data ?? {}) as { code?: string; detail?: string };
  return ([code, detail].filter(Boolean).join(": ") || error.answer.stderr || error.answer.stdout || error.message).trim();
};
// Log lets one call at a time onto the X session, so a long one from another program can hold up a read here.
const LONGEST_READ_MS = 60_000;
const inTime = <T>(work: Promise<T>): Promise<T> => {
  let timer: ReturnType<typeof setTimeout>;
  const late = new Promise<never>((_, refuse) => {
    timer = setTimeout(() => refuse(new Error("log's X session was busy with another call for a minute")), LONGEST_READ_MS);
  });
  return Promise.race([work, late]).finally(() => clearTimeout(timer));
};
const whole = <T>(data: unknown, name: string): T => {
  if (data === null || typeof data !== "object") throw new Error(`${name}: log's answer was too long to read`);
  return data as T;
};

try {
  if (request.kind === "check") {
    const [target] = request.targets as [Target];
    const gate = await log.voice({ to: target.handle, text: target.text, context: target.post_text, publicReply: true, json: true }).catch((error) => {
      if (error instanceof LogRefusal && typeof (error.answer.data as any)?.score?.score === "number") return error.answer;
      throw error;
    });
    const { score } = whole<{ score: { score: number; threshold: number; pass: boolean; blocks: unknown[] } }>(gate.data, "voice");
    out.voice = { score: score.score, needed: score.threshold, pass: score.pass };
    await log.twitter.queueSend({ account, by: "notApproved", action: "reply", targets: JSON.stringify(request.targets), json: true });
  } else if (request.kind === "send") {
    const input = { account, by: request.by, action: "reply" as const, targets: JSON.stringify(request.targets), window: request.window, minGap: request.min_gap, json: true };
    if (request.live) {
      // The run lives in this process, so stay until log says every reply is out.
      out.detail = (await log.finish(await log.twitter.queueSendLive({ ...input, confirmLive: true }), { onProgress: (line) => console.error(line) })).stdout;
    } else {
      const plan = whole<{ events: { n: number; at: string }[]; items: { n: number; handle: string }[] }>((await log.twitter.queueSend(input)).data, "queue");
      out.plan = plan.events.map((event) => ({ handle: plan.items.find((item) => item.n === event.n)?.handle ?? "", at: event.at }));
    }
  } else if (request.kind === "profiles") {
    // One at a time, on the owner's own X session. Any refusal but "no such person" ends the reading.
    for (const handle of request.handles) {
      try {
        const { user } = whole<{ user: any }>((await inTime(log.twitter.posts({ account, user: handle, limit: 1, json: true }))).data, "posts");
        const links = [user.website, ...(user.bioLinks ?? [])].filter(Boolean);
        out.profiles.push({ handle, found: true, name: user.name ?? "", bio: user.bio ?? "", website: [...new Set(links)].join(" "), location: user.location ?? "", followers: user.followers ?? 0, following: user.following ?? 0 });
      } catch (error) {
        if (!(error instanceof LogRefusal) || !/UserNotFound|UserUnavailable/.test(reason(error))) throw error;
        out.profiles.push({ handle, found: false, name: "", bio: "", website: "", location: "", followers: 0, following: 0 });
      }
    }
  } else if (request.kind === "follow") {
    const input = { account, userId: request.user_id, approvedBy: request.by, json: true };
    out.detail = (request.live ? await log.twitter.followLive({ ...input, confirmLive: true }) : await log.twitter.follow(input)).stdout;
  } else {
    const { items } = whole<{ items: any[] }>((await log.twitter.queueShow({ account, all: true, json: true })).data, "queue");
    out.items = items.filter((item) => item.tweetUrl).map((item) => ({ tweet_url: item.tweetUrl, status: item.status, sent_id: item.sentId ?? "", sent_url: item.sentUrl ?? "", result: item.result ?? (item.heldFor ?? []).join(" | ") }));
    for (const to_url of request.sent_urls) {
      const { rows } = whole<{ rows: { first: any[] } }>((await log.twitter.notifications({ account, stored: true, type: "replies", post: to_url, limit: 5, json: true })).data, "notifications");
      out.replies.push(...rows.first.map((row) => ({ id: row.tweetId ?? row.key, handle: row.handle ?? "", text: row.text ?? "", at: row.at ?? "", url: row.tweetUrl ?? "", to_url })));
    }
  }
} catch (error) {
  out.ok = false;
  out.lost = error instanceof LogAnswerLost;
  out.detail = error instanceof LogRefusal ? reason(error) : String(error);
}
await log.close();
console.log(JSON.stringify(out));
process.exit(0);
