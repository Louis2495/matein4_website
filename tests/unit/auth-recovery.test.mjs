import test from "node:test";
import assert from "node:assert/strict";
import {
  configureAuthRecovery,
  recoveryTemplate,
  confirmationTemplate,
} from "../../scripts/configure-auth-recovery.mjs";
test("recovery deployment configures only the email template, with token-hash verification and no SMTP changes", async () => {
  let call;
  await configureAuthRecovery(
    {
      SUPABASE_PROJECT_REF: "abcdefghijklmnopqrst",
      SUPABASE_ACCESS_TOKEN: "test-deployment-secret",
    },
    async (url, options) => {
      if (options.method === "GET")
        return new Response(call?.options.body ?? "{}");
      call = { url, options };
      return new Response("{}");
    },
  );
  assert.match(call.url, /\/projects\/abcdefghijklmnopqrst\/config\/auth$/);
  assert.equal(call.options.method, "PATCH");
  const fields = JSON.parse(call.options.body);
  assert.deepEqual(Object.keys(fields).sort(), [
    "mailer_subjects_confirmation",
    "mailer_subjects_recovery",
    "mailer_templates_confirmation_content",
    "mailer_templates_recovery_content",
  ]);
  assert.ok(
    confirmationTemplate.includes(
      "https://matein4.com/?confirm=1#verify/{{ .TokenHash }}",
    ),
  );
  assert.match(confirmationTemplate, />Verify email<\/a>/);
  assert.doesNotMatch(call.options.body, /NovaChess/i);
  for (const template of [confirmationTemplate, recoveryTemplate]) {
    assert.equal(template.match(/<a href=/g).length, 1);
    assert.match(template, /Matein4/);
  }
  assert.match(recoveryTemplate, /\{\{ \.TokenHash \}\}/);
  assert.match(recoveryTemplate, /type=recovery/);
  assert.ok(!recoveryTemplate.includes("test-deployment-secret"));
  await assert.rejects(
    () =>
      configureAuthRecovery(
        {
          SUPABASE_PROJECT_REF: "abcdefghijklmnopqrst",
          SUPABASE_ACCESS_TOKEN: "x",
        },
        async () => new Response("{}", { status: 403 }),
      ),
    /HTTP 403/,
  );
});

test("email settings preflight only reads configuration", async () => {
  const methods = [];
  await configureAuthRecovery(
    {
      SUPABASE_PROJECT_REF: "abcdefghijklmnopqrst",
      SUPABASE_ACCESS_TOKEN: "test",
      CHECK_ONLY: "true",
    },
    async (_, options) => {
      methods.push(options.method);
      return new Response("{}");
    },
  );
  assert.deepEqual(methods, ["GET"]);
});

test("sign-in redirect deployment only changes the verified production homepage", async () => {
  let site_url = "http://localhost:3000";
  const target = "https://matein4.com/";
  await configureAuthRecovery(
    {
      SUPABASE_PROJECT_REF: "abcdefghijklmnopqrst",
      SUPABASE_ACCESS_TOKEN: "test",
    },
    async (url, options) => {
      if (url === target) {
        assert.equal(options.headers, undefined);
        return {
          ok: true,
          url: target,
          text: async () =>
            '<link rel="canonical" href="https://matein4.com/" />',
        };
      }
      if (options.method === "PATCH") {
        assert.deepEqual(JSON.parse(options.body), { site_url: target });
        site_url = target;
      }
      return new Response(JSON.stringify({ site_url }));
    },
    true,
  );
  assert.equal(site_url, target);
});

test("instant signup changes only auto-confirmation and verifies it", async () => {
  const config = { external_email_enabled: true, mailer_autoconfirm: false };
  const methods = [];
  await configureAuthRecovery(
    { SUPABASE_PROJECT_REF: "abcdefghijklmnopqrst", SUPABASE_ACCESS_TOKEN: "test" },
    async (_, options) => {
      methods.push(options.method);
      if (options.method === "PATCH") {
        const patch = JSON.parse(options.body);
        assert.deepEqual(patch, { mailer_autoconfirm: true });
        Object.assign(config, patch);
      }
      return Response.json(config);
    },
    false, true,
  );
  assert.deepEqual(methods, ["GET", "PATCH", "GET"]);
});
