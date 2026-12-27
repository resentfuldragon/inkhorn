import { begin, check, disk, quit, run, start, vals } from './helpers.mjs';
await run(async () => {
  let { app, p, turn, wait, shot, saved } = await start(); await begin(p);
  const add = async (section, button, name) => { await turn(section); await p.getByRole('button', { name: button }).first().click(); await p.getByRole('dialog').getByRole('textbox').fill(name); await p.getByRole('dialog').getByRole('button', { name: 'Add' }).click(); await wait(300); };
  await add('Places', 'New place', 'The Black Mill'); await add('Characters', 'New character', 'Ann Reed'); await add('Characters', 'New character', 'Tom Vale');
  const ed = p.locator('.ProseMirror').first();
  await ed.click(); await p.keyboard.type('Tom was born beside @black'); await wait(350); await shot('mention'); await p.keyboard.press('Enter'); await p.keyboard.type(', and Ann knew it. '); await wait(200);
  check('a name typed after @ becomes a link', (await ed.locator('.ment').textContent()) === 'the Black Mill', await ed.innerHTML());
  await p.keyboard.type('**bold** and it--was "quoted"...'); await wait(200); const h = await ed.innerHTML();
  check('marks and quotes are set as one types', /<strong>bold<\/strong>/.test(h) && /“quoted”/.test(h) && /—|–/.test(h) && /…/.test(h), h);
  await p.keyboard.press('Control+z'); await wait(100); check('undo works in the text', (await ed.innerHTML()) !== h); await p.keyboard.press('Control+Shift+z'); await wait(100);
  await p.locator('.rels h4 button').click(); await p.getByLabel('Relationship').fill('friend'); await p.getByRole('button', { name: 'whom?' }).click(); await wait(200); await p.keyboard.type('Ann'); await wait(200); await p.keyboard.press('Enter'); await wait(200); await p.getByRole('dialog').getByRole('button', { name: 'Save' }).click(); await wait(300);
  check('a relationship is set down', /friend/i.test(await p.locator('.rels').textContent())); await shot('entry');
  await p.locator('.rels').getByText('Ann Reed').click(); await wait(300); check('and shows from the other side', /Tom Vale/.test(await p.locator('.rels').textContent()));
  await p.getByLabel('Name', { exact: true }).fill('Anna Reed'); await p.keyboard.press('Tab'); await wait(300);
  await turn('Places'); await p.getByText('The Black Mill').first().click(); await wait(300); await p.getByLabel('Name', { exact: true }).fill('The White Mill'); await p.keyboard.press('Tab'); await wait(300);
  const ch = p.getByRole('button', { name: /Change to/ }); check('a new name is offered to the rest of the world', await ch.count() === 1); await ch.click(); await wait(300); await turn('Characters'); await p.getByText('Tom Vale').first().click(); await wait(300);
  check('and changes the links with it', /White Mill/i.test(await p.locator('.ProseMirror .ment').first().textContent()), await p.locator('.ProseMirror').first().innerHTML());
  await p.getByRole('button', { name: 'more', exact: true }).click(); await p.getByText('Remove this character').click(); await wait(300); await turn('Characters'); check('an entry can be removed', !/Tom Vale/.test(await p.locator('.scroll').last().textContent())); await p.keyboard.press('Control+z'); await wait(300); check('and brought back', /Tom Vale/.test(await p.locator('.scroll').last().textContent()));
  await p.keyboard.press('Control+k'); await wait(200); await p.keyboard.type('tom v'); await wait(300); await shot('find'); await p.keyboard.press('Enter'); await wait(300); check('found from the keyboard', (await p.getByLabel('Name', { exact: true }).inputValue()) === 'Tom Vale');
  await saved(); await quit(app); const d = disk('test-world'); check('everything is on disk', vals(d.entries).length === 3 && vals(d.relations).length === 1, vals(d.entries).map((e) => e.name));
  ({ app, p, turn, wait, shot, saved } = await start()); await p.getByTitle('Test World').first().click(); await wait(200); if (await p.getByRole('button', { name: 'Open the book' }).count()) await p.getByRole('button', { name: 'Open the book' }).click(); await p.waitForSelector('.toc'); await turn('Characters'); await p.getByText('Tom Vale').first().click(); await wait(300);
  check('and there when it is opened again', /Tom was born beside/.test(await p.locator('.ProseMirror').first().textContent()) && (await p.locator('.ProseMirror .ment').count()) === 1);
  // the last words before closing the window must not be lost
  await p.locator('.ProseMirror').first().click(); await p.keyboard.press('Control+End'); await p.keyboard.type(' LASTWORDS'); await app.evaluate(({ BrowserWindow }) => { setTimeout(() => BrowserWindow.getAllWindows()[0].close(), 0); }); await app.waitForEvent('close', { timeout: 8000 }).catch(() => {});
  check('words typed just before closing are kept', vals(disk('test-world').entries).some((e) => e.body.includes('LASTWORDS')));
});
