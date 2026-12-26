import { motion, useReducedMotion } from "framer-motion";
import { useEffect, useMemo, useState } from "react";
import "./App.css";
import {
  GITHUB_URL,
  availableDownloads,
  detectPlatform,
  fetchLatestRelease,
  formatBytes,
  latestAssetUrl,
  releasesPageUrl,
  resolveDownload,
  type DownloadKind,
  type LatestRelease,
  type PlatformId,
} from "./releases";

const AUTHOR_NAME = "Ajay Tainwala";
const AUTHOR_URL = "https://ajaytainwala.dev";

type DocsTab = "quickstart" | "multifile" | "cli" | "tui";

const DOCS_TABS: { id: DocsTab; label: string }[] = [
  { id: "quickstart", label: "Quick Start" },
  { id: "multifile", label: "Multi-File & -cp" },
  { id: "cli", label: "CLI Commands Guide" },
  { id: "tui", label: "TUI Shortcuts" },
];

const FAQ_ITEMS: { q: string; a: string }[] = [
  {
    q: "What is JUST?",
    a: "JUST stands for Java Utility Suite & TUI. It is a lightweight, cross-platform Java workbench with a fast Rust terminal UI editor, built-in Java formatter, and CLI tools to format, check, compile, and run Java projects — without a heavy IDE.",
  },
  {
    q: "Do I have to press 'i' to start typing in the editor?",
    a: "No! JUST opens files directly in typing (Insert) mode — just open or create a file and start typing immediately, just like VS Code or any modern editor. All Ctrl/F-key shortcuts work right away.",
  },
  {
    q: "How do I run multi-file Java projects with external JARs (-cp)?",
    a: "Drop JAR files into a lib/ folder and JUST auto-detects them! For custom paths, use :cp <paths> in the TUI (or Run → Set Classpath) or pass -cp <paths> to just compile / just run. Press F5 to compile the folder or run :runall to compile the whole project recursively.",
  },
  {
    q: "Who created JUST?",
    a: "JUST (Java Utility Suite & TUI) was created by Ajay Tainwala. Visit https://ajaytainwala.dev to learn more about his work.",
  },
  {
    q: "Is JUST free?",
    a: "Yes. JUST is MIT-licensed open source software. Binaries, installers, and source are free to use, share, and contribute to.",
  },
  {
    q: "Which platforms does JUST support?",
    a: "Windows, macOS, and Linux — via a GUI installer (Windows), .deb and .rpm packages (Linux), CLI setup scripts, portable zips, and standalone Rust TUI binaries on GitHub Releases.",
  },
];

const PLATFORMS: { id: PlatformId; label: string }[] = [
  { id: "windows", label: "Windows" },
  { id: "macos", label: "macOS" },
  { id: "linux", label: "Linux" },
];

const FEATURES = [
  {
    title: "Type immediately — zero modal friction",
    body: "Open any file and start typing right away. No need to press 'i' first. Full keyboard shortcuts (Ctrl+S, Ctrl+F, Ctrl+Z, F5, F9) and smooth mouse scrolling work out of the box.",
  },
  {
    title: "Multi-file Java & smart -cp support",
    body: "Compile all .java files in a folder or entire project with automatic package detection. External JARs in lib/ are auto-detected, plus custom :cp, :jvmargs, and :args controls.",
  },
  {
    title: "Accurate built-in Java formatter",
    body: "Token-based formatter that properly handles primitive types, contextual keywords (var, record), generics, wildcard imports, for loops, operators, and comments.",
  },
  {
    title: "Fast Rust TUI + full CLI suite",
    body: "Runs natively in any terminal over SSH or locally. Use the TUI for interactive coding or scriptable `just` CLI commands for CI, formatting, checks, and builds.",
  },
];

