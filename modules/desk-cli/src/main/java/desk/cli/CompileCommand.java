package desk.cli;

import desk.core.logging.Logger;
import desk.core.logging.LoggerFactory;
import desk.core.workspace.Workspace;
import desk.core.workspace.WorkspaceStore;
import desk.java.JdkSelector;

import java.io.File;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.util.ArrayList;
import java.util.List;
import java.util.stream.Stream;

/**
 * The "compile" command: compiles one or more Java source files or directories.
 *
 * <p>Supports {@code -cp}/{@code --cp}/{@code --classpath} for external JARs
 * or directories, {@code -d}/{@code --out} for output directory (defaults to
 * {@code desk-out}), and automatically adds {@code lib/*} when present.</p>
 */
public class CompileCommand implements Command {

  private static final Logger LOG = LoggerFactory.getLogger(CompileCommand.class);

  @Override
  public String name() {
    return "compile";
  }

  @Override
  public String description() {
    return "Compile one or more Java source files or directories (supports -cp and -d).";
  }

  @Override
  public String usage() {
    return "[-cp <classpath>] [-d <out-dir>] <file-or-dir...>";
  }

  @Override
  public CommandResult execute(String[] args) {
    if (args.length == 0 || "--help".equals(args[0]) || "-h".equals(args[0])) {
      StringBuilder out = new StringBuilder();
      printHelp(out);
      out.append("\nOptions:\n");
      out.append("  -cp, --cp, --classpath <paths>  Additional classpath JARs or directories\n");
      out.append("  -d, --out <dir>                 Output directory (default: desk-out)\n");
      out.append("\nExamples:\n");
      out.append("  just compile Main.java\n");
      out.append("  just compile src/\n");
      out.append("  just compile -cp \"lib/*\" -d out Main.java Helper.java\n");
      System.out.print(out);
      return CommandResult.success();
    }

    String customCp = null;
    Path outputDir = null;
    List<Path> inputs = new ArrayList<>();

    for (int i = 0; i < args.length; i++) {
      String arg = args[i];
      if (("-cp".equals(arg) || "--cp".equals(arg) || "--classpath".equals(arg))
          && i + 1 < args.length) {
        customCp = args[++i];
      } else if (("-d".equals(arg) || "--out".equals(arg)) && i + 1 < args.length) {
        outputDir = Paths.get(args[++i]);
      } else {
        inputs.add(Paths.get(arg));
      }
    }

    if (inputs.isEmpty()) {
      System.err.println("error: no Java source files or directories provided");
      return CommandResult.failure(1, "no inputs");
    }

    List<Path> sources = new ArrayList<>();
    for (Path input : inputs) {
      if (Files.isDirectory(input)) {
        try (Stream<Path> walk = Files.walk(input)) {
          walk.filter(p -> Files.isRegularFile(p) && p.toString().endsWith(".java"))
              .filter(p -> {
                String s = p.toString();
                return !s.contains(File.separator + "target" + File.separator)
                    && !s.contains(File.separator + "build" + File.separator)
                    && !s.contains(File.separator + "desk-out" + File.separator)
                    && !s.contains(File.separator + ".git" + File.separator);
              })
              .sorted()
              .forEach(sources::add);
        } catch (IOException e) {
          System.err.println("error: failed to scan directory " + input + ": " + e.getMessage());
          return CommandResult.failure(1, "scan failed");
        }
      } else if (Files.isRegularFile(input)) {
        sources.add(input);
      } else {
        System.err.println("error: source file or directory not found: " + input);
        return CommandResult.failure(1, "source not found");
      }
    }

    if (sources.isEmpty()) {
      System.err.println("error: no .java files found");
      return CommandResult.failure(1, "no java files");
    }

    if (outputDir == null) {
      Path parent = sources.get(0).toAbsolutePath().getParent();
      outputDir = (parent != null ? parent : Paths.get(".")).resolve("desk-out");
    }

    try {
      Files.createDirectories(outputDir);
      Path workspace = WorkspaceStore.current().map(Workspace::root)
          .orElseGet(() -> Paths.get("").toAbsolutePath());
      Path jdk = JdkSelector.current(workspace).map(j -> j.home()).orElse(null);
      String javac = (jdk != null)
          ? jdk.resolve("bin").resolve(isWindows() ? "javac.exe" : "javac").toString()
          : "javac";

      List<String> cmd = new ArrayList<>();
      cmd.add(javac);
      cmd.add("-d");
      cmd.add(outputDir.toString());

      String cp = buildClasspath(customCp, workspace);
      if (!cp.isEmpty()) {
        cmd.add("-cp");
        cmd.add(cp);
      }
      for (Path src : sources) {
        cmd.add(src.toString());
      }

      LOG.info("compile executing: {}", String.join(" ", cmd));
      ProcessBuilder pb = new ProcessBuilder(cmd);
      pb.redirectErrorStream(true);
      Process proc = pb.start();
      String output = new String(proc.getInputStream().readAllBytes(), StandardCharsets.UTF_8);
      int code = proc.waitFor();
      if (code == 0) {
        System.out.println("compiled " + sources.size() + " file(s) -> " + outputDir);
        return CommandResult.success();
      } else {
        System.err.println("compilation failed (" + sources.size() + " file(s)):");
        if (!output.isEmpty()) {
          System.err.print(output);
        }
        return CommandResult.failure(code, "compilation failed");
      }
    } catch (Exception e) {
      LOG.error("compilation failed", e);
      System.err.println("error: compilation failed: " + e.getMessage());
      return CommandResult.failure(1, "compilation failed");
    }
  }

  private static String buildClasspath(String customCp, Path workspace) {
    List<String> parts = new ArrayList<>();
    if (customCp != null && !customCp.isBlank()) {
      parts.add(customCp.trim());
    }
    Path lib = workspace.resolve("lib");
    if (Files.isDirectory(lib)) {
      try (Stream<Path> list = Files.list(lib)) {
        if (list.anyMatch(p -> p.toString().toLowerCase().endsWith(".jar"))) {
          parts.add(lib.resolve("*").toString());
        }
      } catch (IOException ignored) {
        // ignore unreadable lib/
      }
    }
    return String.join(File.pathSeparator, parts);
  }

  private static boolean isWindows() {
    return System.getProperty("os.name", "").toLowerCase().contains("win");
  }
}
