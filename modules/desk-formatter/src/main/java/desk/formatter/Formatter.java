package desk.formatter;

import desk.lexer.JavaLexer;
import desk.lexer.tokens.Token;
import desk.lexer.tokens.TokenStream;
import desk.lexer.tokens.TokenType;

import java.util.ArrayList;
import java.util.List;
import java.util.Set;

/**
 * Formats Java source code according to a {@link FormattingConfig}.
 *
 * <p>The formatter operates on the token stream produced by
 * {@link JavaLexer}, so it is independent of the editor and of any file I/O.
 * It normalizes whitespace, indentation, and brace placement while preserving
 * all source tokens and their order.</p>
 *
 * <p>Unparseable input is handled gracefully: unknown tokens are passed
 * through unchanged, and the formatter never throws on malformed Java.</p>
 */
public final class Formatter {

  /** Keywords that are typically followed by a parenthesized expression. */
  private static final Set<String> CONTROL_FLOW_KEYWORDS = Set.of(
      "if", "for", "while", "switch", "synchronized", "catch", "try");

  /** Keywords that can follow a closing brace on the same line. */
  private static final Set<String> BRACE_FOLLOW_KEYWORDS = Set.of(
      "else", "catch", "finally");

  /** Delimiter/separator values that should never have a space before them. */
  private static final Set<String> NO_SPACE_BEFORE_VALUES = Set.of(
      ")", "}", "]", ",", ";", ".", "::", "...");

  /** Delimiter/separator values that should never have a space after them. */
  private static final Set<String> NO_SPACE_AFTER_VALUES = Set.of(
      "(", "{", "[", ".", "::", "!", "~");

  /** Compound/comparison/assignment operators that are always binary. */
  private static final Set<String> BINARY_OPERATORS = Set.of(
      "=", "==", "!=", "<=", ">=", "&&", "||",
      "+=", "-=", "*=", "/=", "%=", "&=", "|=", "^=", "<<=", ">>=", "&&=", "||=",
      "/", "%", "&", "|", "^", "<<", ">>", ">>>", "->", "?");

  /** Arithmetic operators that are binary when following a value token. */
  private static final Set<String> ADDITIVE_OR_MULT_OPS = Set.of("+", "-", "*");

  private final FormattingConfig config;

  public Formatter() {
    this(FormattingConfig.DEFAULT);
  }

  public Formatter(FormattingConfig config) {
    this.config = config;
  }

  /**
   * Formats the given Java source text.
   *
   * @param source the source text to format (must not be {@code null})
   * @return a {@link FormatResult} containing the formatted text and change info
   * @throws FormatterException if the source cannot be lexed
   */
  public FormatResult format(String source) {
    if (source == null) {
      throw new FormatterException("Source text must not be null");
    }
    if (source.isEmpty()) {
      return new FormatResult("", "");
    }

    try {
      TokenStream stream = new JavaLexer(source).tokenize();
      String formatted = formatTokens(stream.tokens());
      if (config.insertFinalNewline()
          && !formatted.isEmpty()
          && !formatted.endsWith("\n")) {
        formatted = formatted + "\n";
      }
      return new FormatResult(source, formatted);
    } catch (Exception e) {
      throw new FormatterException("Failed to format source: " + e.getMessage(), e);
    }
  }

  /**
   * Formats the given Java source text and returns only the formatted string.
   */
  public String formatString(String source) {
    return format(source).formatted();
  }

