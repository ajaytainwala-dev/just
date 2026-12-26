# JUST — Java Utility Suite & TUI

A lightweight, cross-platform Java development workbench: fast terminal UI editor (Rust), accurate Java formatter, multi-file compile/run with custom `-cp`, JVM & program args, intelligent Java tooling, workspace management, build orchestration, Git helpers, and a small CLI.

Website: [https://just.ajaytainwala.dev](https://just.ajaytainwala.dev)  
Created by: [Ajay Tainwala](https://ajaytainwala.dev)

## Two modes

**Interactive TUI (default)** — run with no arguments:

```bash
just
just .
just open /path/to/project
```

**CLI commands:**

```bash
just java list
just java use 25
just new my-app --template maven
just compile -cp "lib/*" -d out src/
just run -cp "lib/*" --jvm-args "-Xmx512m -ea" com.app.Main -- "hello world"
just build
just test
just fmt Main.java
just check Main.java
just git status
just debug run --main Demo --bp 12
```

## Commands

| Command | Description |
|---------|-------------|
| `just` / `just .` | Launch TUI; open cwd as workspace |
| `just open <path>` | Open folder workspace or file |
| `just edit <file>` | Open file directly in the TUI |
| `just new <name>` | Create project (default **Java 25 LTS**) |
| `just workspace …` | list / open / close / status |
| `just java …` | list / detect / current / use / info / doctor |
| `just lsp …` | diagnose / complete / hover / definition / references / symbols |
| `just build` / `just clean` | Build or clean via Maven, Gradle, or javac |
| `just test` | Run tests (`--watch` not implemented — rejected) |
| `just debug run` | JDI/JDWP CLI debug (breakpoint / stack / locals) — **not** a TUI debug panel |
| `just doctor` | Aggregate JDK / project / Git / LSP health check |
| `just fmt` / `check` / `compile` / `run` | Single- or multi-file tooling with `-cp`, `--jvm-args`, and program args |
| `just git …` | Status, branch, diff, commit, push, pull |
| `just version` / `help` | Version and help (`--version`, `--help` also work) |

Full reference: [`docs/cli/COMMAND_REFERENCE.md`](docs/cli/COMMAND_REFERENCE.md)  
Release readiness: [`docs/RELEASE_READINESS.md`](docs/RELEASE_READINESS.md)  
Java matrix: [`docs/java/VERSION_SUPPORT.md`](docs/java/VERSION_SUPPORT.md)  
Project compatibility: [`docs/java/PROJECT_COMPATIBILITY.md`](docs/java/PROJECT_COMPATIBILITY.md)  
JDK management: [`docs/java/JDK_MANAGEMENT.md`](docs/java/JDK_MANAGEMENT.md)  
LSP setup: [`docs/java/LSP_SETUP.md`](docs/java/LSP_SETUP.md)  
Debugging: [`docs/debug/DAP_IMPLEMENTATION.md`](docs/debug/DAP_IMPLEMENTATION.md) (JDI CLI; DAP transport limits)  
Workspaces: [`docs/workspace/WORKSPACE_GUIDE.md`](docs/workspace/WORKSPACE_GUIDE.md)

## TUI Highlights

- Opens files directly in typing mode — start typing immediately, no `i` key required
- Auto-detects external JARs placed in a `lib/` folder on the classpath (`-cp`)
- Multi-file compile & run (`F5` for current folder, `:runall` / `:compileall` for the whole project)
- Custom `:cp <paths>`, `:jvmargs <flags>`, `:args <args>`, and `:runconfig`
- Accurate token-based Java formatter (`F9` / `Shift+Alt+F`)
- Smooth mouse-wheel scrolling across editor, explorer, and terminal/output panes

## Java version policy

- **Java 25** — primary LTS baseline (JUST build & CI)
- **Java 26 / 27** — compatibility targets (**not** LTS)
- **Java 29** — future LTS migration target
- Projects may pin different JDKs per workspace without changing system `JAVA_HOME`

## Build from source

Requires **Java 25+** and **Rust stable** (2024 edition).

```bash
git clone https://github.com/ajaytainwala-dev/just.git
cd just

./mvnw clean verify
cargo build --release --manifest-path modules/desk-tui/Cargo.toml
```

```bash
./mvnw -q exec:java -pl modules/desk-cli -Dexec.mainClass=desk.cli.Main -Dexec.args="java doctor"
java -jar modules/desk-cli/target/desk-cli-0.1.0-SNAPSHOT.jar help
```

Set `DESK_JAR` to point the TUI at a packaged CLI JAR; set `DESK_TUI` to override the editor binary path.

## Architecture

Internal Maven/Cargo module directories remain under `modules/desk-*` for build stability.

| Module | Role |
|--------|------|
| `desk-core` | Config, filesystem, logging, document store, workspace |
| `desk-cli` | CLI entry (`desk.cli.Main`), commands |
| `desk-formatter` | Java source formatter |
| `desk-java` | JDK discovery/selection, build, Git, LSP host |
| `desk-lexer` / `desk-syntax` | Lexer and highlighting |
| `desk-tui` | Rust TUI (Ratatui + Crossterm), multi-tab editor |

See [`docs/architecture/CURRENT_STATE.md`](docs/architecture/CURRENT_STATE.md) and [`PROPOSED_ARCHITECTURE.md`](docs/architecture/PROPOSED_ARCHITECTURE.md).

## Distribution

Every release is automatically published to [GitHub Releases](https://github.com/ajaytainwala-dev/just/releases/latest) and synced with [just.ajaytainwala.dev](https://just.ajaytainwala.dev/#downloads).

| Asset | Purpose |
|-------|---------|
| `JUST-Setup-<version>.exe` / `Desk-Setup-<version>.exe` | Windows GUI installer |
| `just-cli-setup-windows.ps1` | Windows CLI setup |
| `just-cli-setup.sh` | macOS / Linux CLI setup |
| `just-portable-<os>.zip` / `desk-portable-<os>.zip` | Portable zip (unzip & run) |
| `just-*-linux-amd64.deb` / `just-*-linux-x86_64.rpm` | Linux `.deb` and `.rpm` packages |
| `just-tui-*` / `desk-tui-*` | Standalone TUI binaries |

```bash
curl -fsSL https://github.com/ajaytainwala-dev/just/releases/latest/download/just-cli-setup.sh | bash
```

```powershell
irm https://github.com/ajaytainwala-dev/just/releases/latest/download/just-cli-setup-windows.ps1 | iex
```

The CLI setup installs the portable runtime under `~/.local/share/desk` (or `%LOCALAPPDATA%\Desk` on Windows), puts a `just` wrapper on your PATH (along with a `desk` compatibility alias), and installs the native `desk-tui` editor beside it. After install, `just version` and `just help` should work; bare `just` launches the TUI.

## Author

Created by [Ajay Tainwala](https://ajaytainwala.dev).

## Contributing

Issues and pull requests are welcome — including work on the JUST TUI (`modules/desk-tui`), CLI, formatter, language intelligence, and packaging. See [`docs/roadmap/IMPLEMENTATION_ROADMAP.md`](docs/roadmap/IMPLEMENTATION_ROADMAP.md).

## License

MIT — see `LICENSE`.
