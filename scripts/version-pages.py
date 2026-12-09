"""Give each Pages build a coherent set of browser module/cache URLs."""
import json
import re
import shutil
import sys
from pathlib import Path

PRELOAD_START = "<!-- modulepreload:start"

def version_preloads(page: str, mapping: str, revision: str) -> str:
    """Generated modulepreload links (scripts/modulepreload.mjs) must fetch the
    same versioned URLs the import map resolves to, or each module would be
    downloaded twice. The import map must also precede them: it is moved to
    the head, before the first preload, and the entry keeps only its script."""
    if PRELOAD_START not in page:
        return page
    page = re.sub(r'(<link rel="modulepreload" href=")([^"?]+)(")',
                  lambda m: m.group(1) + m.group(2) + "?v=" + revision + m.group(3), page)
    tag = '<script type="importmap">' + mapping + '</script>\n'
    page = page.replace(tag, "", 1)
    return page.replace(PRELOAD_START, tag + PRELOAD_START, 1)

def version_site(dist: Path, revision: str):
    if not re.fullmatch(r"[a-f0-9]{7,64}", revision):
        raise ValueError("Expected Git revision")
    index = dist / "index.html"
    html = index.read_text(encoding="utf-8")
    entry = '<script type="module" src="bootstrap.mjs"></script>'
    if html.count(entry) != 1:
        raise ValueError("Expected one unversioned bootstrap entry")
    # Import maps resolve relative imports against the module URL, so every
    # module in the main browser graph gets exactly one URL per deployment.
    # A query on bootstrap alone would leave editor.mjs and its imports cached.
    imports = {}
    modules = sorted(p for p in dist.rglob("*")
                     if p.is_file() and p.suffix in (".mjs", ".js")
                     and p.relative_to(dist).parts[0] != "_workers")
    for p in modules:
        url = "./" + p.relative_to(dist).as_posix()
        imports[url] = url + "?v=" + revision
    # Dedicated workers do not inherit the document import map. A query
    # on the worker entry alone would still load stale, unversioned static
    # imports (terrain-generator, world, etc.). Isolate the entire graph
    # under an immutable revision path, keeping relative imports intact.
    worker_root = dist / "_workers" / revision
    for p in modules:
        target = worker_root / p.relative_to(dist)
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(p, target)
    for required in ("./bootstrap.mjs", "./editor.mjs", "./canvas-hud.mjs", "./workspace-ui.mjs"):
        if required not in imports:
            raise ValueError("Missing module: " + required)
    mapping = json.dumps({"imports": imports}, separators=(",", ":")).replace("<", "\\u003c")
    html = html.replace(entry, '<script type="importmap">' + mapping + '</script>\n'
                        + '<script type="module" src="bootstrap.mjs?v=' + revision + '"></script>')
    for css in ("editor.css", "workspace.css", "play-session.css"):
        old = 'href="' + css + '"'
        if old not in html:
            raise ValueError("Missing stylesheet: " + css)
        html = html.replace(old, 'href="' + css + '?v=' + revision + '"')
    html = html.replace("</head>", '<meta name="brume-revision" content="' + revision + '"></head>', 1)
    html = version_preloads(html, mapping, revision)
    index.write_text(html, encoding="utf-8")
    guest = dist / "jouer.html"
    if guest.exists():
        page = guest.read_text(encoding="utf-8")
        guest_entry = '<script type="module" src="play-guest.mjs"></script>'
        if page.count(guest_entry) != 1:
            raise ValueError("Expected one guest entry")
        page = page.replace(guest_entry, '<script type="importmap">' + mapping + '</script>\n' + '<script type="module" src="play-guest.mjs?v=' + revision + '"></script>')
        page = page.replace('href="play-session.css"', 'href="play-session.css?v=' + revision + '"')
        page = version_preloads(page, mapping, revision)
        guest.write_text(page, encoding="utf-8")
    dashboard = dist / "projects.html"
    if dashboard.exists():
        page = dashboard.read_text(encoding="utf-8")
        dashboard_entry = '<script type="module" src="projects.mjs"></script>'
        if page.count(dashboard_entry) != 1:
            raise ValueError("Expected one projects entry")
        page = page.replace(dashboard_entry, '<script type="importmap">' + mapping + '</script>\n' + '<script type="module" src="projects.mjs?v=' + revision + '"></script>')
        page = page.replace('href="projects.css"', 'href="projects.css?v=' + revision + '"')
        page = page.replace('</head>', '<meta name="brume-revision" content="' + revision + '"></head>', 1)
        page = version_preloads(page, mapping, revision)
        dashboard.write_text(page, encoding="utf-8")

if __name__ == "__main__":
    version_site(Path(sys.argv[1]), sys.argv[2])
