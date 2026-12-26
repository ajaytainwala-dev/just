# JUST CLI Reference

```
just                         Launch TUI (opens cwd as workspace)
just .                       Open current directory as workspace / TUI
just open <path>             Open folder workspace or file
just new <name> [options]    Create project from template (default Java 25)
just workspace list|open|close|status
just java list|detect|current|use|info|doctor|install|remove|policy
just lsp status|diagnose|complete|hover|definition|references|symbols
just fmt [--check] <file>    Format Java source
just check <file>            Compile diagnostics
just compile [-cp <cp>] [-d <out>] <files|dirs...>
                             Compile single or multiple Java files/directories
just build [compile|clean|test|package]
just clean                   Clean build outputs
just test [--watch]          Run tests via detected build system
                             (--watch rejected until implemented)
just debug run …             JDI/JDWP CLI debug (see below)
just run [-cp <cp>] [--jvm-args <flags>] <Class> [-- args]
                             Run a compiled class with classpath, JVM & program args
just doctor                  Aggregate environment health check
just git <status|branch|…>   Git helpers (never logs credentials)
just edit <file>             Open file in TUI
just version | --version
just help | --help
```

Set `DESK_JAVA_LS` to a JDT Language Server launcher for full completion/navigation.
`just lsp diagnose` works with the javac fallback when JDT LS is absent.

### Debug (CLI / JDI)

```
just debug run --main <Class> --bp <line> [--src File.java] [--classpath dir]
```

Uses the JDK JDI/JDWP backend. This is **not** an interactive TUI debug panel (F5 in the editor remains Run).
External `DESK_JAVA_DAP` is initialize-only — see `docs/debug/DAP_IMPLEMENTATION.md`.

## Java toolchain

```
just java use 25             Pin JDK 25 for this workspace only
just java use 27             Pin JDK 27 for this workspace only
just java use --user 25      User default pin (not system JAVA_HOME)
just java install 25 --dry-run
```

Changing one workspace pin never mutates another project's `.desk/jdk.json` or the OS `JAVA_HOME`.
