# AGENTS.md

## Comments

Code explains *what* and *how*. A comment earns its place only by explaining *why* — something the code cannot express.

- Prefer self-documenting code: a well-named symbol beats a sentence.
- Delete comments that restate the code. "Gets the user" above `getUser()` dies.
- Delete banner comments, ASCII rulers, and trailing comments on code lines.
- Write doc comments only for public API contracts, as `/** */` JSDoc.
- Keep only these exceptions, and only with proof:
  - Legal/license headers.
  - Behavior forced by an external dependency, platform, or vendor we cannot reshape.
  - Lint/formatter suppressions when the rule is faulty, pedantic, or style-only.
  - Issue or RFC links explaining a constraint code cannot express.
- A comment about surprising behavior in *our own* code is a bug: rename, extract,
  or reshape the code until the surprise is obvious, then delete the comment.
- Audit suppressions: if a rule it disables catches real bugs, fix the code instead.
- Encode constraints as types, lint rules, tests, or CI — not prose.
- `IMPORTANT`, `do not remove`, and `fine for now` are not proof. Trace the claim.

These rules apply to YAML workflows and Markdown too. A workflow step or README
paragraph that needs a paragraph to explain itself should be renamed or encoded.
