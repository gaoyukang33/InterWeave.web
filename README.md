# InterWeave.web

Project page for **InterWeave: Bring Human–Object Interactions into 3D Scenes via Hierarchical Motion and Contact Generation**.

- Live page: `https://<your-username>.github.io/InterWeave.web/`
- Static site, no build step. `index.html` and `static/` are served as-is.
- The G1 interactive demo loads on click and needs HTTP (GitHub Pages provides it); opening `index.html` from `file://` shows a local-server note instead.

## Local preview

```bash
python3 -m http.server 8000
# open http://127.0.0.1:8000/
```

## Deploy

Push this folder to a GitHub repository named `InterWeave.web`, then enable GitHub Pages:

Settings → Pages → Deploy from a branch → `main` / root.

`.nojekyll` is included so GitHub Pages serves the static assets without Jekyll processing.