  private String formatTokens(List<Token> tokens) {
    // Filter out whitespace, newlines, and EOF; we control all whitespace output.
    List<Token> significant = new ArrayList<>();
    for (Token t : tokens) {
      if (t.type() != TokenType.WHITESPACE && t.type() != TokenType.NEWLINE
          && t.type() != TokenType.EOF) {
        significant.add(t);
      }
    }

    StringBuilder out = new StringBuilder();
    int indentLevel = 0;
    int parenDepth = 0;
    int angleDepth = 0;
    boolean inForHeader = false;
    boolean inTernary = false;
    boolean atStartOfLine = true;
    boolean pendingNewline = false;
    boolean statementStartsWithCase = false;

    for (int i = 0; i < significant.size(); i++) {
      Token prev = i > 0 ? significant.get(i - 1) : null;
      Token token = significant.get(i);
      Token next = i + 1 < significant.size() ? significant.get(i + 1) : null;
      Token nextNext = i + 2 < significant.size() ? significant.get(i + 2) : null;

      String val = token.value();

      // Track whether the current line/statement began with case or default.
      if (atStartOfLine && token.type() == TokenType.KEYWORD
          && ("case".equals(val) || "default".equals(val))) {
        statementStartsWithCase = true;
      }

      // Decrease indent before emitting a closing brace: "}" belongs to the
      // enclosing block, not the inner one.
      if (token.type() == TokenType.RBRACE && "}".equals(val)) {
        indentLevel = Math.max(0, indentLevel - 1);
      }

      // Handle pending newline: emit \n + indentation before this token.
      if (pendingNewline) {
        out.append('\n');
        pendingNewline = false;
      }
      if (atStartOfLine) {
        out.append(indentString(indentLevel));
        atStartOfLine = false;
      }

      // Emit the token value.
      out.append(val);

      boolean justClosedGeneric = false;
      // Update nesting counters.
      if (token.type() == TokenType.LPAREN) {
        if (prev != null && prev.type() == TokenType.KEYWORD && "for".equals(prev.value())) {
          inForHeader = true;
        }
        parenDepth++;
      } else if (token.type() == TokenType.RPAREN) {
        parenDepth = Math.max(0, parenDepth - 1);
        if (parenDepth == 0) {
          inForHeader = false;
        }
      } else if ("?".equals(val)) {
        inTernary = true;
      } else if (":".equals(val) && inTernary) {
        inTernary = false;
      } else if ("<".equals(val) && isLikelyGenericOpen(prev, next)) {
        angleDepth++;
      } else if (">".equals(val) && angleDepth > 0) {
        angleDepth--;
        justClosedGeneric = (angleDepth == 0);
      } else if (";".equals(val)) {
        inTernary = false;
        statementStartsWithCase = false;
      }

      // Decide what to do after this token.
      boolean newlineAfter = shouldNewlineAfter(
          prev, token, next, parenDepth, inForHeader, statementStartsWithCase);
      boolean spaceAfter = !newlineAfter && shouldInsertSpaceAfter(
          prev, token, next, nextNext, angleDepth, justClosedGeneric,
          inForHeader, inTernary, statementStartsWithCase);

      if (newlineAfter) {
        pendingNewline = true;
        atStartOfLine = true;
        if (token.type() == TokenType.LBRACE && "{".equals(val)) {
          indentLevel++;
        }
        if (":".equals(val) && statementStartsWithCase) {
          statementStartsWithCase = false;
        }
      } else if (spaceAfter) {
        out.append(' ');
      }
    }

    return out.toString();
  }

  /**
   * Returns the indentation string for the given level.
   */
  private String indentString(int level) {
    StringBuilder sb = new StringBuilder();
    for (int i = 0; i < level * config.indentSize(); i++) {
      sb.append(config.useTabs() ? '\t' : ' ');
    }
    return sb.toString();
  }

  /**
   * Returns true for tokens that represent words, types, identifiers, or literals.
   */
  private static boolean isWordLike(Token token) {
    if (token == null) {
      return false;
    }
    return switch (token.type()) {
      case KEYWORD,
          CONTEXTUAL_KEYWORD,
          PRIMITIVE_TYPE,
          IDENTIFIER,
          INTEGER_LITERAL,
          FLOATING_POINT_LITERAL,
          CHAR_LITERAL,
          STRING_LITERAL,
          TEXT_BLOCK -> true;
      default -> false;
    };
  }

  /**
   * Returns true when a token can end a value/expression/type (so a following
   * operator like +, -, *, =, <, > is binary rather than unary).
   */
  private static boolean isValueEnd(Token token) {
    if (token == null) {
      return false;
    }
    if (isWordLike(token)) {
      // Keywords like return, throw, case, yield can precede a unary minus/plus.
      if (token.type() == TokenType.KEYWORD) {
        return "this".equals(token.value())
            || "super".equals(token.value())
            || "true".equals(token.value())
            || "false".equals(token.value())
            || "null".equals(token.value());
      }
      return true;
    }
    return token.type() == TokenType.RPAREN
        || token.type() == TokenType.RBRACKET
        || "++".equals(token.value())
        || "--".equals(token.value());
  }

