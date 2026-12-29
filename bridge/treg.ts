// Calls treg through log's own treg client and prints one JSON object for the Blood program.
// The SDK's treg.callLive leaves out an answer over 40 KB, and asking again in parts is paid for again, so the client is
// used directly.
// A free call is asked for first. Once treg's free calls for the hour are used up, the rest are paid for.
import { readFileSync } from "node:fs";
import { createTregClient } from "@listeningkit/log/src/extensions/treg/index.ts";

type Request =
  | { kind: "search"; searches: { query: string; days: string }[] }
  | { kind: "circle"; handles: string[] }
  | { kind: "shared"; handles: string[]; circle: string[] }
  | { kind: "post"; post_id: string };

const SEARCH = "anyapi.x.search.posts";
const POST = "getxapi.x.post.detail";

const DAYS_BACK = 45;
const since = new Date(Date.now() - DAYS_BACK * 86_400_000).toISOString().slice(0, 10);
// `days` says which days to search. Empty means the first time, over all of them. A search may say itself if it wants replies.
const complete = (query: string, days: string) =>
  [query, "filter:blue_verified lang:en", /filter:replies/.test(query) ? "" : "-filter:replies", days || `since:${since}`]
    .filter(Boolean).join(" ");
// X's "Top" finds other posts than "Latest", and far more of them are about a real attack.
const ORDERS = ["Latest", "Top"];
const MOST_PAID = 150;
// 200 followers a page, the newest first.
const FOLLOWER_PAGES = 5;
const AT_ONCE = 6;
const PAGE = 20;

class TooManyPaid extends Error {}
let freeLeft = true;
let paid = 0;

// The id to call next, and whether it costs money.
function priced(id: string): string {
  if (freeLeft) return `${id}:free`;
  if (++paid > MOST_PAID) throw new TooManyPaid();
  return id;
}

const treg = createTregClient();
async function call(id: string, input: { method?: string; params?: Record<string, string>; data?: object }): Promise<any> {
  const wasFree = freeLeft;
  const run = await treg.call({
    id: priced(id),
    params: Object.entries(input.params ?? {}),
    ...(input.method ? { method: input.method } : {}),
    ...(input.data ? { data: JSON.stringify(input.data) } : {}),
  });
  if (run.ok) return JSON.parse(run.stdout);
  const said = `${run.stderr} ${run.stdout}`;
  if (!wasFree || !said.includes("sponsored_refused")) throw new Error(said.replace(/\s+/g, " ").trim().slice(0, 300));
  freeLeft = false;
  return call(id, input);
}

async function each<In, Out>(items: In[], work: (item: In) => Promise<Out[]>, errors: string[]): Promise<Out[]> {
  let left = 0;
  const queue = items.map((item, at) => ({ item, at }));
  const out: Out[][] = items.map(() => []);
  await Promise.all(
    Array.from({ length: AT_ONCE }, async () => {
      for (let next = queue.shift(); next; next = queue.shift()) {
        try {
          out[next.at] = await work(next.item);
        } catch (error) {
          if (error instanceof TooManyPaid) left++;
          else errors.push(`${JSON.stringify(next.item)}: ${String(error).split("\n").at(-1)}`);
        }
      }
    }),
  );
  if (left) errors.push(`${left} of ${items.length} calls were not made: ${MOST_PAID} paid calls is the most for one run`);
  return out.flat();
}

const PICKED = "[.id,.text,.createdUtc,.likeCount,.replyCount,.retweetCount,.quoteCount,.viewCount,.authorId,.authorUsername,.authorName,.authorFollowers,.authorVerified,.authorVerificationType]";
const finished = new Map<string, number>();
async function search({ query, days, order }: { query: string; days: string; order: string }) {
  const jq = `{rows: [.data.items[] | ${PICKED}]}`;
  const answer = await call(SEARCH, { method: "POST", params: { jq }, data: { query: complete(query, days), limit: PAGE, queryType: order } });
  const rows: any[] | undefined = answer?.output?.rows;
  if (!Array.isArray(rows)) throw new Error(`unexpected search answer: ${JSON.stringify(answer).slice(0, 300)}`);
  finished.set(query, (finished.get(query) ?? 0) + 1);
  return rows.map(([id, text, created, likes, replies, reposts, quotes, views, author_id, username, name, followers, verified, kind]) => ({
    id, text, created_at: created ?? 0, likes: likes ?? 0, replies: replies ?? 0, reposts: reposts ?? 0, quotes: quotes ?? 0, views: views ?? 0,
    account: { id: author_id, username, name: name ?? "", followers: followers ?? 0, verified: verified === true, verification_type: kind ?? "" },
    query,
  }));
}

