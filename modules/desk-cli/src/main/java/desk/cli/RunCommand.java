package desk.cli;

import desk.core.filesystem.FileSystem;
import desk.core.logging.Logger;
import desk.core.logging.LoggerFactory;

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
 * The "run" command: runs a compiled Java class with optional classpath,
 * JVM flags, and program arguments.
 */
public class RunCommand implements Command {

  private static final Logger LOG = LoggerFactory.getLogger(RunCommand.class);

  @Override
  public String name() {
    return "run";
  }

  @Override
  public String description() {
    return "Run a compiled Java class (supports -cp, --jvm-args, and program args).";
  }

  @Override
  public String usage() {
    return "[-cp <classpath>] [--jvm-args <flags>] <class-or-file> [--] [args...]";
  }

  @Override
  public CommandResult execute(String[] args) {
    if (args.length == 0 || "--help".equals(args[0]) || "-h".equals(args[0])) {
      StringBuilder out = new StringBuilder();
      printHelp(out);
      out.append("\nOptions:\n");
      out.append("  -cp, --cp, --classpath <paths>  Additional classpath JARs or directories\n");
      out.append("  --jvm-args <flags>              Extra JVM flags (e.g. \"-Xmx512m -ea\")\n");
      out.append("\nExamples:\n");
      out.append("  just run Main\n");
      out.append("  just run com.example.App arg1 arg2\n");
      out.append("  just run -cp \"lib/*\" --jvm-args \"-Xmx512m\" Main -- hello world\n");
      System.out.print(out);
      return CommandResult.success();
    }

    String customCp = null;
    String jvmArgsRaw = null;
    String target = null;
    List<String> programArgs = new ArrayList<>();
    boolean afterDoubleDash = false;

    for (int i = 0; i < args.length; i++) {
      String arg = args[i];
      if (afterDoubleDash) {
        programArgs.add(arg);
        continue;
      }
      if ("--".equals(arg)) {
        afterDoubleDash = true;
        continue;
      }
      if (target == null) {
        if (("-cp".equals(arg) || "--cp".equals(arg) || "--classpath".equals(arg))
            && i + 1 < args.length) {
          customCp = args[++i];
        } else if ("--jvm-args".equals(arg) && i + 1 < args.length) {
          jvmArgsRaw = args[++i];
        } else {
          target = arg;
        }
      } else {
        programArgs.add(arg);
      }
    }

    if (target == null) {
      System.err.println("error: missing class name or .java file");
      return CommandResult.failure(1, "missing target");
    }

    LOG.info("run requested for target: {}", target);

    Path sourceFile = Paths.get(target);
    String className;
    Path outputDir;

    if (target.endsWith(".java") && FileSystem.isFile(sourceFile)) {
      className = detectClassName(sourceFile);
      Path parent = sourceFile.toAbsolutePath().getParent();
      outputDir = (parent == null ? Paths.get(".") : parent).resolve("desk-out");
    } else {
      className = target;
      outputDir = Paths.get("desk-out");
    }

    List<String> cpParts = new ArrayList<>();
    cpParts.add(outputDir.toString());
    if (customCp != null && !customCp.isBlank()) {
      cpParts.add(customCp.trim());
    }
    Path lib = Paths.get("lib");
    if (Files.isDirectory(lib)) {
      try (Stream<Path> list = Files.list(lib)) {
        if (list.anyMatch(p -> p.toString().toLowerCase().endsWith(".jar"))) {
          cpParts.add(lib.resolve("*").toString());
        }
      } catch (IOException ignored) {
        // ignore unreadable lib/
      }
    }

    List<String> cmd = new ArrayList<>();
    cmd.add("java");
    if (jvmArgsRaw != null && !jvmArgsRaw.isBlank()) {
      cmd.addAll(splitArgs(jvmArgsRaw));
    }
    cmd.add("-cp");
    cmd.add(String.join(File.pathSeparator, cpParts));
    cmd.add(className);
    cmd.addAll(programArgs);

    try {
      ProcessBuilder pb = new ProcessBuilder(cmd);
      pb.redirectErrorStream(false);
      Process proc = pb.start();
      String stdout = new String(proc.getInputStream().readAllBytes(), StandardCharsets.UTF_8);
      String stderr = new String(proc.getErrorStream().readAllBytes(), StandardCharsets.UTF_8);
      int code = proc.waitFor();
      if (!stdout.isEmpty()) {
        System.out.print(stdout);
      }
      if (!stderr.isEmpty()) {
        System.err.print(stderr);
      }
      return code == 0
          ? CommandResult.success()
          : CommandResult.failure(code, "program exited with code " + code);
    } catch (Exception e) {
      LOG.error("execution failed for {}", target, e);
      System.err.println("error: execution failed: " + e.getMessage());
      return CommandResult.failure(1, "execution failed");
    }
  }

  private static String detectClassName(Path sourceFile) {
    String fileName = sourceFile.getFileName().toString();
    String stem = fileName.substring(0, fileName.length() - 5);
    try {
      for (String line : Files.readAllLines(sourceFile, StandardCharsets.UTF_8)) {
        String trimmed = line.trim();
        if (trimmed.startsWith("package ") && trimmed.endsWith(";")) {
          String pkg = trimmed.substring(8, trimmed.length() - 1).trim();
          if (!pkg.isEmpty()) {
            return pkg + "." + stem;
          }
        }
      }
    } catch (IOException ignored) {
      // fall back to stem
    }
    return stem;
  }

  private static List<String> splitArgs(String raw) {
    List<String> out = new ArrayList<>();
    StringBuilder cur = new StringBuilder();
    boolean inSingle = false;
    boolean inDouble = false;
    boolean escaped = false;
    boolean hasToken = false;
    for (int i = 0; i < raw.length(); i++) {
      char c = raw.charAt(i);
      if (escaped) {
        cur.append(c);
        escaped = false;
        hasToken = true;
      } else if (c == '\\' && !inSingle) {
        escaped = true;
        hasToken = true;
      } else if (c == '\'' && !inDouble) {
        inSingle = !inSingle;
        hasToken = true;
      } else if (c == '"' && !inSingle) {
        inDouble = !inDouble;
        hasToken = true;
      } else if (Character.isWhitespace(c) && !inSingle && !inDouble) {
        if (hasToken) {
          out.add(cur.toString());
          cur.setLength(0);
          hasToken = false;
        }
      } else {
        cur.append(c);
        hasToken = true;
      }
    }
    if (hasToken) {
      out.add(cur.toString());
    }
    return out;
  }
}
