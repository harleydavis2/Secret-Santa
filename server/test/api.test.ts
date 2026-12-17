import { beforeEach, describe, expect, it } from "vitest";
import request from "supertest";
import { createApp } from "../src/app.js";
import { prisma } from "../src/db.js";
import { resetDb, seedEvent, ADMIN } from "./helpers.js";

const app = createApp();

/** Log in as admin; returns an agent carrying the admin cookie. */
async function adminAgent() {
  const agent = request.agent(app);
  await agent.post("/api/admin/login").send(ADMIN).expect(200);
  return agent;
}

/** Verify a participant; returns an agent carrying the participant cookie. */
async function participantAgent(participantId: string, value: string) {
  const agent = request.agent(app);
  await agent
    .post("/api/participant/verify")
    .send({ participantId, value })
    .expect(200);
  return agent;
}

/** Move an event DRAFT -> READY -> ACTIVE via the real admin endpoints. */
async function startEvent(agent: request.Agent) {
  const report = await agent.post("/api/admin/event/validate").expect(200);
  expect(report.body.ok).toBe(true);
  await agent.post("/api/admin/event/start").expect(200);
}

beforeEach(resetDb);

describe("participant authentication", () => {
  it("accepts the registered email (case/space-insensitive)", async () => {
    const s = await seedEvent(3);
    await startEvent(await adminAgent());
    const agent = request.agent(app);
    const res = await agent
      .post("/api/participant/verify")
      .send({ participantId: s.participantIds[0], value: "  PERSON1@Example.EDU " });
    expect(res.status).toBe(200);
    expect(res.body.name).toBe("Person 1");
  });

  it("rejects a wrong email with a generic message", async () => {
    const s = await seedEvent(3);
    await startEvent(await adminAgent());
    const res = await request(app)
      .post("/api/participant/verify")
      .send({ participantId: s.participantIds[0], value: "nope@example.edu" });
    expect(res.status).toBe(401);
    expect(res.body.error).toBe("The details do not match. Please try again.");
  });

  it("only advertises the registered verification method", async () => {
    await seedEvent(3);
    const res = await request(app).get("/api/participants/search?q=person");
    expect(res.status).toBe(409); // event still DRAFT → search closed
    const admin = await adminAgent();
    await startEvent(admin);
    const res2 = await request(app).get("/api/participants/search?q=person 1");
    expect(res2.status).toBe(200);
    expect(res2.body[0].verificationMethod).toBe("EMAIL");
    // no contact details or gift ownership in search results
    expect(res2.body[0].email).toBeUndefined();
    expect(res2.body[0].mobile).toBeUndefined();
    expect(res2.body[0].giftNumber).toBeUndefined();
  });
});

describe("selection rules", () => {
  it("rejects selecting one's own gift", async () => {
    const s = await seedEvent(4);
    await startEvent(await adminAgent());
    const agent = await participantAgent(s.participantIds[0], s.emails[0]);
    const res = await agent
      .post("/api/participant/selection")
      .send({ giftId: s.giftIds[0] });
    expect(res.status).toBe(409);
    expect(res.body.error).toMatch(/own gift|gift you brought/i);
  });

  it("rejects an already-selected gift and a second selection", async () => {
    const s = await seedEvent(4);
    await startEvent(await adminAgent());
    const a = await participantAgent(s.participantIds[0], s.emails[0]);
    await a.post("/api/participant/selection").send({ giftId: s.giftIds[1] }).expect(200);

    // same participant again
    const again = await a.post("/api/participant/selection").send({ giftId: s.giftIds[2] });
    expect(again.status).toBe(409);
    expect(again.body.error).toMatch(/already selected/i);

    // different participant, same gift
    const b = await participantAgent(s.participantIds[1], s.emails[1]);
    const res = await b.post("/api/participant/selection").send({ giftId: s.giftIds[1] });
    expect(res.status).toBe(409);
    expect(res.body.error).toMatch(/no longer available/i);
  });

  it("lets only one of two concurrent picks of the same gift succeed", async () => {
    const s = await seedEvent(4);
    await startEvent(await adminAgent());
    const a = await participantAgent(s.participantIds[0], s.emails[0]);
    const b = await participantAgent(s.participantIds[1], s.emails[1]);
    const target = s.giftIds[3]; // owned by Person 4, safe for both

    const [ra, rb] = await Promise.all([
      a.post("/api/participant/selection").send({ giftId: target }),
      b.post("/api/participant/selection").send({ giftId: target })
    ]);
    const statuses = [ra.status, rb.status].sort();
    expect(statuses).toEqual([200, 409]);

    const count = await prisma.selection.count({ where: { giftId: target } });
    expect(count).toBe(1);
  });

  it("rejects a choice that makes the remaining assignment impossible", async () => {
    // P1..P4 own G-01..G-04.
    // P1 -> G-02, P2 -> G-03 leaves {P3,P4} and {G-01,G-04}.
    // Only P3->G-04 / P4->G-01 works. P3 taking G-01 must be rejected.
    const s = await seedEvent(4);
    await startEvent(await adminAgent());
    const a = await participantAgent(s.participantIds[0], s.emails[0]);
    const b = await participantAgent(s.participantIds[1], s.emails[1]);
    const c = await participantAgent(s.participantIds[2], s.emails[2]);
    await a.post("/api/participant/selection").send({ giftId: s.giftIds[1] }).expect(200);
    await b.post("/api/participant/selection").send({ giftId: s.giftIds[2] }).expect(200);

    const res = await c.post("/api/participant/selection").send({ giftId: s.giftIds[0] });
    expect(res.status).toBe(409);
    expect(res.body.error).toMatch(/another box/i);

    // the safe choice is still accepted
    await c.post("/api/participant/selection").send({ giftId: s.giftIds[3] }).expect(200);
  });
});

