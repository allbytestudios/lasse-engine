# Running other people's code safely

Anyone can write code in the studio, in a notebook or in a game, and someone else may open it. This page says what keeps a visitor and the site safe, what was tried, and what is still open. Checked on 2027-01-01 with Edge on Windows. **Not tried in Safari, Firefox or on phones.**

## 1. The layers

| | What | What it is for |
|---|---|---|
| 1 | **A closed frame** (`sandbox="allow-scripts"`, never `allow-same-origin`) | The code counts as a foreign site. It can't read the page, its cookies, what is saved, or use a login |
| 2 | **The frame's own policy** (`studio/src/sandbox/closed-page.ts`) | Nothing goes out and nothing comes in, whatever the site around it allows. No code is made from text |
| 3 | **WebRTC is taken away** (`sandbox/lock.ts`) | It is the one connection that no policy covers in today's browsers. Only our own script can be written into a page in there, so a fresh frame doesn't bring it back |
| 4 | **Messages are checked** (`player/src/messages.ts`, `sandbox/messages.ts`) | What comes out of the frame could be anything. Texts are shown as text, never as HTML |
| 5 | **Endless code is stopped** (`debug/guard.ts`, `player/src/player.ts`) | Loops and function calls after 2 seconds. What can't be stopped from the inside is closed by the page after about 6 seconds without an answer, or after 3,000 messages in a second. Programs and tests run in workers that end after 3 seconds |
| 6 | **A look at the code before it runs** (`studio/src/allowed.ts`) | A clear message at the right line: "`fetch` isn't available here." |

**Layer 6 isn't protection.** Code can hide what it does, for example by putting a name together from two texts. It is there for the message, and the other layers have to hold without it. The browser check `keepsCodeInside` therefore leaves it out.

## 2. What a site has to do

- Send a content security policy. Besides `blob:` and `'wasm-unsafe-eval'` for scripts, it needs **`frame-src 'self'`** (or `default-src 'self'`). Without it, a frame can go to another address by itself, take a text along in the address, and show that page in place of the game. Only the site can stop that.
- Put nothing in a project that its visitors may not see. Code in a game can read the whole game.

## 3. The check before running

`compile(source, extra, rules)` has it built in, so every way of running code goes through it.

- At most 10,000 characters in a file. `rules.longest` allows more.
- No names of the browser, such as `document`, `window`, `fetch` or `setTimeout`. `rules.names` allows some. JavaScript's own names are fine, except `eval`, `Function` and `globalThis`.
- Imports only from the project's files and `@lasse-engine/*`.
- No `constructor` or `__proto__` of a value. A class can have its constructor.
- Comments, texts, types, and properties with such a name don't count.
- Some names are also ordinary words, such as `name` and `status`. They are only refused when the programs above are known (`rules.above`), because one of those may have made them.

## 4. Open

- **Scenes on a page can share a process.** One that never ends can hold up others, which are closed then too. Run starts them again. For a minute after that, a scene that doesn't begin at once gets a fresh frame, because it may have joined the process of the stuck one.
- **A scene that is stuck in a single slow call goes on computing out of sight** after it was closed, such as a search pattern that never finishes, and takes one processor core. A page can't end it. The guard stops loops and function calls from the inside, so this is rare. Running games in a worker, which a page can end, would solve it. That is a large change, because the drawing would have to move there too.
- **Memory** has no limit of our own. A browser ends a page that uses far too much.
- **Safari, Firefox and phones** have to be tried. If one of them runs the frame in the same process as the page, endless code that the guard can't see would freeze the page.
- **The relay for MCP** only listens on this computer and refuses other websites, but it asks for no password. `AI.md` plans a code that is typed in once. It is for development, and no published site connects to it.

## 5. If people can share games

Today, code runs only for the person who wrote it, or comes with the site. Opening a stranger's game is a different matter:

1. **Play shared games on a domain of their own**, one that has no logins and isn't a part of the site's own domain. If a browser has a hole, there is nothing there to take.
2. **Say who made it, and that it isn't from us.** A closed frame can still draw a picture that looks like a login. The address and a line around the game have to make that clear.
3. **A way to report and remove a game**, and rules for what may be shared. No technique judges what a game shows.
4. **Limits on the server:** sizes, how often someone can publish, and checking files when they arrive, since the check in the browser can be left out.
