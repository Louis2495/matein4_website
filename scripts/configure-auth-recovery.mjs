import { pathToFileURL } from "node:url";
function emailCard(title, instruction, label, url, footer) {
  return `<!doctype html>
<html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;background:#f7f4ef;color:#241d19;font-family:Arial,sans-serif">
  <div style="display:none;max-height:0;overflow:hidden">${instruction}</div>
  <div style="padding:28px 14px">
    <table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="max-width:440px;margin:auto;background:#ffffff;border:1px solid #e7dfd6;border-radius:16px">
      <tr><td style="padding:28px">
        <div style="font-weight:bold;font-size:18px;color:#81462d;margin-bottom:24px">Matein4</div>
        <h1 style="font-size:25px;line-height:1.2;margin:0 0 10px">${title}</h1>
        <p style="font-size:16px;line-height:1.5;margin:0 0 22px">${instruction}</p>
        <table role="presentation" cellpadding="0" cellspacing="0"><tr>
          <td bgcolor="#81462d" style="border-radius:10px;text-align:center">
            <a href="${url}" style="display:block;padding:15px 24px;color:#ffffff;font-weight:bold;text-decoration:none;font-size:16px">${label}</a>
          </td>
        </tr></table>
        <p style="color:#655d57;font-size:13px;line-height:1.5;margin:24px 0 0">${footer}</p>
      </td></tr>
    </table>
  </div>
</body></html>`;
}
export const confirmationTemplate = emailCard(
  "You’re almost in",
  "Verify your email to start playing.",
  "Verify email",
  "https://matein4.com/?confirm=1#verify/{{ .TokenHash }}",
  "If you didn’t create this account, ignore this email.",
);
export const recoveryTemplate = emailCard(
  "Reset your password",
  "Choose a new password for your Matein4 account.",
  "Reset password",
  "https://matein4.com/?token_hash={{ .TokenHash }}&amp;type=recovery",
  "If you didn’t request a reset, ignore this email.",
);
export async function configureAuthRecovery(
  env = process.env,
  request = fetch,
  siteOnly = false,
  instantSignup = false,
) {
  const ref = env.SUPABASE_PROJECT_REF,
    token = env.SUPABASE_ACCESS_TOKEN;
  if (!/^[a-z0-9]{20}$/.test(ref || "") || !token)
    throw Error("Set the project reference and deployment access token.");
  const url = `https://api.supabase.com/v1/projects/${ref}/config/auth`;
  const headers = {
    Authorization: `Bearer ${token}`,
    "Content-Type": "application/json",
  };
  const templates = {
    mailer_subjects_recovery: "Reset your Matein4 password",
    mailer_templates_recovery_content: recoveryTemplate,
    mailer_subjects_confirmation: "Verify your Matein4 email",
    mailer_templates_confirmation_content: confirmationTemplate,
  };
  async function readConfig() {
    const current = await request(url, {
      method: "GET",
      headers,
      signal: AbortSignal.timeout(30000),
    });
    if (!current.ok)
      throw Error(`Email template readback failed (HTTP ${current.status}).`);
    return current.json();
  }
  // Use the managed site URL only when it points at the production homepage.
  const before = await readConfig();
  if (instantSignup && !siteOnly && env.CHECK_ONLY !== "true") {
    if (before.external_email_enabled !== true || before.disable_signup === true)
      throw Error("Instant signup requires email signup to be enabled.");
    if (before.mailer_autoconfirm !== true) {
      const response = await request(url, {
        method: "PATCH",
        headers,
        body: JSON.stringify({ mailer_autoconfirm: true }),
        signal: AbortSignal.timeout(30000),
      });
      if (!response.ok)
        throw Error(`Instant signup update failed (HTTP ${response.status}).`);
    }
    if ((await readConfig()).mailer_autoconfirm !== true)
      throw Error("Instant signup setting was not saved.");
    console.log("::notice::Verified immediate email signup is enabled.");
    return;
  }
  if (siteOnly) {
    const site = "https://matein4.com/";
    const website = await request(site, { signal: AbortSignal.timeout(15000) });
    if (
      !website.ok ||
      website.url !== site ||
      !(await website.text()).includes(
        'rel="canonical" href="https://matein4.com/"',
      )
    )
      throw Error("Matein4 homepage verification failed.");
    if (before.site_url !== site) {
      const patch = await request(url, {
        method: "PATCH",
        headers,
        body: JSON.stringify({ site_url: site }),
        signal: AbortSignal.timeout(30000),
      });
      if (!patch.ok)
        throw Error(`Matein4 return URL update failed (HTTP ${patch.status}).`);
    }
    if ((await readConfig()).site_url?.replace(/\/$/, "") !== site.slice(0, -1))
      throw Error("Matein4 return URL was not saved.");
    console.log(
      "::notice::Verified Matein4 homepage and default authentication return URL.",
    );
    return;
  }
  if (/^https:\/\/(www\.)?matein4\.com\/?$/.test(before.site_url)) {
    for (const field of [
      "mailer_templates_confirmation_content",
      "mailer_templates_recovery_content",
    ]) {
      templates[field] = templates[field].replace(
        "https://matein4.com/",
        "{{ .SiteURL }}",
      );
    }
  }
  const matches = (config, field) =>
    config[field]?.replaceAll("\r\n", "\n").trim() === templates[field].trim();
  if (env.CHECK_ONLY === "true") {
    const configured = Object.keys(templates).every((field) =>
      matches(before, field),
    );
    const state = (value) =>
      value === true ? "yes" : value === false ? "no" : "unknown";
    const hosted = /^https:\/\/(www\.)?matein4\.com\/?$/.test(before.site_url);
    console.log(
      `::notice::Email enabled = ${state(before.external_email_enabled)}, automatic confirmation = ${state(before.mailer_autoconfirm)}, custom SMTP host = ${state(before.smtp_host === undefined ? undefined : !!before.smtp_host)}, send email hook = ${state(before.hook_send_email_enabled)}, Google = ${state(before.external_google_enabled)}, GitHub = ${state(before.external_github_enabled)}, Matein4 site URL = ${state(hosted)}, templates current = ${state(configured)}, legacy brand = ${state(/novachess/i.test(before.mailer_templates_confirmation_content ?? ""))}.`,
    );
    return;
  }
  if (Object.keys(templates).some((field) => !matches(before, field))) {
    const response = await request(url, {
      method: "PATCH",
      headers,
      body: JSON.stringify(templates),
      signal: AbortSignal.timeout(30000),
    });
    if (!response.ok) {
      const body = await response.text();
      const hints = [
        "smtp",
        "template",
        "forbidden",
        "permission",
        "domain",
        "link",
        "custom",
        "rate limit",
        "plan",
        ...Object.keys(templates),
      ].filter((term) => body.toLowerCase().includes(term));
      throw Error(
        `Account email configuration failed (HTTP ${response.status}). ${hints.join(", ")}`,
      );
    }
  }
  // Verify only template fields. Never print the project configuration.
  const saved = await readConfig();
  if (env.GITHUB_ACTIONS) {
    if (saved.mailer_autoconfirm === true)
      console.log(
        "::notice::Automatic confirmation is enabled. Signup skips the email.",
      );
    if (saved.external_email_enabled === false)
      console.log("::notice::The email provider is disabled.");
    if (saved.smtp_host === null || saved.smtp_host === "")
      console.log(
        "::notice::No custom SMTP host is configured. Public delivery may be restricted.",
      );
  }
  for (const [field, value] of Object.entries(templates)) {
    if (!matches(saved, field))
      throw Error(
        `Unexpected ${field} after update (expected ${value.length} characters, read ${saved[field]?.length ?? "none"}).`,
      );
  }
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  try {
    const siteOnly = process.argv.includes("--site-url");
    const instantSignup = process.argv.includes("--instant-signup");
    await configureAuthRecovery(process.env, fetch, siteOnly, instantSignup);
    if (!siteOnly && !instantSignup && process.env.CHECK_ONLY !== "true")
      console.log("Account email templates verified.");
  } catch (e) {
    const reason =
      /^(Instant signup|Matein4 return URL|Matein4 homepage verification|Account email configuration failed|Email template readback failed|Unexpected mailer_|Set the project reference)/.test(
        e.message,
      )
        ? e.message
        : "Could not reach or read Supabase Auth configuration.";
    console.error("::error::" + reason);
    process.exitCode = 1;
  }
}