// Everybody the account follows and everybody who follows it.
type Known = { id: string; username: string; name: string; bio: string; location: string; followers: number; following: number; follows_us: boolean; we_follow: boolean };
async function circle(account: string): Promise<Known[]> {
  const list = async (kind: "followers" | "following") => {
    const rows: any[] = [];
    for (let cursor = "", more = true; more; ) {
      const data = await call(`getxapi.x.user.${kind}`, { params: { userName: account, ...(cursor ? { cursor } : {}) } });
      if (!Array.isArray(data[kind])) throw new Error(`${kind}: no list came back`);
      rows.push(...data[kind]);
      cursor = data.next_cursor ?? "";
      more = data.has_more === true && cursor !== "";
    }
    return rows;
  };
  const [followers, following] = await Promise.all([list("followers"), list("following")]);
  const known = new Map<string, Known>();
  const keep = (row: any, tie: "follows_us" | "we_follow") => {
    const seen = known.get(row.id) ?? {
      id: row.id, username: row.userName, name: row.name ?? "", bio: row.description ?? "", location: row.location ?? "",
      followers: row.followers ?? 0, following: row.following ?? 0, follows_us: false, we_follow: false,
    };
    known.set(row.id, { ...seen, [tie]: true });
  };
  for (const row of followers) keep(row, "follows_us");
  for (const row of following) keep(row, "we_follow");
  return [...known.values()];
}

// Who in the owner's circle follows somebody. Only the newest followers are read, so a big account may share more.
async function shared(handle: string, circle: Set<string>) {
  const known: string[] = [];
  let read = 0;
  for (let page = 0, cursor = ""; page < FOLLOWER_PAGES; page++) {
    const data = await call("getxapi.x.user.followers", { params: { userName: handle, ...(cursor ? { cursor } : {}) } });
    if (!Array.isArray(data.followers)) throw new Error("no followers came back");
    read += data.followers.length;
    for (const { id } of data.followers) if (circle.has(id)) known.push(id);
    cursor = data.next_cursor ?? "";
    if (data.has_more !== true || cursor === "") break;
  }
  return [{ handle, read, known }];
}

async function post(id: string) {
  const { data } = await call(POST, { method: "GET", params: { id } });
  if (!data?.id) throw new Error("no post came back");
  const by = data.author;
  return [{
    id: data.id, text: data.text, created_at: Math.floor(Date.parse(data.createdAt) / 1000), likes: data.likeCount ?? 0, replies: data.replyCount ?? 0,
    reposts: data.retweetCount ?? 0, quotes: data.quoteCount ?? 0, views: data.viewCount ?? 0,
    account: { id: by.id, username: by.userName, name: by.name ?? "", followers: by.followers ?? 0, verified: by.isBlueVerified === true, verification_type: "" },
    query: "",
  }];
}

const request = JSON.parse(readFileSync(process.argv[2]!, "utf8")) as Request;
const errors: string[] = [];
const posts = request.kind === "search" ? await each(request.searches.flatMap((one) => ORDERS.map((order) => ({ ...one, order }))), search, errors)
  : request.kind === "post" ? await each([request.post_id], post, errors) : [];
const known = request.kind === "circle" ? await each(request.handles, circle, errors) : [];
const circleOf = request.kind === "shared" ? new Set(request.circle) : new Set<string>();
const sharers = request.kind === "shared" ? await each(request.handles, (handle) => shared(handle, circleOf), errors) : [];
// A search counts as run only when each of its calls came back, so days that failed are searched again.
const asked = request.kind === "search" ? request.searches.map(({ query }) => query) : [];
const ran = [...new Set(asked)].filter((query) => finished.get(query) === ORDERS.length * asked.filter((one) => one === query).length);
console.log(JSON.stringify({ posts, ran, known, sharers, errors }));