  /**
   * Heuristic to distinguish generic type parameters ({@code List<String>},
   * {@code new ArrayList<>()}) from less-than comparisons ({@code a < b}).
   */
  private static boolean isLikelyGenericOpen(Token prev, Token next) {
    if (prev == null || next == null) {
      return false;
    }
    // Diamond operator: <>
    if (">".equals(next.value())) {
      return true;
    }
    // Generic wildcard: <? extends ...>
    if ("?".equals(next.value())) {
      return true;
    }
    // Type name (starts with uppercase letter) followed by < and another type name.
    String pv = prev.value();
    String nv = next.value();
    boolean prevLooksLikeType = prev.type() == TokenType.IDENTIFIER
        && !pv.isEmpty() && Character.isUpperCase(pv.charAt(0));
    boolean nextLooksLikeType = next.type() == TokenType.IDENTIFIER
        && !nv.isEmpty() && Character.isUpperCase(nv.charAt(0));
    return prevLooksLikeType && nextLooksLikeType;
  }

  /**
   * Whether a newline should be emitted after the given token.
   */
  private boolean shouldNewlineAfter(
      Token prev,
      Token token,
      Token next,
      int parenDepth,
      boolean inForHeader,
      boolean statementStartsWithCase) {
    if (next == null) {
      return false;
    }

    // Keep trailing line comments on the same line as the statement before them.
    if (next.type() == TokenType.LINE_COMMENT && next.line() == token.line()) {
      return false;
    }

    // A line comment MUST always be followed by a newline so it doesn't swallow code.
    if (token.type() == TokenType.LINE_COMMENT) {
      return true;
    }

    // Keep block comments and annotations on their own line if the source did.
    if (token.type() == TokenType.BLOCK_COMMENT && next.line() > token.line()) {
      return true;
    }
    if (token.type() == TokenType.ANNOTATION && next.line() > token.line()) {
      return true;
    }

    switch (token.type()) {
      case LBRACE:
        return "{".equals(token.value());
      case RBRACE:
        if ("}".equals(token.value())) {
          // Keep "} else", "} catch", "} finally" on the same line.
          if (next.type() == TokenType.KEYWORD && BRACE_FOLLOW_KEYWORDS.contains(next.value())) {
            return false;
          }
          return true;
        }
        return false;
      case SEPARATOR:
        // Never break lines inside a for-loop header: for (int i = 0; i < n; i++)
        if (";".equals(token.value())) {
          return parenDepth == 0 && !inForHeader;
        }
        return false;
      case OPERATOR:
        // Break after "case ...:" / "default:" when the source had a newline.
        if (":".equals(token.value()) && statementStartsWithCase && next.line() > token.line()) {
          return true;
        }
        return false;
      default:
        return false;
    }
  }

