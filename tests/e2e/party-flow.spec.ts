/**
 * Multi-context E2E: a signed-in host and two guests (separate browser
 * contexts, so separate cookies) play a party containing all six games.
 * Lobby, joining and the game screens are exercised through the real UI;
 * in-game moves go through each context's own authenticated session so the
 * test stays fast while every move still passes server validation.
 */
import { expect, test, type APIRequestContext, type BrowserContext, type Page } from "@playwright/test";

type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

const PLAYLIST = [
  { gameType: "truth-or-dare", rounds: 2, config: { truthsPerPlayer: 1, daresPerPlayer: 1 } },
  { gameType: "most-likely-to", rounds: 1 },
  { gameType: "who-said-that", rounds: 3 },
  { gameType: "finish-the-sentence", rounds: 1 },
  { gameType: "impostor", rounds: 1 },
  { gameType: "secret-mission", rounds: 1, config: { minutes: 2 } },
];
const GAME_NAMES = ["Truth or Dare", "Most Likely To", "Who Said That?", "Finish the Sentence", "The Impostor", "Secret Mission"];

async function post(req: APIRequestContext, base: string, url: string, data: unknown) {
  const res = await req.post(url, { data, headers: { Origin: base } });
  return { ok: res.ok(), body: (await res.json().catch(() => ({}))) as Json };
}

/** One move for a player, decided only from that player's authorised snapshot. */
async function playMove(req: APIRequestContext, base: string, roomId: string, isHost: boolean): Promise<string | null> {
  const s = (await (await req.get(`/api/rooms/${roomId}/state`)).json()) as Json;
  const me: string = s.me.id;
  const ids: string[] = s.players.map((p: Json) => p.id);
  const other = ids.find((x) => x !== me)!;
  const act = (action: Json) => post(req, base, `/api/rooms/${roomId}/action`, { scope: "game", action });
  const party = s.party;
  if (!party || party.phase === "PARTY_COMPLETE") return party?.phase ?? null;
  for (const r of s.private?.missions?.verifyRequests ?? []) await post(req, base, `/api/rooms/${roomId}/action`, { scope: "mission", action: { type: "verify", claimantId: r.claimantId, approve: true } });
  if (party.deadline && s.serverNow > party.deadline + 300) await post(req, base, `/api/rooms/${roomId}/advance`, {});
  // Host skips intros / results to keep the run short.
  if (isHost && (party.phase === "GAME_INTRO" || party.phase === "GAME_RESULTS")) await post(req, base, `/api/rooms/${roomId}/action`, { scope: "host", type: "next" });
  const g = party.game;
  const p = s.private?.game ?? {};
  if (party.phase !== "IN_GAME" || !g) return party.phase;
  switch (g.type) {
    case "truth-or-dare":
      if (g.phase === "SUBMISSION") {
        if (p.submitted.truth < g.submission.required.truth) await act({ type: "submit-card", kind: "truth", text: "What's your most-used emoji?" });
        else if (p.submitted.dare < g.submission.required.dare) await act({ type: "submit-card", kind: "dare", text: "Do your best robot dance" });
      } else if (g.phase === "CHOICE" && g.targets[0] === me) await act({ type: "choose", kind: g.availableKinds[0] });
      else if (g.phase === "PICK" && g.targets[0] === me) await act({ type: "pick-card", index: 0 });
      else if (g.phase === "JURY" && !p.myJuryVote) await act({ type: "jury-vote", targetId: other });
      else if (g.phase === "ANSWERING" && !p.myAnswer) await act({ type: "answer", text: "No comment!" });
      else if (g.phase === "ACTIVE_ROUND" && g.targets.includes(me) && !g.finished.includes(me) && !g.skipped.includes(me)) await act({ type: "finish" });
      break;
    case "most-likely-to":
      if (g.phase === "VOTING" && !p.myVote) await act({ type: "vote", targetId: other });
      break;
    case "who-said-that":
      if (g.phase === "SUBMISSION" && !p.myFact) await act({ type: "submit-fact", text: "I have never seen a single Star Wars film.", consent: true });
      else if (g.phase === "GUESSING" && g.fact && !p.myGuess) await act({ type: "guess", targetId: other });
      break;
    case "finish-the-sentence":
      if (g.phase === "ANSWERING" && !p.myAnswer) await act({ type: "answer", text: "a very confused penguin" });
      else if (g.phase === "VOTING" && !p.myVote) {
        const c = g.ballot.find((b: Json) => b.id !== p.myAnswerId);
        if (c) await act({ type: "vote", answerId: c.id });
      }
      break;
    case "impostor":
      if (g.phase === "ROLE_REVEAL" && !p.ready) await act({ type: "ready" });
      else if (g.phase === "CLUES" && !p.myClue) await act({ type: "clue", text: null });
      else if (g.phase === "VOTING" && !p.myVote) await act({ type: "vote", targetId: other });
      else if (g.phase === "IMPOSTOR_GUESS" && p.role === "impostor") await act({ type: "guess-word", guess: null });
      break;
    case "secret-mission":
      if (isHost && g.phase === "ACTIVE") await post(req, base, `/api/rooms/${roomId}/action`, { scope: "host", type: "next" });
      break;
  }
  return `${g.type}:${g.phase}`;
}

