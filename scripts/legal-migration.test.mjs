import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { projectRoot } from "./with-app-env.mjs";
import { join } from "node:path";

test("an open deletion request survives account removal and blocks a second open one", async () => {
  const root = projectRoot();
  const read = (name) => readFileSync(join(root, "migrations", name), "utf8");
  const pg = new PGlite();
  await pg.waitReady;
  await pg.exec(read("0001_auth.sql"));
  await pg.exec(read("0002_phone_touch.sql"));
  await pg.exec(read("0008_legal.sql"));
  await pg.exec(`
    insert into "user" (id, name, email, "emailVerified", "createdAt", "updatedAt")
    values ('u1', 'عميل', 'user@example.com', true, now(), now());
    insert into profiles (user_id, name, phone, address, area, role, terms_accepted_at, terms_version)
    values ('u1', 'عميل', '01000000000', 'عنوان طويل', 'أسيوط', 'client', now(), '2026-11');
  `);
  await pg.exec(`insert into deletion_requests (user_id, email) values ('u1', 'user@example.com')`);
  await assert.rejects(
    pg.exec(`insert into deletion_requests (user_id, email) values ('u1', 'user@example.com')`),
    /duplicate key|unique/i,
  );
  await pg.exec(`delete from "user" where id = 'u1'`);
  const left = await pg.query(`select user_id, email, status from deletion_requests`);
  assert.equal(left.rows.length, 1);
  assert.equal(left.rows[0].user_id, null);
  assert.equal(left.rows[0].email, "user@example.com");
  assert.equal(left.rows[0].status, "open");
  const people = await pg.query(`select count(*)::int as n from profiles`);
  assert.equal(people.rows[0].n, 1);
});