describe("event lifecycle", () => {
  it("blocks selection while paused and after close; auto-completes", async () => {
    const s = await seedEvent(2);
    const admin = await adminAgent();
    await startEvent(admin);

    await admin.post("/api/admin/event/pause").expect(200);
    const a = await participantAgent(s.participantIds[0], s.emails[0]);
    const paused = await a.post("/api/participant/selection").send({ giftId: s.giftIds[1] });
    expect(paused.status).toBe(409);

    await admin.post("/api/admin/event/resume").expect(200);
    await a.post("/api/participant/selection").send({ giftId: s.giftIds[1] }).expect(200);

    // last participant's pick completes the event
    const b = await participantAgent(s.participantIds[1], s.emails[1]);
    await b.post("/api/participant/selection").send({ giftId: s.giftIds[0] }).expect(200);
    const dash = await admin.get("/api/admin/dashboard");
    expect(dash.body.event.status).toBe("COMPLETED");

    await admin.post("/api/admin/event/close").expect(200);
    const pub = await request(app).get("/api/event/public");
    expect(pub.body.status).toBe("CLOSED");
  });

  it("blocks start when the event fails validation", async () => {
    await seedEvent(1); // only one participant
    const admin = await adminAgent();
    const report = await admin.post("/api/admin/event/validate").expect(200);
    expect(report.body.ok).toBe(false);
    await admin.post("/api/admin/event/start").expect(409);
  });

  it("keeps an existing result after refresh/re-auth", async () => {
    const s = await seedEvent(3);
    await startEvent(await adminAgent());
    const a = await participantAgent(s.participantIds[0], s.emails[0]);
    const pick = await a.post("/api/participant/selection").send({ giftId: s.giftIds[1] });
    const giftNumber = pick.body.selection.giftNumber;

    // fresh session for same participant
    const a2 = await participantAgent(s.participantIds[0], s.emails[0]);
    const me = await a2.get("/api/participant/me").expect(200);
    expect(me.body.selection.giftNumber).toBe(giftNumber);
  });
});

describe("data exposure", () => {
  it("denies admin endpoints to participant sessions", async () => {
    const s = await seedEvent(3);
    await startEvent(await adminAgent());
    const agent = await participantAgent(s.participantIds[0], s.emails[0]);
    await agent.get("/api/admin/results").expect(401);
    await agent.get("/api/admin/gifts").expect(401);
    await agent.get("/api/admin/dashboard").expect(401);
  });

  it("returns only opaque ids from availability — no owners or numbers", async () => {
    const s = await seedEvent(3);
    await startEvent(await adminAgent());
    const agent = await participantAgent(s.participantIds[0], s.emails[0]);
    const res = await agent.get("/api/gifts/availability").expect(200);
    expect(res.body.totalGifts).toBe(3);
    expect(JSON.stringify(res.body)).not.toMatch(/Person/);
    expect(JSON.stringify(res.body)).not.toMatch(/G-0/);
  });
});

describe("admin import & export", () => {
  it("flags duplicate gift numbers in the preview", async () => {
    const admin = await adminAgent();
    await seedEvent(2, "DRAFT");
    const csv = [
      "name,department,verification_method,email,mobile,gift_number",
      "New Person,Testing,EMAIL,new@example.edu,,G-01", // G-01 already exists
      "Another,Testing,EMAIL,another@example.edu,,G-01"  // dup within file
    ].join("\n");
    const res = await admin.post("/api/admin/import/preview").send({ csv }).expect(200);
    expect(res.body.errorCount).toBe(2);
    expect(res.body.rows[0].errors.join(" ")).toMatch(/already registered/i);
    expect(res.body.rows[1].errors.join(" ")).toMatch(/duplicate/i);
  });

  it("imports a clean file end-to-end", async () => {
    const admin = await adminAgent();
    await prisma.event.create({ data: { name: "Import Event", status: "DRAFT" } });
    const csv = [
      "name,department,verification_method,email,mobile,gift_number",
      "Arun Kumar,Computer Science,EMAIL,arun@example.edu,,G-01",
      "Priya S,Electronics,MOBILE,,919876543210,G-02",
      "Rahul M,Mechanical,EMAIL,rahul@example.edu,,G-03"
    ].join("\n");
    const preview = await admin.post("/api/admin/import/preview").send({ csv }).expect(200);
    expect(preview.body.errorCount).toBe(0);
    const res = await admin.post("/api/admin/import/confirm").send({ csv }).expect(200);
    expect(res.body.imported).toBe(3);
    expect(await prisma.participant.count()).toBe(3);
    expect(await prisma.gift.count()).toBe(3);
    expect(await prisma.department.count()).toBe(3);
  });

  it("exports the full mapping as CSV", async () => {
    const s = await seedEvent(2);
    const admin = await adminAgent();
    await startEvent(admin);
    const a = await participantAgent(s.participantIds[0], s.emails[0]);
    await a.post("/api/participant/selection").send({ giftId: s.giftIds[1] }).expect(200);

    const res = await admin.get("/api/admin/results/export").expect(200);
    expect(res.text).toContain("participant,department,gift_brought,gift_selected,selected_at");
    expect(res.text).toContain("Person 1,Testing,G-01,G-02");
  });
});