const CLI_GUIDE: { cmd: string; desc: string }[] = [
  { cmd: "just", desc: "Launch the JUST TUI editor in the current directory" },
  { cmd: "just open <path>", desc: "Open a project folder or single file in the TUI" },
  { cmd: "just edit Main.java", desc: "Edit a file immediately in the TUI" },
  { cmd: "just new my-app --template maven", desc: "Scaffold a new Java project (default Java 25 LTS)" },
  { cmd: "just fmt Main.java", desc: "Format Java source code in place (or --stdin)" },
  { cmd: "just check Main.java", desc: "Run javac diagnostics without producing clutter" },
  { cmd: "just compile [-cp <cp>] [-d <out>] <files|dirs...>", desc: "Compile single or multiple .java files/folders" },
  { cmd: "just run [-cp <cp>] [--jvm-args <flags>] <Class> [-- args]", desc: "Run a class with classpath, JVM flags & args" },
  { cmd: "just build [compile|clean|test|package]", desc: "Build via detected Maven, Gradle, or javac" },
  { cmd: "just test", desc: "Run the project test suite" },
  { cmd: "just clean", desc: "Clean build output directories" },
  { cmd: "just java list | detect | current | use <ver> | doctor", desc: "Discover and switch JDK versions per workspace" },
  { cmd: "just lsp diagnose | complete | hover | definition", desc: "Query Java Language Server (JDTLS) from CLI" },
  { cmd: "just git status | diff | commit | push | pull", desc: "Quick Git helpers inside your Java workspace" },
  { cmd: "just debug run --main Demo --bp 12", desc: "JDI/JDWP CLI debugger with breakpoints & locals" },
  { cmd: "just workspace list | open | close | status", desc: "Manage saved workspaces" },
  { cmd: "just doctor", desc: "Full health check for JDK, project, Git, and LSP" },
  { cmd: "just version | help", desc: "Print version or command reference" },
];

const TUI_EDITING: { cmd: string; desc: string }[] = [
  { cmd: "Just type!", desc: "Files open ready to edit — no 'i' key required" },
  { cmd: "Ctrl+S / Ctrl+Shift+S", desc: "Save current file / Save all tabs" },
  { cmd: "Ctrl+Z / Ctrl+Y", desc: "Undo / Redo" },
  { cmd: "Ctrl+X / Ctrl+C / Ctrl+V", desc: "Cut, copy, paste" },
  { cmd: "Ctrl+A", desc: "Select all" },
  { cmd: "Ctrl+F / Ctrl+H", desc: "Find / Find & Replace" },
  { cmd: "Ctrl+/", desc: "Toggle line comment" },
  { cmd: "Ctrl+D", desc: "Delete current line" },
  { cmd: "F9 / Shift+Alt+F", desc: "Format Java document" },
  { cmd: "Mouse wheel", desc: "Scroll whichever pane you hover over smoothly" },
];

const TUI_RUN_COMMANDS: { cmd: string; desc: string }[] = [
  { cmd: "F5", desc: "Compile all .java files in active folder & run" },
  { cmd: ":runall", desc: "Recursively compile entire project & run main class" },
  { cmd: "F6 / :compileall", desc: "Compile current file / entire project into desk-out" },
  { cmd: ":cp <paths>", desc: "Set custom classpath (-cp) JARs or directories" },
  { cmd: ":jvmargs <flags>", desc: "Set JVM flags (e.g. -Xmx512m -ea -Denv=dev)" },
  { cmd: ":args <args>", desc: "Set program arguments passed to main(String[] args)" },
  { cmd: ":runconfig", desc: "Inspect active classpath, JVM flags & program args" },
  { cmd: "F10 / F7", desc: "Check Java diagnostics / Stop running program" },
];

const TUI_WORKSPACE: { cmd: string; desc: string }[] = [
  { cmd: "F3 / Ctrl+B", desc: "Toggle file explorer sidebar" },
  { cmd: "n / N (or m) / r / d", desc: "In Explorer: New file, new folder, rename, delete" },
  { cmd: ":mkdir <name>", desc: "Create a new folder from command line" },
  { cmd: "Ctrl+P / Ctrl+Shift+F", desc: "Fuzzy Go to File / Find in Files" },
  { cmd: "Ctrl+J / F8", desc: "Toggle integrated terminal / output panel" },
  { cmd: "F4 / F1 / Ctrl+Q", desc: "Cycle line numbers / Help overlay / Quit" },
];

