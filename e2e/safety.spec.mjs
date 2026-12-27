// The ways a writer could lose words without noticing.
import { begin, check, run, start } from './helpers.mjs';
await run(async () => {
  const { p, turn, wait } = await start(); await begin(p); const ed = p.locator('.ProseMirror').first();
  const add = async (name) => { await turn('Characters'); await p.getByRole('button', { name: 'New character' }).first().click(); await p.getByRole('dialog').getByRole('textbox').fill(name); await p.getByRole('dialog').getByRole('button', { name: 'Add' }).click(); await wait(300); };
  await add('Ann Reed'); await ed.click(); await p.keyboard.type('ALPHA text.'); await add('Bob Stow'); await ed.click(); await p.keyboard.type('BETA text.'); await wait(600);
  await p.locator('.turn button').first().click(); await wait(400); check('on the first page again', /ALPHA/.test(await ed.textContent())); await ed.click(); for (let i = 0; i < 6; i++) await p.keyboard.press('Control+z'); await wait(300);
  check('undo never brings another page’s words into this one', !/BETA/.test(await ed.textContent()), await ed.textContent()); for (let i = 0; i < 6; i++) await p.keyboard.press('Control+Shift+z'); await wait(200);
  // rename, go on writing, then undo the rename
  await turn('Characters'); await p.getByText('Bob Stow').first().click(); await wait(300); await ed.click(); await p.keyboard.press('Control+End'); await p.keyboard.type(' Ann Reed laughed.'); await wait(200); await turn('Characters'); await p.getByText('Ann Reed').first().click(); await wait(300);
  await p.getByLabel('Name', { exact: true }).fill('Zoe Reed'); await p.keyboard.press('Tab'); await wait(300); await p.getByRole('button', { name: /Change to/ }).click(); await wait(300); await turn('Characters'); await p.getByText('Bob Stow').first().click(); await wait(300); check('the rename reached the page', /Zoe Reed laughed/.test(await ed.textContent()), await ed.textContent());
  await ed.click(); await p.keyboard.press('Control+End'); await p.keyboard.type(' LATER WORDS'); await wait(300); await turn('Characters'); await p.keyboard.press('Control+z'); await wait(400); await p.getByText('Bob Stow').first().click(); await wait(300);
  check('undoing an old change keeps what was written since', /LATER WORDS/.test(await ed.textContent()), await ed.textContent());
});