  /**
   * Whether a space should be inserted after the given token.
   */
  private boolean shouldInsertSpaceAfter(
      Token prev,
      Token token,
      Token next,
      Token nextNext,
      int angleDepth,
      boolean justClosedGeneric,
      boolean inForHeader,
      boolean inTernary,
      boolean statementStartsWithCase) {
    if (next == null) {
      return false;
    }

    String val = token.value();
    String nextVal = next.value();

    // Always put a space before an inline line comment.
    if (next.type() == TokenType.LINE_COMMENT) {
      return true;
    }

    // Block comment followed by code token on the same line gets a space.
    if (token.type() == TokenType.BLOCK_COMMENT) {
      return !NO_SPACE_BEFORE_VALUES.contains(nextVal);
    }

    // Annotation followed by a word, type, modifier, or another annotation gets a space.
    if (token.type() == TokenType.ANNOTATION) {
      return isWordLike(next) || next.type() == TokenType.ANNOTATION;
    }

    // import java.util.*; — no space around '*' after '.'
    if (".".equals(val) && "*".equals(nextVal)) {
      return false;
    }
    if ("*".equals(val) && prev != null && ".".equals(prev.value())) {
      return false;
    }

    // No space after opening delimiters, dot, ::, or unary prefix ! / ~.
    if (NO_SPACE_AFTER_VALUES.contains(val)) {
      return false;
    }

    // No space before closing delimiters, comma, semicolon, dot, ::, varargs.
    if (NO_SPACE_BEFORE_VALUES.contains(nextVal)) {
      return false;
    }

    // Space before an opening brace: "Foo {", "bar() {", "if (x) {".
    if ("{".equals(nextVal)) {
      return true;
    }

    // Space after comma.
    if (token.type() == TokenType.SEPARATOR && ",".equals(val)) {
      return config.spaceAfterComma();
    }

    // Semicolon inside for (...) header gets a space after it.
    if (token.type() == TokenType.SEPARATOR && ";".equals(val)) {
      return inForHeader;
    }

    // Varargs: "String... args"
    if ("...".equals(val)) {
      return true;
    }

    // ++ / --: keep attached to operand (i++, ++i).
    if ("++".equals(val) || "--".equals(val)) {
      return false;
    }
    if ("++".equals(nextVal) || "--".equals(nextVal)) {
      return false;
    }

    // Colon: "case 1: doIt();", "for (String s : list)", "a ? b : c"
    if (":".equals(val)) {
      return true;
    }
    if (":".equals(nextVal)) {
      if (statementStartsWithCase) {
        return false;
      }
      // Enhanced for-loop or ternary expression: space before ':'
      return inTernary || inForHeader;
    }

    // Space after a control-flow keyword before '(' (e.g. "if (", "for (", "try (").
    if (token.type() == TokenType.KEYWORD
        && CONTROL_FLOW_KEYWORDS.contains(val)
        && next.type() == TokenType.LPAREN) {
      return true;
    }

    // Space after closing brace before else / catch / finally.
    if (token.type() == TokenType.RBRACE && "}".equals(val)
        && next.type() == TokenType.KEYWORD
        && BRACE_FOLLOW_KEYWORDS.contains(nextVal)) {
      return true;
    }

    // Space after closing bracket before a word token: "String[] args", "int[][] a".
    if (token.type() == TokenType.RBRACKET && isWordLike(next)) {
      return true;
    }

    // Space after closing parenthesis before a word token: "(int) x", ") throws", "if (x) return".
    if (token.type() == TokenType.RPAREN && isWordLike(next)) {
      return true;
    }

    // Space between two word-like tokens (handles KEYWORD, PRIMITIVE_TYPE,
    // CONTEXTUAL_KEYWORD, IDENTIFIER, and literals — fixes "double a", "int x",
    // "var y", "public static", "return 0", "new Foo", etc.).
    if (isWordLike(token) && isWordLike(next)) {
      return true;
    }

    // Space after word token before an annotation: "public @Nullable"
    if (isWordLike(token) && next.type() == TokenType.ANNOTATION) {
      return true;
    }

    // Generics: no space inside <...>, space after '>' before identifier/keyword/value.
    if ("<".equals(nextVal) && isLikelyGenericOpen(token, nextNext)) {
      return false;
    }
    if ("<".equals(val) && angleDepth > 0) {
      return false;
    }
    if (">".equals(nextVal) && angleDepth > 0) {
      return false;
    }
    if (justClosedGeneric) {
      return isWordLike(next) || "{".equals(nextVal);
    }
    if (">".equals(val) && angleDepth == 0 && (isWordLike(next) || "{".equals(nextVal))) {
      return true;
    }

    // Binary / assignment / comparison operators.
    if (config.spaceAroundOperators()) {
      if (token.type() == TokenType.OPERATOR) {
        if (BINARY_OPERATORS.contains(val)) {
          return true;
        }
        if ("<".equals(val) || ">".equals(val)) {
          return angleDepth == 0;
        }
        if (ADDITIVE_OR_MULT_OPS.contains(val)) {
          // Unary +/- before a number or identifier has no space after it.
          return isValueEnd(prev);
        }
      }

      if (next.type() == TokenType.OPERATOR) {
        if (BINARY_OPERATORS.contains(nextVal)) {
          return true;
        }
        if ("<".equals(nextVal) || ">".equals(nextVal)) {
          return angleDepth == 0 && !isLikelyGenericOpen(token, nextNext);
        }
        if (ADDITIVE_OR_MULT_OPS.contains(nextVal)) {
          return isValueEnd(token);
        }
      }
    }

    // Space after keyword before opening bracket/literal/paren? (e.g. "return (a + b);", "throw (e);")
    if (token.type() == TokenType.KEYWORD && next.type() == TokenType.LPAREN
        && ("return".equals(val) || "throw".equals(val) || "case".equals(val))) {
      return true;
    }

    // Default: no space.
    return false;
  }
}