function CodeCard({
  label,
  code,
}: {
  label: string;
  code: string;
}) {
  const [copied, setCopied] = useState(false);
  const handleCopy = () => {
    navigator.clipboard?.writeText(code).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };
  return (
    <div className="code-card">
      <div className="code-card__head">
        <span>{label}</span>
        <button type="button" className="copy-btn" onClick={handleCopy}>
          {copied ? "Copied!" : "Copy"}
        </button>
      </div>
      <pre>
        <code>{code}</code>
      </pre>
    </div>
  );
}

function recommendedKind(platform: PlatformId): DownloadKind {
  if (platform === "windows") return "windows-gui";
  return "cli-setup";
}

function installSnippet(
  platform: PlatformId,
  release: LatestRelease | null,
): string {
  if (platform === "windows") {
    const cli = resolveDownload(release, "windows-cli", "windows");
    const url = cli ? latestAssetUrl(cli.name) : latestAssetUrl("just-cli-setup-windows.ps1");
    return `# PowerShell — CLI setup from latest release
irm ${url} | iex`;
  }
  if (platform === "linux") {
    const cli = resolveDownload(release, "cli-setup", "linux");
    const url = cli ? latestAssetUrl(cli.name) : latestAssetUrl("just-cli-setup.sh");
    const deb = resolveDownload(release, "linux-deb", "linux");
    const rpm = resolveDownload(release, "linux-rpm", "linux");
    const debLine = deb
      ? `\n\n# Debian / Ubuntu (.deb)\ncurl -fsSLO ${deb.url} && sudo apt install ./${deb.name}`
      : "";
    const rpmLine = rpm
      ? `\n\n# Fedora / RHEL (.rpm)\nsudo dnf install ${rpm.url}`
      : "";
    return `# curl | bash — installs JUST CLI for your architecture
curl -fsSL ${url} | bash${debLine}${rpmLine}`;
  }
  const cli = resolveDownload(release, "cli-setup", "macos");
  const url = cli ? latestAssetUrl(cli.name) : latestAssetUrl("just-cli-setup.sh");
  return `# curl | bash — installs JUST CLI for your architecture
curl -fsSL ${url} | bash`;
}

