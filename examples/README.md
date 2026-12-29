# Component showcase

Overview page with a live preview card per component (the default page), plus an
interactive demo of every component, one per URL hash (e.g. `#filter-table`).

```sh
bun install
bun run examples
```

Then open `http://localhost:5175`.

Switch the sidebar control to **Mobile** (or add `?mobile` to the URL) to show the
examples in a phone-sized frame with touch styles applied.

`bun run examples:build` writes a static build to `examples/dist`. Pushes to
`main` deploy it to <https://serkonda7.github.io/solid-components/>
(`.github/workflows/pages.yml`).
