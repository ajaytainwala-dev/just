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
  { id: "cli", label: "CLI Reference" },
  { id: "tui", label: "Keybindings" },
];

const FAQ_ITEMS: { q: string; a: string }[] = [
  {
    q: "What is JUST?",
    a: "JUST (Java Utility Suite & TUI) is a cross-platform Java toolchain that pairs a Rust terminal editor with a Java CLI for formatting, diagnostics, multi-file compilation, builds, JDK switching, and basic debugging.",
  },
  {
    q: "Does the editor use Vim modal editing?",
    a: "No. Files open in direct editing mode so you can type immediately and use standard Ctrl and function-key shortcuts (Ctrl+S, Ctrl+F, Ctrl+Z, F5, F9).",
  },
  {
    q: "How do multi-file projects and external JARs (-cp) work?",
    a: "JAR files inside a lib/ folder are added to the classpath automatically. For other locations, use :cp <paths> in the TUI or pass -cp <paths> to just compile and just run. F5 compiles and runs the current folder; :runall compiles the workspace recursively.",
  },
  {
    q: "Which Java versions are supported?",
    a: "Java 25 LTS is the primary build baseline, with compatibility targets for Java 26 and 27. Workspaces can pin their own JDK with just java use <version> without altering system JAVA_HOME.",
  },
  {
    q: "Who is the author?",
    a: "JUST is written and maintained by Ajay Tainwala (https://ajaytainwala.dev).",
  },
  {
    q: "Which platforms and license apply?",
    a: "JUST is MIT-licensed and ships builds for Windows, macOS, and Linux — including a Windows installer, Linux .deb/.rpm packages, CLI setup scripts, portable jlink archives, and standalone TUI binaries.",
  },
];

const PLATFORMS: { id: PlatformId; label: string }[] = [
  { id: "windows", label: "Windows" },
  { id: "macos", label: "macOS" },
  { id: "linux", label: "Linux" },
];

const FEATURES = [
  {
    title: "Terminal editor in Rust",
    body: "Multi-tab TUI built with Ratatui and Crossterm. Direct editing, Ctrl and function-key bindings, fuzzy file search, find and replace, and independent mouse-wheel scrolling per pane — locally or over SSH.",
  },
  {
    title: "Token-based Java formatter",
    body: "Formats source through a dedicated Java lexer instead of regex rules. Handles primitives, contextual keywords (var, record, sealed), generics, wildcard imports, annotations, loops, operators, and comments.",
  },
  {
    title: "Multi-file compile & classpath",
    body: "Compiles individual files, folders, or entire workspaces with package detection and automatic lib/ JAR discovery. Supports custom -cp paths, JVM flags, and program arguments in both the TUI and CLI.",
  },
  {
    title: "JDK & build orchestration",
    body: "Detects installed JDKs and pins versions per workspace without modifying system JAVA_HOME. Runs build, clean, and test tasks via Maven, Gradle, or javac depending on the project.",
  },
  {
    title: "Diagnostics, LSP & CLI debug",
    body: "Quick javac checks from the editor or CLI, optional JDT LS integration for completion, hover, definitions, and references, and a JDI/JDWP CLI debugger with breakpoints and stack inspection.",
  },
  {
    title: "Workspace, Git & packaging",
    body: "Includes a file explorer, integrated terminal, output panel, Git helpers, and a doctor command. Distributed as a Windows installer, Linux .deb/.rpm packages, portable jlink zips, and native binaries.",
  },
];

const CLI_GUIDE: { cmd: string; desc: string }[] = [
  { cmd: "just", desc: "Launch the TUI in the current directory" },
  { cmd: "just open <path>", desc: "Open a directory workspace or file in the TUI" },
  { cmd: "just edit <file>", desc: "Open a specific file in the TUI" },
  { cmd: "just new <name> --template maven", desc: "Scaffold a new project (defaults to Java 25 LTS)" },
  { cmd: "just fmt [--check] <file>", desc: "Format Java source in place or verify formatting" },
  { cmd: "just check <file>", desc: "Run javac diagnostics without leaving build artifacts" },
  { cmd: "just compile [-cp <cp>] [-d <out>] <paths...>", desc: "Compile one or more .java files or directories" },
  { cmd: "just run [-cp <cp>] [--jvm-args <flags>] <Class> [-- args]", desc: "Run a class with classpath, JVM flags, and arguments" },
  { cmd: "just build [compile|clean|test|package]", desc: "Delegate build tasks to Maven, Gradle, or javac" },
  { cmd: "just test", desc: "Run project tests via the detected build tool" },
  { cmd: "just clean", desc: "Remove build output directories" },
  { cmd: "just java list | detect | current | use <ver> | doctor", desc: "List, inspect, and pin JDK versions per workspace" },
  { cmd: "just lsp diagnose | complete | hover | definition", desc: "Run JDT LS queries (javac fallback for diagnose)" },
  { cmd: "just git status | branch | diff | log | commit | push | pull", desc: "Run common Git commands inside the workspace" },
  { cmd: "just debug run --main Demo --bp 12", desc: "Debug via JDI/JDWP with breakpoints and locals" },
  { cmd: "just workspace list | open | close | status", desc: "Inspect and manage saved workspaces" },
  { cmd: "just doctor", desc: "Check JDK, project, Git, and LSP environment health" },
  { cmd: "just version | help", desc: "Print version information or command usage" },
];

