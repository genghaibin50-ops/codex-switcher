import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import fs from "node:fs";

import path from "node:path";
const [base, candidate] = process.argv.slice(2);
assert.ok(base && candidate, "Pass the two dist directories");
const instant = new Date("2026-12-24T10:00:00Z");
const browser = await chromium.launch({ channel: process.env.CHANNEL || "msedge", headless: true });
async function check(dist, locale, baseline = false) {
  const page = await browser.newPage({ locale, timezoneId: "UTC", viewport: { width: 1050, height: 840 } });
  await page.clock.setFixedTime(instant);
  page.setDefaultTimeout(5000);
  const errors = [];
  page.on("pageerror", error => errors.push(error.stack ?? error.message));
  const accounts = ["Demo", "Project A", "Project B"].map((name, i) => ({
    id: String(i + 1), name, email: "demo" + i + "@example.com", auth_mode: "chat_g_p_t",
    plan_type: i === 0 ? "Free" : "Plus", is_active: i === 0, created_at: instant.toISOString()
  }));
  const calls = [];
  await page.route("**/*", route => {
    const url = new URL(route.request().url());
    if (url.origin !== "http://localhost") return route.abort();
    if (url.pathname.startsWith("/api/invoke/")) {
      const command = url.pathname.split("/").pop();
      const id = route.request().postDataJSON()?.accountId;
      calls.push(command);
      const responses = {
        list_accounts: accounts, get_only_app_tab: null, get_masked_account_ids: [],
        get_account_reset_credits: null, refresh_account_metadata: accounts[0],
        check_codex_processes: { count: 1, can_switch: false, pids: [123], background_count: 0 },
        get_account_usage_stats: {
          account_id: id, available: true, summary: { lifetime_tokens: 244000000, current_streak_days: 2, peak_daily_tokens: 77000000 },
          daily: [{date:"2026-12-24", tokens:50000}], activity: {}, top_invocations: []
        },
        get_usage: { account_id: id, credits_balance: id === "1" ? null : "0", primary_used_percent: 47, primary_window_minutes: id === "1" ? 1440 : 300,
          primary_resets_at: instant.getTime() / 1000 + 5400, secondary_used_percent: id === "1" ? null : 58,
          secondary_window_minutes: id === "1" ? null : 10080, secondary_resets_at: id === "1" ? null : instant.getTime() / 1000 + 555500 }
      };
      return route.fulfill({ json: Object.hasOwn(responses, command) ? responses[command] : [] });
    }
    const file = path.join(dist, url.pathname === "/" ? "index.html" : url.pathname);
    return fs.existsSync(file) ? route.fulfill({ path: file }) : route.abort();
  });
  await page.goto("http://localhost/");
  await page.getByText("demo0@example.com", { exact: true }).first().waitFor();
  await page.getByText(/1h 30m/).first().waitFor();
  const text = () => page.locator("body").innerText();
  const capture = async (name) => {
    await page.mouse.move(0, 0);
    await page.evaluate(() => document.fonts.ready);
    if (locale === "en-US") await page.screenshot({ path: name + ".png", animations: "disabled", fullPage: name !== "settings" });
  };
  const snapshot = async () => {
    const body = await text();
    const values = body.match(/\d+h \d+m \([^)]*\)|\d+d \d+h \([^)]*\)|\d+%|\d+\.\d+M|demo\d@example.com/g);
    assert.equal(values.length, 15, body);
    return values;
  };
  await page.getByText("244.0M", { exact: true }).first().waitFor();
  const initial = await snapshot();
  if (baseline) {
    await capture("before");
    const result = { initial, body: await text() };
    await page.close();
    return result;
  }
  await capture("english");
  const openSettings = async () => {
    await page.getByTitle("Menu", { exact: true }).click();
    await page.getByRole("button", { name: "Settings", exact: true }).click();
  };
  const body = await text();
  await openSettings();
  const picker = page.locator("#ui-language");
  await picker.waitFor();
  calls.length = 0;
  for (const value of ["zh-CN", "en", "system", "en", "zh-CN"]) {
    await picker.selectOption(value);
    const language = value === "zh-CN" ? "zh-CN" : "en";
    await page.getByRole("heading", { name: language === "en" ? "Settings" : "设置", exact: true }).waitFor();
    assert.equal(await page.locator("html").getAttribute("lang"), language);
    assert.deepEqual(await snapshot(), initial);
  }
  await capture("settings");
  await page.getByRole("button", { name: "完成", exact: true }).click();
  await capture("simplified");
  assert.deepEqual(calls, []);
  console.log(locale, "5 changes, 0 backend calls", initial);
  await page.reload();
  await page.getByTitle("菜单", { exact: true }).click();
  await page.getByRole("button", { name: "设置", exact: true }).click();
  assert.equal(await picker.inputValue(), "zh-CN");
  assert.deepEqual(errors, []);
  await page.close();
  return { initial, body };
}

try {
  for (const locale of ["en-US", "de-DE"]) {
    const original = await check(base, locale, true);
    const updated = await check(candidate, locale);
    assert.deepEqual(updated.initial, original.initial);
    assert.equal(updated.body, original.body);
    console.log(locale, "English dashboard text matches baseline");
  }
} catch (error) {
  console.error(error);
  throw error;
} finally {
  await browser.close();
}
