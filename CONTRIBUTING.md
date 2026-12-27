# Working on Inkhorn

Faults and ideas are welcome as [issues](../../issues). For anything bigger than a small fix, please open one before writing the code.

## Setting up

You need Node.js 24, or a late 22 (22.22.2 or after).

```
npm install
npm run dev
```

`INKHORN_LIBRARY=/some/empty/folder npm run dev` keeps your experiments away from your own worlds.

## Before sending a change

```
npm run typecheck
npm test
npm run build && npm run e2e
```

`npm run e2e` drives the real program. On a Linux machine with no screen it needs `xvfb`. `npm run e2e -- write` runs one part.

## Where things are

| | |
|---|---|
| `electron/` | the main process: windows, dialogs, and everything that touches the disk (`library.ts`) |
| `src/model/` | the shape of a world (`types.ts`) and the workings that need no screen |
| `src/store/` | the open world, undo, saving, navigation |
| `src/io/` | document formats, in and out |
| `src/map/` | drawing maps |
| `src/views/` | the pages |
| `src/ui/` | the parts pages are built from |
| `tests/`, `e2e/` | tests of the workings, and of the finished program |

A few rules keep it sound:

- Change the world only through `edit()` in `src/store/world.ts`, so that it can be undone and saved.
- When something is removed, call `forget()` in the same edit, so that nothing is left pointing at it.
- A new part of a world goes in `types.ts`, `defaults.ts` and `heal()`. Worlds made by older versions must still open.
- Nothing may go online. The pages are not allowed to, and the main process should not.
- Say things on screen in plain words.

## Licence

Inkhorn is under the [MIT licence](LICENSE), and anything you send in is taken to be offered under it too.