const TUI_EDITING: { cmd: string; desc: string }[] = [
  { cmd: "Direct typing", desc: "Files open ready to edit without switching modes" },
  { cmd: "Ctrl+S / Ctrl+Shift+S", desc: "Save current tab / save all open tabs" },
  { cmd: "Ctrl+Z / Ctrl+Y", desc: "Undo / redo" },
  { cmd: "Ctrl+X / Ctrl+C / Ctrl+V", desc: "Cut, copy, and paste" },
  { cmd: "Ctrl+A", desc: "Select all" },
  { cmd: "Ctrl+F / Ctrl+H", desc: "Find / find and replace" },
  { cmd: "Ctrl+/", desc: "Toggle line comment" },
  { cmd: "Ctrl+D", desc: "Delete current line" },
  { cmd: "F9 / Shift+Alt+F", desc: "Format the active Java file" },
  { cmd: "Mouse wheel", desc: "Scroll the hovered pane independently" },
];

const TUI_RUN_COMMANDS: { cmd: string; desc: string }[] = [
  { cmd: "F5", desc: "Compile all .java files in the active folder and run" },
  { cmd: ":runall", desc: "Compile the project recursively and run the main class" },
  { cmd: "F6 / :compileall", desc: "Compile the active file / entire project into desk-out" },
  { cmd: ":cp <paths>", desc: "Set classpath (-cp) JARs or directories" },
  { cmd: ":jvmargs <flags>", desc: "Set JVM flags (e.g. -Xmx512m -ea -Denv=dev)" },
  { cmd: ":args <args>", desc: "Set program arguments passed to main(String[] args)" },
  { cmd: ":runconfig", desc: "Show active classpath, JVM flags, and program arguments" },
  { cmd: "F10 / F7", desc: "Run diagnostics / stop the running process" },
];

