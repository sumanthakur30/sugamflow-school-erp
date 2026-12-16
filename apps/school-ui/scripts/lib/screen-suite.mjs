// Standard mocked-API checks for a settings screen that adopted the shared chrome (S6).
import { join } from 'node:path';
import { CURSOR_SCRIPT, check, exitWithResult, launch, outDir, seedSession, sizes, startStaticServer, videoDir } from './settings-mock-kit.mjs';

/**
 * cfg: {
 *  slug, path, mock(page,state), newState(), ready(page), edit(page),
 *  read(page) -> string, original, edited,        // one field the edit touches, to prove Cancel and failed saves
 *  expectCount, oldSave(page), contextText,        // oldSave clicks the old screen's save button(s)
 *  failSave(state, on), failText,                  // optional failed-save proof
 *  extra(page, state, ctx),                        // optional extra checks on the recorded page
 *  nSaveRequests
 * }
 */
export async function runScreenSuite(cfg) {
  const beforeDist = process.env.SC_BEFORE_DIST || '';
  const after = await startStaticServer();
  const before = beforeDist ? await startStaticServer(beforeDist) : null;
  const browser = await launch();
  const slug = cfg.slug;

  async function newPage(viewport, state, record = false) {
    const opts = { viewport };
    if (record && videoDir) opts.recordVideo = { dir: videoDir, size: viewport };
    const context = await browser.newContext(opts);
    const page = await context.newPage();
    if (record) await page.addInitScript(CURSOR_SCRIPT);
    await seedSession(page);
    await cfg.mock(page, state);
    return page;
  }
  const shot = (page, name) => page.screenshot({ path: join(outDir, name) });
  async function open(page, base) {
    await page.goto(`${base}${cfg.path}`, { waitUntil: 'domcontentloaded' });
    await cfg.ready(page);
    await page.waitForTimeout(500);
  }

  for (const [name, vp] of sizes) {
    if (before) {
      const page = await newPage(vp, cfg.newState());
      await open(page, before.base);
      await shot(page, `s6-${slug}-before-${name}.png`);
      await page.context().close();
    }
    const page = await newPage(vp, cfg.newState());
    await open(page, after.base);
    await shot(page, `s6-${slug}-after-${name}.png`);
    await page.context().close();
  }

  if (before && cfg.oldSave) {
    const sb = cfg.newState();
    const pb = await newPage(sizes[0][1], sb);
    await open(pb, before.base);
    await cfg.edit(pb);
    await cfg.oldSave(pb);
    await pb.waitForTimeout(900);
    const sa = cfg.newState();
    const pa = await newPage(sizes[0][1], sa);
    await open(pa, after.base);
    await cfg.edit(pa);
    await pa.getByRole('button', { name: 'Save changes' }).click();
    await pa.waitForTimeout(1200);
    const n = cfg.nSaveRequests ?? 1;
    check(sb.puts.length === n && sa.puts.length === n, `${n} save request(s) from each screen`);
    check(JSON.stringify(sb.puts) === JSON.stringify(sa.puts), 'the saved bodies are identical on the old and new screen');
    await pb.context().close();
    await pa.context().close();
  }

  const state = cfg.newState();
  const page = await newPage(sizes[0][1], state, true);
  await open(page, after.base);
  const save = page.getByRole('button', { name: 'Save changes' });
  const bar = page.locator('sf-settings-save-bar');
  check((await page.getByRole('button', { name: /^Save/ }).count()) === 1, 'one Save button on the screen');
  check(await save.isDisabled(), 'Save is disabled until something changes');
  check((await page.locator('sf-settings-context-bar').innerText()).includes(cfg.contextText ?? 'Main Campus'), 'context bar is shown with the right scope');
  await cfg.edit(page);
  await page.waitForTimeout(300);
  const text = await bar.innerText();
  check(text.includes(`${cfg.expectCount} unsaved change`), `save bar counts ${cfg.expectCount} unsaved change(s)`);
  await shot(page, `s6-${slug}-unsaved-desktop.png`);
  await page.getByRole('button', { name: 'Cancel' }).click();
  await page.waitForTimeout(300);
  check((await cfg.read(page)) === cfg.original, 'Cancel restores the stored value');
  check(await save.isDisabled(), 'Save is disabled again after Cancel');

  await cfg.edit(page);
  await page.locator('a[href="/admin/dashboard"]').first().click();
  const dialog = page.getByRole('alertdialog');
  await dialog.waitFor({ timeout: 5000 });
  await shot(page, `s6-${slug}-leave-confirm-desktop.png`);
  await dialog.getByRole('button', { name: /stay|keep editing|cancel/i }).first().click();
  await page.waitForTimeout(300);
  check(page.url().includes(cfg.path) && (await cfg.read(page)) === cfg.edited, 'staying keeps the screen and the edits');

  if (cfg.failSave) {
    cfg.failSave(state, true);
    await save.click();
    await page.waitForTimeout(900);
    check((await bar.innerText()).includes(cfg.failText), 'server message shows in the save bar');
    check((await cfg.read(page)) === cfg.edited, 'typed value is kept after a failed save');
    await shot(page, `s6-${slug}-save-error-desktop.png`);
    cfg.failSave(state, false);
  }
  await save.click();
  await page.waitForTimeout(900);
  check(await save.isDisabled(), 'saved state disables Save');
  check(/saved/i.test(await bar.innerText()), 'save bar confirms the save');
  await shot(page, `s6-${slug}-saved-desktop.png`);
  if (cfg.extra) await cfg.extra(page, state, { after, shot, newPage, open });
  await page.waitForTimeout(500);
  await page.context().close();

  await browser.close();
  before?.server.close();
  after.server.close();
  exitWithResult();
}