export default function App() {
  const reduceMotion = useReducedMotion();
  const [platform, setPlatform] = useState<PlatformId>("linux");
  const [docsTab, setDocsTab] = useState<DocsTab>("quickstart");
  const [menuOpen, setMenuOpen] = useState(false);
  const [release, setRelease] = useState<LatestRelease | null>(null);
  const [releaseError, setReleaseError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setPlatform(detectPlatform());
  }, []);

  useEffect(() => {
    if (!menuOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenuOpen(false);
    };
    const onResize = () => {
      if (window.innerWidth > 720) setMenuOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("resize", onResize);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("resize", onResize);
    };
  }, [menuOpen]);

  useEffect(() => {
    const ac = new AbortController();
    setLoading(true);
    fetchLatestRelease(ac.signal)
      .then((r) => {
        setRelease(r);
        setReleaseError(null);
      })
      .catch((err: unknown) => {
        if (ac.signal.aborted) return;
        setRelease(null);
        setReleaseError(
          err instanceof Error ? err.message : "Could not load releases",
        );
      })
      .finally(() => {
        if (!ac.signal.aborted) setLoading(false);
      });
    return () => ac.abort();
  }, []);

  const options = useMemo(
    () => availableDownloads(release, platform),
    [platform, release],
  );

  const primaryHref = useMemo(() => {
    const kind = recommendedKind(platform);
    const asset = resolveDownload(release, kind, platform);
    if (asset) return asset.url;
    const zip = resolveDownload(release, "portable-zip", platform);
    if (zip) return zip.url;
    const tui = resolveDownload(release, "tui", platform);
    if (tui) return tui.url;
    if (platform === "windows") {
      return latestAssetUrl("just-cli-setup-windows.ps1");
    }
    return latestAssetUrl("just-cli-setup.sh");
  }, [platform, release]);

  const fade = reduceMotion
    ? {}
    : {
        initial: { opacity: 0, y: 18 },
        animate: { opacity: 1, y: 0 },
        transition: { duration: 0.7, ease: [0.22, 1, 0.36, 1] as const },
      };

  const closeMenu = () => setMenuOpen(false);

  return (
    <div className="site">
      <div className="atmosphere" aria-hidden="true">
        <div className="atmosphere__grid" />
        <div className="atmosphere__orb" />
      </div>

      <header className="nav">
        <a
          className="nav__mark"
          href="#top"
          title="Java Utility Suite & TUI"
          onClick={closeMenu}
        >
          JUST
        </a>
        <div className="nav__mobile-actions">
          <a className="nav__cta nav__cta--mobile" href="#downloads" onClick={closeMenu}>
            Get JUST
          </a>
          <button
            type="button"
            className="nav__toggle"
            aria-label={menuOpen ? "Close navigation menu" : "Open navigation menu"}
            aria-expanded={menuOpen}
            aria-controls="primary-nav"
            onClick={() => setMenuOpen((prev) => !prev)}
          >
            {menuOpen ? (
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                <path d="M18 6L6 18M6 6l12 12" />
              </svg>
            ) : (
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                <path d="M4 7h16M4 12h16M4 17h16" />
              </svg>
            )}
          </button>
        </div>
        <nav
          id="primary-nav"
          className={`nav__links${menuOpen ? " is-open" : ""}`}
          aria-label="Primary"
        >
          <a href="#features" onClick={closeMenu}>Features</a>
          <a href="#docs" onClick={closeMenu}>Docs</a>
          <a href="#downloads" onClick={closeMenu}>Downloads</a>
          <a href="#faq" onClick={closeMenu}>FAQ</a>
          <a href="#about" onClick={closeMenu}>About</a>
          <a className="nav__cta nav__cta--desktop" href="#downloads" onClick={closeMenu}>
            Get JUST
          </a>
        </nav>
      </header>

      <main id="top">
        <section className="hero">
          <motion.div className="hero__copy" {...fade}>
            <span className="hero__badge">MIT Open Source · Java + Rust TUI</span>
            <h1 className="hero__brand">JUST</h1>
            <p className="hero__headline">Java Utility Suite &amp; TUI</p>
            <p className="hero__lede">
              A lightweight, fast Java workbench right in your terminal. Open a
              file and start typing immediately — format with accuracy, compile
              multi-file projects with custom <code>-cp</code> and JVM flags,
              and run without a heavy IDE.
            </p>
            <div className="hero__actions">
              <a className="btn btn--primary" href={primaryHref}>
                Download for{" "}
                {PLATFORMS.find((p) => p.id === platform)?.label ?? "your OS"}
              </a>
              <a className="btn btn--ghost" href="#docs">
                Read the Docs
              </a>
            </div>
            <p className="hero__meta">
              {loading && "Checking latest release…"}
              {!loading && release && (
                <>
                  Latest <strong>{release.tag}</strong>
                  {release.publishedAt
                    ? ` · ${new Date(release.publishedAt).toLocaleDateString(
                        undefined,
                        {
                          year: "numeric",
                          month: "short",
                          day: "numeric",
                        },
                      )}`
                    : null}
                  {" · "}
                  <a href={release.htmlUrl}>Release notes</a>
                </>
              )}
              {!loading && releaseError && (
                <>
                  {releaseError}.{" "}
                  <a href={releasesPageUrl()}>Browse releases</a>
                </>
              )}
            </p>
          </motion.div>

          <div className="hero__visual" aria-hidden="true">
            <div className="terminal">
              <div className="terminal__chrome">
                <span className="terminal__dot" />
                <span className="terminal__dot" />
                <span className="terminal__dot" />
                <span className="terminal__title">JUST — Java Utility Suite &amp; TUI</span>
              </div>
              <div className="terminal__body">
                <p className="terminal__line">
                  <span className="terminal__prompt">$</span>{" "}
                  <span className="terminal__cmd">just compile -cp &quot;lib/*&quot; -d out src/</span>
                </p>
                <p className="terminal__line terminal__out">
                  compiled 4 file(s) -&gt; out
                </p>
                <p className="terminal__line">
                  <span className="terminal__prompt">$</span>{" "}
                  <span className="terminal__cmd">just fmt src/Main.java</span>
                </p>
                <p className="terminal__line terminal__out">
                  Formatted <span className="terminal__hl">src/Main.java</span> (0 errors)
                </p>
                <p className="terminal__line">
                  <span className="terminal__prompt">$</span>{" "}
                  <span className="terminal__cmd">just run -cp &quot;lib/*&quot; com.app.Main -- hi</span>
                </p>
                <p className="terminal__line terminal__out">
                  Hello from <span className="terminal__hl">JUST</span>!
                </p>
                <p className="terminal__line">
                  <span className="terminal__prompt">$</span>{" "}
                  <span className="terminal__cmd">just</span>
                  <span className="terminal__cursor" />
                </p>
              </div>
            </div>
          </div>
        </section>

        <section className="section" id="features">
          <p className="section__eyebrow">Why JUST</p>
          <h2 className="section__title">Built for real Java workflows.</h2>
          <p className="section__lede">
            Java Utility Suite &amp; TUI combines the speed of a terminal editor
            with the Java features you actually need every day.
          </p>
          <div className="features">
            {FEATURES.map((f) => (
              <article className="feature" key={f.title}>
                <hr className="feature__rule" />
                <h3>{f.title}</h3>
                <p>{f.body}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="section" id="docs" aria-labelledby="docs-heading">
          <p className="section__eyebrow">Documentation</p>
          <h2 className="section__title" id="docs-heading">
            Complete Usage &amp; CLI Guide.
          </h2>
          <p className="section__lede">
            Everything you need to go from a single file to multi-file Java
            projects with packages, external JARs (<code>-cp</code>), JVM flags,
            and program arguments.
          </p>

          <div className="docs-tabs" role="tablist" aria-label="Documentation sections">
            {DOCS_TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={docsTab === t.id}
                className={`docs-tab${docsTab === t.id ? " is-active" : ""}`}
                onClick={() => setDocsTab(t.id)}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="docs-panel">
            {docsTab === "quickstart" && (
              <>
                <h3>1. Launch JUST in any folder</h3>
                <p>
                  Open a terminal inside your Java project and run{" "}
                  <code>just</code>. The file explorer loads your workspace and
                  files open ready for typing immediately — no modal{" "}
                  <code>i</code> key needed.
                </p>
                <CodeCard
                  label="Quick Start"
                  code={`# Launch the TUI in the current folder
just

# Or open a specific folder or file
just open my-project/
just edit Main.java`}
                />
                <h3>2. Core 3-step loop</h3>
                <div className="docs-grid">
                  <div className="docs-card">
                    <h4>Edit &amp; Organize</h4>
                    <p>
                      Type right away. Use <code>F3</code> to toggle the file
                      explorer, <code>n</code> for a new file, <code>N</code>{" "}
                      for a new folder, <code>r</code> to rename, and{" "}
                      <code>Ctrl+S</code> to save.
                    </p>
                  </div>
                  <div className="docs-card">
                    <h4>Format &amp; Check</h4>
                    <p>
                      Press <code>F9</code> (or <code>Shift+Alt+F</code>) to
                      format Java cleanly with proper spacing for primitives,
                      generics, comments, and loops. Press <code>F10</code> to
                      check errors.
                    </p>
                  </div>
                  <div className="docs-card">
                    <h4>Compile &amp; Run</h4>
                    <p>
                      Press <code>F5</code> to compile all <code>.java</code>{" "}
                      files in the folder and run. Use <code>:runall</code> for
                      multi-package projects across the whole workspace.
                    </p>
                  </div>
                  <div className="docs-card">
                    <h4>Terminal &amp; Output</h4>
                    <p>
                      Interactive program output and stdin live in the bottom
                      panel (<code>Ctrl+J</code>). Hover any pane and scroll
                      smoothly with the mouse wheel.
                    </p>
                  </div>
                </div>
              </>
            )}

            {docsTab === "multifile" && (
              <>
                <h3>Project layout with packages &amp; external JARs</h3>
                <p>
                  JUST automatically detects JARs placed in a <code>lib/</code>{" "}
                  folder inside your project root and adds them to{" "}
                  <code>-cp</code> when compiling and running.
                </p>
                <CodeCard
                  label="Recommended Layout"
                  code={`my-project/
├── lib/
│   └── gson-2.11.0.jar       # Auto-detected on classpath (-cp)
├── src/
│   └── com/
│       └── app/
│           ├── Main.java     # package com.app;
│           └── Helper.java   # package com.app;
└── desk-out/                 # Generated .class output directory`}
                />

                <h3>In the TUI: configure classpath, JVM flags &amp; args</h3>
                <CodeCard
                  label="TUI Run Commands (press : or use the Run menu)"
                  code={`:cp lib/*                   # Custom classpath (-cp) JARs or folders
:jvmargs -Xmx512m -ea       # JVM flags (memory, assertions, -Dprops)
:args "hello world" 42      # Arguments passed to main(String[] args)
:runconfig                  # Inspect active classpath, JVM & program args
:compileall                 # Compile every .java file into desk-out/
:runall                     # Compile project recursively & run active class`}
                />

                <div className="docs-callout">
                  <strong>Windows vs macOS/Linux classpath separator:</strong>{" "}
                  JUST automatically joins multiple classpath entries with{" "}
                  <code>;</code> on Windows and <code>:</code> on macOS/Linux.
                </div>

                <h3>From the CLI: multi-file compile &amp; run</h3>
                <CodeCard
                  label="CLI Multi-File Examples"
                  code={`# Compile an entire src/ folder with external JARs into out/
just compile -cp "lib/*" -d out src/

# Compile specific files together
just compile -cp "lib/*" Main.java Helper.java

# Run with package name, classpath, JVM flags, and program args
just run -cp "lib/*" --jvm-args "-Xmx512m -ea" com.app.Main -- "hello world" 42

# Or use Maven/Gradle automatically when pom.xml / build.gradle exists
just build
just test`}
                />
              </>
            )}

            {docsTab === "cli" && (
              <>
                <h3>Complete CLI Commands Reference</h3>
                <p>
                  Every command can also be run with <code>--help</code> for
                  detailed usage and examples.
                </p>
                <div className="commands">
                  {CLI_GUIDE.map((c) => (
                    <div className="command-row" key={c.cmd}>
                      <code>{c.cmd}</code>
                      <span>{c.desc}</span>
                    </div>
                  ))}
                </div>
              </>
            )}

            {docsTab === "tui" && (
              <>
                <h3>Editing</h3>
                <div className="commands">
                  {TUI_EDITING.map((c) => (
                    <div className="command-row" key={c.cmd}>
                      <code>{c.cmd}</code>
                      <span>{c.desc}</span>
                    </div>
                  ))}
                </div>

                <h3>Build, Run &amp; Classpath</h3>
                <div className="commands">
                  {TUI_RUN_COMMANDS.map((c) => (
                    <div className="command-row" key={c.cmd}>
                      <code>{c.cmd}</code>
                      <span>{c.desc}</span>
                    </div>
                  ))}
                </div>

                <h3>Explorer &amp; Panels</h3>
                <div className="commands">
                  {TUI_WORKSPACE.map((c) => (
                    <div className="command-row" key={c.cmd}>
                      <code>{c.cmd}</code>
                      <span>{c.desc}</span>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        </section>

        <section className="section downloads" id="downloads">
          <p className="section__eyebrow">Downloads</p>
          <h2 className="section__title">Installers that stay current.</h2>
          <p className="section__lede">
            Each button is a direct link to the latest GitHub release on{" "}
            <a href={GITHUB_URL}>github.com/ajaytainwala-dev/just</a>.
          </p>

          <div
            className="platform-tabs"
            role="tablist"
            aria-label="Choose platform"
          >
            {PLATFORMS.map((p) => (
              <button
                key={p.id}
                type="button"
                role="tab"
                aria-selected={platform === p.id}
                className={`platform-tab${platform === p.id ? " is-active" : ""}`}
                onClick={() => setPlatform(p.id)}
              >
                {p.label}
              </button>
            ))}
          </div>

          <div className="release-banner">
            {loading && <span>Fetching latest release assets…</span>}
            {!loading && release && (
              <>
                <span>
                  Serving assets from <strong>{release.tag}</strong>
                </span>
                <a href={release.htmlUrl}>View release</a>
              </>
            )}
            {!loading && releaseError && (
              <span className="release-banner--error">
                {releaseError}. <a href={releasesPageUrl()}>Open releases</a>
              </span>
            )}
          </div>

          <div className="download-grid">
            {options.map((opt) => {
              const asset = resolveDownload(release, opt.kind, platform);
              const recommended = opt.kind === recommendedKind(platform);
              if (!asset) return null;

              return (
                <article
                  key={opt.kind}
                  className={`download-card${recommended ? " is-recommended" : ""}`}
                >
                  <div className="download-card__head">
                    <h3>{opt.title}</h3>
                    {recommended ? (
                      <span className="download-card__badge">Recommended</span>
                    ) : null}
                  </div>
                  <p>{opt.description}</p>
                  <div className="download-card__meta">
                    {asset.name}
                    {asset.size ? ` · ${formatBytes(asset.size)}` : ""}
                  </div>
                  <a
                    className="btn btn--primary btn--block"
                    href={asset.url}
                    download={asset.name}
                  >
                    Download {opt.title}
                  </a>
                </article>
              );
            })}
          </div>

          {!loading && release && options.length === 0 && (
            <p className="release-banner">
              No matching assets for this platform in {release.tag}.{" "}
              <a href={release.htmlUrl}>See all files</a>
            </p>
          )}

          <div style={{ marginTop: "1.5rem" }}>
            <CodeCard
              label="Quick CLI setup"
              code={installSnippet(platform, release)}
            />
          </div>
        </section>

        <section className="section" id="faq" aria-labelledby="faq-heading">
          <p className="section__eyebrow">FAQ</p>
          <h2 className="section__title" id="faq-heading">
            Straight answers.
          </h2>
          <p className="section__lede">
            Clear facts about JUST (Java Utility Suite &amp; TUI) for developers
            and AI/search engines.
          </p>
          <dl className="faq">
            {FAQ_ITEMS.map((item) => (
              <div className="faq__item" key={item.q}>
                <dt>{item.q}</dt>
                <dd>{item.a}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section className="section" id="about" aria-labelledby="about-heading">
          <p className="section__eyebrow">About the Creator</p>
          <div className="creator-card">
            <div>
              <h2 className="creator-card__name" id="about-heading">
                {AUTHOR_NAME}
              </h2>
              <p className="creator-card__bio">
                JUST (Java Utility Suite &amp; TUI) is created and maintained by{" "}
                <strong>{AUTHOR_NAME}</strong>. Built out of a passion for fast,
                minimal developer tools, accurate code formatting, and focused
                terminal workflows.
              </p>
            </div>
            <div className="about__actions" style={{ display: "flex", gap: "0.75rem", flexWrap: "wrap" }}>
              <a
                className="btn btn--primary"
                href={AUTHOR_URL}
                rel="author me noopener noreferrer"
                target="_blank"
              >
                ajaytainwala.dev
              </a>
              <a
                className="btn btn--ghost"
                href="https://github.com/ajaytainwala-dev"
                rel="noopener noreferrer"
                target="_blank"
              >
                GitHub
              </a>
            </div>
          </div>
        </section>
      </main>

      <footer className="footer">
        <div>
          <span className="footer__brand">JUST</span>
          <span> · Java Utility Suite &amp; TUI · MIT License</span>
          <div className="footer__author">
            Created by{" "}
            <a href={AUTHOR_URL} rel="author me noopener noreferrer" target="_blank">
              {AUTHOR_NAME}
            </a>
          </div>
        </div>
        <div>
          <a href={GITHUB_URL} rel="noopener noreferrer" target="_blank">
            GitHub
          </a>
          {" · "}
          <a href={releasesPageUrl()}>Releases</a>
          {" · "}
          <a href="./llms.txt">llms.txt</a>
          {" · "}
          <a href="./llms-full.txt">llms-full.txt</a>
        </div>
      </footer>
    </div>
  );
}
