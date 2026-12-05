# Contributing

Thanks for helping. The project is intentionally small and has no runtime
dependencies, so please keep it that way.

1. Fork, create a branch.
2. `npm test` must pass (Node 20.12 or newer). Add a test for new behavior.
3. If you add or remove a Worker tool, run `node worker/scripts/gen-tools.js`
   and commit the updated `worker/src/tools/index.js` (CI checks this).
4. Open a pull request and describe what changed and why.

Example tools are welcome in `termux/tools/` or `worker/src/tools/`, but keep
them safe by default (read-only or narrowly scoped) and document any permission
they need.