const TUI_WORKSPACE: { cmd: string; desc: string }[] = [
  { cmd: "F3 / Ctrl+B", desc: "Toggle the file explorer sidebar" },
  { cmd: "n / N (or m) / r / d", desc: "Explorer: new file, new folder, rename, delete" },
  { cmd: ":mkdir <name>", desc: "Create a directory from the command prompt" },
  { cmd: "Ctrl+P / Ctrl+Shift+F", desc: "Go to file / search across files" },
  { cmd: "Ctrl+J / F8", desc: "Toggle integrated terminal / output panel" },
  { cmd: "F4 / F1 / Ctrl+Q", desc: "Cycle line numbers / help / quit" },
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
          <a href="#about" onClick={closeMenu}>Author</a>
          <a className="nav__cta nav__cta--desktop" href="#downloads" onClick={closeMenu}>
            Get JUST
          </a>
        </nav>
      </header>

      <main id="top">
        <section className="hero">
          <motion.div className="hero__copy" {...fade}>
            <span className="hero__badge">MIT License · Java + Rust</span>
            <h1 className="hero__brand">JUST</h1>
            <p className="hero__headline">Java Utility Suite &amp; TUI</p>
            <p className="hero__lede">
              A terminal workbench for Java. Edit in a fast Rust TUI, format
              source with a token-based formatter, compile and run multi-file
              projects with custom <code>-cp</code> and JVM flags, and manage
              JDKs from a single CLI.
            </p>
            <div className="hero__actions">
              <a className="btn btn--primary" href={primaryHref}>
                Download for{" "}
                {PLATFORMS.find((p) => p.id === platform)?.label ?? "your OS"}
              </a>
              <a className="btn btn--ghost" href="#docs">
                Docs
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
          <p className="section__eyebrow">Features</p>
          <h2 className="section__title">Everything needed to work on Java in the terminal.</h2>
          <p className="section__lede">
            An interactive Rust editor and a scriptable Java CLI sharing the
            same formatter, build detection, and JDK configuration.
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
            Usage &amp; reference
          </h2>
          <p className="section__lede">
            Quick setup, multi-file classpath configuration, CLI subcommands,
            and TUI keybindings.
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
                <h3>Launch in a project directory</h3>
                <p>
                  Run <code>just</code> inside a Java project to open the TUI
                  with the file explorer rooted at the current directory, or
                  pass a folder or file path directly.
                </p>
                <CodeCard
                  label="Quick Start"
                  code={`# Open the current folder in the TUI
just

# Open a specific project or file
just open my-project/
just edit Main.java`}
                />
                <h3>Core workflow</h3>
                <div className="docs-grid">
                  <div className="docs-card">
                    <h4>Edit &amp; organize</h4>
                    <p>
                      Use <code>F3</code> to toggle the file explorer,{" "}
                      <code>n</code> for a new file, <code>N</code> for a new
                      folder, <code>r</code> to rename, and <code>Ctrl+S</code>{" "}
                      to save.
                    </p>
                  </div>
                  <div className="docs-card">
                    <h4>Format &amp; check</h4>
                    <p>
                      Press <code>F9</code> (or <code>Shift+Alt+F</code>) to run
                      the token-based Java formatter. Press <code>F10</code> to
                      run <code>javac</code> diagnostics on the active file.
                    </p>
                  </div>
                  <div className="docs-card">
                    <h4>Compile &amp; run</h4>
                    <p>
                      Press <code>F5</code> to compile all <code>.java</code>{" "}
                      files in the active folder and run. Use{" "}
                      <code>:runall</code> to compile multi-package projects
                      recursively.
                    </p>
                  </div>
                  <div className="docs-card">
                    <h4>Terminal &amp; output</h4>
                    <p>
                      Program stdout/stdin and the integrated terminal live in
                      the bottom panel (<code>Ctrl+J</code>). Each pane scrolls
                      independently with the mouse wheel.
                    </p>
                  </div>
                </div>
              </>
            )}

            {docsTab === "multifile" && (
              <>
                <h3>Project layout with packages &amp; external JARs</h3>
                <p>
                  JARs placed inside a project&apos;s <code>lib/</code> folder
                  are added to <code>-cp</code> automatically when compiling
                  and running.
                </p>
                <CodeCard
                  label="Example Layout"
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

                <h3>TUI classpath, JVM flags &amp; arguments</h3>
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
                  <strong>Platform classpath separator:</strong> entries are
                  joined with <code>;</code> on Windows and <code>:</code> on
                  macOS/Linux automatically.
                </div>

                <h3>CLI multi-file compile &amp; run</h3>
                <CodeCard
                  label="CLI Examples"
                  code={`# Compile src/ with external JARs into out/
just compile -cp "lib/*" -d out src/

# Compile specific files together
just compile -cp "lib/*" Main.java Helper.java

# Run with package name, classpath, JVM flags, and program args
just run -cp "lib/*" --jvm-args "-Xmx512m -ea" com.app.Main -- "hello world" 42

# Delegate to Maven or Gradle when pom.xml / build.gradle exists
just build
just test`}
                />
              </>
            )}

            {docsTab === "cli" && (
              <>
                <h3>CLI commands</h3>
                <p>
                  Append <code>--help</code> to any subcommand for detailed
                  flags and examples.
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
          <h2 className="section__title">Release binaries</h2>
          <p className="section__lede">
            Direct downloads from the latest release at{" "}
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
                  Release <strong>{release.tag}</strong>
                </span>
                <a href={release.htmlUrl}>Release notes</a>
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
              <a href={release.htmlUrl}>View all assets</a>
            </p>
          )}

          <div style={{ marginTop: "1.5rem" }}>
            <CodeCard
              label="CLI install"
              code={installSnippet(platform, release)}
            />
          </div>
        </section>

        <section className="section" id="faq" aria-labelledby="faq-heading">
          <p className="section__eyebrow">FAQ</p>
          <h2 className="section__title" id="faq-heading">
            Common questions
          </h2>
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
          <p className="section__eyebrow">Author</p>
          <div className="author-card">
            <div>
              <h2 className="author-card__name" id="about-heading">
                {AUTHOR_NAME}
              </h2>
              <p className="author-card__bio">
                Written and maintained by <strong>{AUTHOR_NAME}</strong>. Source
                code, issues, and releases are on GitHub.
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
            By{" "}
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
