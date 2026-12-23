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
      if (options.method === "GET") return new Response(call?.options.body ?? "{}");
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
  await configureAuthRecovery({
    SUPABASE_PROJECT_REF:"abcdefghijklmnopqrst", SUPABASE_ACCESS_TOKEN:"test", CHECK_ONLY:"true",
  }, async (_, options) => {
    methods.push(options.method);
    return new Response("{}");
  });
  assert.deepEqual(methods, ["GET"]);
});