async function joinAsGuest(context: BrowserContext, code: string, nickname: string): Promise<Page> {
  const page = await context.newPage();
  await page.goto(`/join/${code}`);
  await page.getByLabel("Pick a nickname").fill(nickname);
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await page.getByRole("radio", { name: "The Trickster" }).click();
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Join the party" }).click();
  await expect(page).toHaveURL(/\/party\//);
  await expect(page.getByRole("heading", { name: "E2E Party" })).toBeVisible();
  return page;
}

test("host + two guests play all six games", async ({ browser, baseURL }) => {
  const base = baseURL!;
  const hostCtx = await browser.newContext();
  const host = await hostCtx.newPage();

  // Host signs in through the UI (seeded dev account) and is redirected back.
  await host.goto("/create-party");
  await expect(host).toHaveURL(/\/sign-in/);
  await host.getByLabel("Email").fill("host@plottwist.test");
  await host.getByLabel("Password").fill("plottwist-dev");
  await host.getByRole("button", { name: "Sign in" }).click();
  await expect(host.getByRole("heading", { name: "Build your party" })).toBeVisible();

  const created = await post(hostCtx.request, base, "/api/rooms", {
    settings: { partyName: "E2E Party", answerSeconds: 20, votingSeconds: 10, secretMissionOverlay: true, publicDisplay: true },
    playlist: PLAYLIST,
  });
  expect(created.ok).toBe(true);
  const { roomId, code } = created.body as { roomId: string; code: string };
  await host.goto(`/party/${roomId}`);
  await expect(host.getByText("Waiting for at least one more player")).toBeVisible();

  // Guests join through the full guest flow in their own contexts.
  const g1Ctx = await browser.newContext();
  const g2Ctx = await browser.newContext();
  const g1 = await joinAsGuest(g1Ctx, code, "Guesty");
  const g2 = await joinAsGuest(g2Ctx, code, "Visitor");
  await expect(host.getByRole("heading", { name: /Players\s*3\/12/ })).toBeVisible();

  // A guest cannot start the party or use host controls.
  const forbidden = await post(g1Ctx.request, base, `/api/rooms/${roomId}/start`, {});
  expect(forbidden.ok).toBe(false);
  // A guest cannot read another room's state with a forged ID.
  expect((await g1Ctx.request.get(`/api/rooms/00000000-0000-4000-8000-000000000000/state`)).status()).toBeGreaterThanOrEqual(400);

  await host.getByRole("button", { name: "I'm ready!" }).click();
  await g1.getByRole("button", { name: "I'm ready!" }).click();
  await host.getByRole("button", { name: "Start the party" }).click();
  await expect(host.getByText("Game 1 of 6")).toBeVisible();
  await expect(g2.getByText("Game 1 of 6")).toBeVisible();

  const seen = new Set<string>();
  const players = [
    { req: hostCtx.request, isHost: true },
    { req: g1Ctx.request, isHost: false },
    { req: g2Ctx.request, isHost: false },
  ];
  const deadline = Date.now() + 7 * 60_000;
  while (Date.now() < deadline) {
    let phase: string | null = null;
    for (const pl of players) phase = (await playMove(pl.req, base, roomId, pl.isHost)) ?? phase;
    if (phase === "PARTY_COMPLETE") break;
    if (phase?.includes(":")) {
      const type = phase.split(":")[0];
      if (!seen.has(type)) {
        seen.add(type);
        // Each game's screen is rendered for real on the host's phone.
        const idx = PLAYLIST.findIndex((p) => p.gameType === type);
        await expect(host.locator("header").getByText(GAME_NAMES[idx], { exact: true }).first()).toBeVisible();
      }
    }
    await host.waitForTimeout(700);
  }
  expect([...seen].sort()).toEqual(PLAYLIST.map((p) => p.gameType).sort());

  for (const page of [host, g1, g2]) await expect(page.getByText("wrap!")).toBeVisible();
  await expect(host.getByRole("heading", { name: "Party awards" })).toBeVisible();

  // Recap is shareable and privacy-safe (no answers or submissions in it).
  await host.getByRole("link", { name: "View recap" }).click();
  await expect(host.getByRole("heading", { name: "E2E Party" })).toBeVisible();
  await expect(host.getByText("a very confused penguin")).toHaveCount(0);
  await expect(host.getByText("most-used emoji")).toHaveCount(0);

  await Promise.all([hostCtx.close(), g1Ctx.close(), g2Ctx.close()]);
});
